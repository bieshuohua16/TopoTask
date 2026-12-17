/* Apply only validated, targeted changes. Existing canvas records are never rebuilt. */
const TopologyEdit = (() => {
  const ports = new Set(['N', 'S', 'W', 'E', 'NW', 'NE', 'SW', 'SE']);
  const fail = message => { throw new Error(message); };
  const label = (text, max = 100) => {
    if (typeof text !== 'string' || !text.trim() || text.trim().length > max) fail('名称或标签无效。');
    return text.trim();
  };

  function describe(drawing, selected = [], recent = []) {
    const nodes = drawing.order.map(id => drawing.shapes[id]).filter(s => s?.type === 'shape');
    const zones = Object.values(drawing.zones);
    if (!nodes.length && !zones.length) return null;
    const selection = new Set(selected), latest = new Set(recent);
    const priority = s => selection.has(s.id) || selection.has(s.zoneId) ? 0 : latest.has(s.id) ? 1 : 2;
    const shown = [...nodes].sort((a, b) => priority(a) - priority(b)).slice(0, 160);
    const visible = new Set(shown.map(s => s.id));
    const nodePriority = new Map(shown.map(s => [s.id, priority(s)]));
    const linkPriority = c => selection.has(c.id) ? -1 : Math.min(nodePriority.get(c.start.shapeId), nodePriority.get(c.end.shapeId));
    const links = drawing.order.map(id => drawing.shapes[id]).filter(s => s?.type === 'connector' &&
      visible.has(s.start?.shapeId) && visible.has(s.end?.shapeId)).sort((a, b) => linkPriority(a) - linkPriority(b));
    const visibleZones = new Set(shown.map(s => s.zoneId));
    const zonePriority = z => selection.has(z.id) ? 0 : visibleZones.has(z.id) ? 1 : 2;
    return {
      selected: selected.slice(0, 160), recent: recent.filter(id => visible.has(id)),
      zones: zones.sort((a, b) => zonePriority(a) - zonePriority(b)).slice(0, 60)
        .map(z => ({ id: z.id, text: String(z.text || '').slice(0, 100) })),
      nodes: shown.map(s => ({ id: s.id, text: String(s.text || '').slice(0, 100), kind: s.kind, zone: s.zoneId })),
      links: links.slice(0, 320).map(c => ({
        id: c.id, from: c.start.shapeId, to: c.end.shapeId, text: String(c.text || '').slice(0, 64),
        kind: c.kind, direction: c.arrowStart ? (c.arrowEnd ? 'both' : 'reverse') : c.arrowEnd ? 'forward' : 'none',
      })),
      truncated: shown.length !== nodes.length || links.length > 320 || zones.length > 60,
    };
  }

  function placement(drawing, source, zoneBox) {
    const nodes = drawing.order.map(id => drawing.shapes[id]).filter(s => s?.type === 'shape');
    const zone = drawing.zones[source.zoneId];
    const peers = nodes.filter(s => s.kind === source.kind && s.zoneId === source.zoneId);
    const sameRow = peers.filter(s => Math.abs(s.y - source.y) < 12);
    const sameCol = peers.filter(s => Math.abs(s.x - source.x) < 12);
    const gap = 28;
    const after = (a, key, size) => a[key] + a[size];
    const ends = (items, key, size) => {
      items.sort((a, b) => a[key] - b[key]);
      const first = items[0], last = items.at(-1);
      const spacing = (a, b) => a && b ? Math.max(14, b[key] - after(a, key, size)) : gap;
      return [
        Math.max(...items.map(s => after(s, key, size))) + spacing(items.at(-2), last),
        first[key] - source[size] - spacing(first, items[1]),
      ];
    };
    const horizontal = ends(sameRow, 'x', 'w').map(x => [x, source.y]);
    const vertical = ends(sameCol, 'y', 'h').map(y => [source.x, y]);
    const boxes = Object.values(drawing.zones).filter(z => z.id !== zone?.id).map(z => zoneBox(drawing, z));
    const intersects = (a, b, space = 0) => a.x < b.x + b.w + space && a.x + a.w + space > b.x &&
      a.y < b.y + b.h + space && a.y + a.h + space > b.y;
    const inside = (a, b) => a.x >= b.x + 8 && a.x + a.w <= b.x + b.w - 8 &&
      a.y >= b.y + 36 && a.y + a.h <= b.y + b.h - 8;
    const candidates = sameCol.length > sameRow.length ? [...vertical, ...horizontal] : [...horizontal, ...vertical];
    if (zone?.fixed) {
      const frame = zoneBox(drawing, zone);
      for (let y = frame.y + 40; y + source.h <= frame.y + frame.h - 8 && candidates.length < 132; y += source.h + gap) {
        for (let x = frame.x + 12; x + source.w <= frame.x + frame.w - 8 && candidates.length < 132; x += source.w + gap) {
          candidates.push([x, y]);
        }
      }
    }
    for (const [x, y] of candidates) {
      const b = { x, y, w: source.w, h: source.h };
      if (nodes.some(other => intersects(b, other, 14)) || boxes.some(other => intersects(b, other, 12))) continue;
      if (zone?.fixed && !inside(b, zoneBox(drawing, zone))) continue;
      if (zone && !zone.fixed) {
        const old = zoneBox(drawing, zone);
        const [l, t, r, d] = zone.padding;
        const zx = Math.min(old.x, x - l), zy = Math.min(old.y, y - t);
        const expanded = { x: zx, y: zy, w: Math.max(old.x + old.w, x + b.w + r) - zx,
          h: Math.max(old.y + old.h, y + b.h + d) - zy };
        const outside = nodes.filter(s => s.zoneId !== zone.id);
        if ([...boxes, ...outside].some(other => !intersects(old, other) && intersects(expanded, other))) continue;
      }
      return { x, y };
    }
    fail('目标分区附近没有足够空间，请腾出位置或调整分区后重试。');
  }

  function stage(drawing, operations, next, zoneBox, connector) {
    if (!Array.isArray(operations) || operations.length < 1 || operations.length > 24) fail('没有可执行的局部修改。');
    const shapes = Object.assign(Object.create(null), drawing.shapes);
    const zones = Object.assign(Object.create(null), drawing.zones);
    const order = drawing.order.slice(), added = [];
    const work = { shapes, zones, order };
    const allocate = () => {
      let id;
      do { id = `n${++next}`; } while (Object.hasOwn(shapes, id));
      added.push(id);
      return id;
    };
    const find = (id, type) => {
      const shape = typeof id === 'string' && Object.hasOwn(drawing.shapes, id) ? shapes[id] : null;
      if (shape?.type !== type || !shape) fail('修改引用了不存在的画布元素。');
      return shape;
    };
    for (const op of operations) {
      if (op?.op === 'rename') {
        const target = typeof op.id === 'string' && Object.hasOwn(shapes, op.id) ? shapes[op.id] : null;
        const zone = typeof op.id === 'string' && Object.hasOwn(zones, op.id) ? zones[op.id] : null;
        if (!target && !zone) fail('找不到要重命名的元素。');
        const text = label(op.text, target?.type === 'connector' ? 64 : 100);
        if (target && target.text !== text) shapes[op.id] = { ...target, text };
        else if (zone && zone.text !== text) zones[op.id] = { ...zone, text };
      } else if (op?.op === 'clone_node') {
        const source = find(op.id, 'shape'), text = label(op.text);
        if (!Array.isArray(op.links) || op.links.length > 24 || new Set(op.links).size !== op.links.length) {
          fail('新增节点的参考连线无效。');
        }
        if (order.some(id => shapes[id]?.type === 'shape' && shapes[id].zoneId === source.zoneId && shapes[id].text === text)) {
          fail('这个分区已有同名节点，请指定一个不同的名称。');
        }
        const templates = op.links.map(id => {
          const link = find(id, 'connector');
          if ((link.start?.shapeId === source.id) === (link.end?.shapeId === source.id)) fail('参考连线没有连接到指定节点。');
          find(link.start.shapeId, 'shape');
          find(link.end.shapeId, 'shape');
          return link;
        });
        const point = placement(work, source, zoneBox);
        const id = allocate(), node = { ...source, ...point, id, text, fields: [] };
        delete node.tt;
        shapes[id] = node;
        order.push(id);
        for (const template of templates) {
          const key = allocate();
          const end = ref => ({ ...ref, shapeId: ref.shapeId === source.id ? id : ref.shapeId });
          const line = { ...template, id: key, start: end(template.start), end: end(template.end), custom: false, points: [] };
          delete line.tt;
          delete line.topologyRoute;
          shapes[key] = line;
          order.unshift(key);
        }
      } else if (op?.op === 'connect') {
        const from = find(op.from, 'shape'), to = find(op.to, 'shape');
        if (from.id === to.id || !['line', 'elbow'].includes(op.kind) ||
            !['none', 'forward', 'both'].includes(op.direction) || !ports.has(op.from_port) || !ports.has(op.to_port)) {
          fail('新连线的端点、端口或类型无效。');
        }
        const text = op.text === '' ? '' : label(op.text, 64);
        const id = allocate();
        const c = connector(id, op.kind, { shapeId: from.id, port: op.from_port }, { shapeId: to.id, port: op.to_port });
        c.text = text;
        c.arrowEnd = op.direction !== 'none';
        c.arrowStart = op.direction === 'both';
        shapes[id] = c;
        order.unshift(id);
      } else {
        fail('不支持这项局部修改。');
      }
    }
    return { ...work, next, added };
  }

  return { describe, stage };
})();

if (typeof module === 'object') module.exports = TopologyEdit;
