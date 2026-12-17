/* The model emits a deliberately small, standard Mermaid flowchart dialect.
 * Parse it without running Mermaid directives, HTML, or interaction handlers. */
(function (root) {
  'use strict';
  const kinds = new Set('router switch firewall server db software cloud pc laptop phone printer globe storage cluster'.split(' '));
  const id = '[A-Za-z][A-Za-z0-9_]{0,47}';
  const declaration = new RegExp(`^(${id})\\["([^"<>]{1,100})"\\]$`);
  const group = new RegExp(`^subgraph\\s+(${id})\\s*\\["([^"<>]{1,100})"\\]$`);
  const edge = new RegExp(`^(${id})\\s*(<-->|-->|---)\\s*(?:\\|([^|<>]{1,64})\\|\\s*)?(${id})$`);
  const direction = { TD: 'DOWN', TB: 'DOWN', LR: 'RIGHT', RL: 'LEFT', BT: 'UP' };
  const palette = ['#2456a6', '#067a70', '#845021', '#684198', '#a63d57', '#376b35'];

  function parse(reply) {
    if (!reply || typeof reply.mermaid !== 'string' || reply.mermaid.length > 20000) {
      throw new Error('Expected a Mermaid flowchart in the mermaid field.');
    }
    const lines = reply.mermaid.trim().replace(/^```(?:mermaid)?\s*\n/i, '').replace(/\n```\s*$/, '').split(/\r?\n/);
    const header = /^(?:flowchart|graph)\s+(TD|TB|LR|RL|BT)$/.exec(lines.shift().trim());
    if (!header) throw new Error('Line 1: use flowchart TD or flowchart LR.');
    const nodes = [], groups = [], edges = [], keys = new Set(), nodeIds = new Set();
    const classKinds = new Map();
    let active = null;
    for (const [i, raw] of lines.entries()) {
      const line = raw.trim();
      const fail = reason => { throw new Error(`Line ${i + 2}: ${reason}`); };
      if (!line || line.startsWith('%%')) continue;
      if (line === 'end') {
        if (!active) fail('end without subgraph');
        if (!active.members.length) fail('empty subgraph');
        active = null;
        continue;
      }
      const matchGroup = group.exec(line);
      if (matchGroup) {
        if (active) fail('nested subgraphs are not supported');
        if (keys.has(matchGroup[1])) fail('duplicate ID');
        keys.add(matchGroup[1]);
        active = { id: matchGroup[1], text: matchGroup[2], members: [] };
        groups.push(active);
        continue;
      }
      const matchNode = declaration.exec(line);
      if (matchNode) {
        const [, key, text] = matchNode;
        if (keys.has(key)) fail('duplicate ID');
        keys.add(key);
        nodeIds.add(key);
        nodes.push({ id: key, text, group: active?.id || null, kind: 'software' });
        if (active) active.members.push(key);
        continue;
      }
      const matchEdge = edge.exec(line);
      if (matchEdge && !active) {
        const [, from, kind, label, to] = matchEdge;
        if (from === to) fail('self-links are not supported');
        edges.push({ id: `edge_${edges.length}`, from, to, kind, label: label?.trim() || '', line: i + 2 });
        continue;
      }
      const matchClass = /^class\s+([A-Za-z0-9_,]+)\s+([a-z]+)$/.exec(line);
      if (matchClass && !active && kinds.has(matchClass[2])) {
        for (const key of matchClass[1].split(',')) classKinds.set(key, matchClass[2]);
        continue;
      }
      fail('unsupported statement; use one node, link, subgraph or class per line');
    }
    if (active) throw new Error(`Unclosed subgraph: ${active.id}`);
    if (!nodes.length || nodes.length > 48 || edges.length > 144 || groups.length > 12) {
      throw new Error('Use 1-48 nodes, at most 144 links and at most 12 subgraphs.');
    }
    for (const link of edges) {
      if (!nodeIds.has(link.from) || !nodeIds.has(link.to)) throw new Error(`Line ${link.line}: undeclared node reference.`);
    }
    for (const key of classKinds.keys()) {
      if (!nodeIds.has(key)) throw new Error(`Class references undeclared node: ${key}`);
    }
    for (const node of nodes) node.kind = classKinds.get(node.id) || node.kind;
    return { nodes, groups, edges, direction: direction[header[1]] };
  }

  async function layout(graph, elk, size, measure, preferred) {
    const options = {
      'elk.algorithm': 'layered', 'elk.direction': graph.direction,
      'elk.hierarchyHandling': 'INCLUDE_CHILDREN', 'elk.edgeRouting': 'ORTHOGONAL',
      'elk.spacing.nodeNode': '44', 'elk.spacing.edgeNode': '19', 'elk.spacing.edgeEdge': '16',
      'elk.layered.spacing.nodeNodeBetweenLayers': '94',
      'elk.layered.spacing.edgeNodeBetweenLayers': '22',
      'elk.layered.spacing.edgeEdgeBetweenLayers': '16',
      'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
      'elk.layered.mergeEdges': 'false',
      'elk.layered.mergeHierarchyEdges': 'false',
      'elk.padding': '[top=24,left=24,bottom=24,right=24]',
    };
    const nodes = graph.nodes.map(node => ({ ...node, ...size(node) }));
    const nodeKeys = new Map(nodes.map((n, i) => [n.id, `n${i}`]));
    const makeNode = n => ({ id: nodeKeys.get(n.id), width: n.w, height: n.h });
    const zones = graph.groups.map((g, i) => ({ ...g, key: `zone${i}`, color: palette[i % palette.length] }));
    const centered = preferred?.straightLayout({ ...graph, nodes }, zones, measure);
    if (centered) return centered;
    if (!elk) throw new Error('布局引擎不可用。');
    const children = [...nodes.filter(n => !n.group).map(makeNode), ...zones.map(g => ({
      id: g.key,
      children: nodes.filter(n => n.group === g.id).map(makeNode),
      layoutOptions: { 'elk.padding': '[top=44,left=24,bottom=24,right=24]' },
    }))];
    const edges = graph.edges.map(e => ({
      id: e.id, sources: [nodeKeys.get(e.from)], targets: [nodeKeys.get(e.to)],
      labels: e.label ? [{ id: `${e.id}_label`, text: e.label, width: measure(e.label), height: 20 }] : [],
      layoutOptions: { 'elk.edgeLabels.placement': 'CENTER' },
    }));
    const result = await elk.layout({ id: 'root', children, edges }, { layoutOptions: options });
    const boxes = new Map(), routes = new Map();
    function collect(parent, x, y) {
      for (const child of parent.children || []) {
        const box = { x: x + child.x, y: y + child.y, w: child.width, h: child.height };
        boxes.set(child.id, box);
        collect(child, box.x, box.y);
      }
      for (const e of parent.edges || []) routes.set(e.id, { route: e, parent: parent.id });
    }
    collect(result, 0, 0);
    const compound = {
      nodes: nodes.map(n => ({ ...n, ...boxes.get(nodeKeys.get(n.id)) })),
      zones: zones.map(g => ({ ...g, ...boxes.get(g.key) })),
      edges: graph.edges.map(e => {
        const record = routes.get(e.id);
        const route = record?.route;
        // ELK can return a compound edge under the root JSON while its
        // geometry stays local to the edge's actual layout container.
        const origin = boxes.get(route?.container || record?.parent) || { x: 0, y: 0 };
        const absolute = p => ({ x: p.x + origin.x, y: p.y + origin.y });
        const sections = route?.sections || [];
        const remaining = new Set(sections);
        let current = sections.find(s => !s.incomingSections?.length);
        const points = [];
        while (current && remaining.delete(current)) {
          if (!points.length) points.push(current.startPoint);
          points.push(...(current.bendPoints || []), current.endPoint);
          current = sections.find(s => current.outgoingSections?.includes(s.id));
        }
        if (remaining.size || points.length < 2 || points.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y))) {
          throw new Error(`Layout could not route ${e.from} → ${e.to}.`);
        }
        const path = points.map(absolute);
        const onBorder = (point, key) => {
          const b = boxes.get(nodeKeys.get(key));
          return point.x >= b.x-.01 && point.x <= b.x+b.w+.01 && point.y >= b.y-.01 && point.y <= b.y+b.h+.01
            && Math.min(Math.abs(point.x-b.x), Math.abs(point.x-b.x-b.w),
              Math.abs(point.y-b.y), Math.abs(point.y-b.y-b.h)) <= .01;
        };
        if (!onBorder(path[0], e.from) || !onBorder(path.at(-1), e.to)) {
          if (onBorder(path.at(-1), e.from) && onBorder(path[0], e.to)) path.reverse();
          else throw new Error(`Layout did not attach ${e.from} → ${e.to} to its nodes.`);
        }
        const label = route.labels?.[0];
        const labelBox = label && Number.isFinite(label.x) && Number.isFinite(label.y)
          ? { ...absolute(label), w: label.width, h: label.height } : null;
        return { ...e, points: path, labelBox };
      }),
    };
    return preferred?.straightLayout(graph, zones, measure, compound) || compound;
  }

  const api = { parse, layout };
  if (typeof module !== 'undefined') module.exports = api;
  else root.TopologyGraph = api;
})(globalThis);
