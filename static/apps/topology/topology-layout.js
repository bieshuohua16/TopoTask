/* Centered ranks for ordinary topologies, with straight routes before detours. */
(function (root) {
  'use strict';
  const bounds = (nodes, pad = 0) => {
    const x = Math.min(...nodes.map(n => n.x))-pad;
    const y = Math.min(...nodes.map(n => n.y))-pad;
    return { x, y, w: Math.max(...nodes.map(n => n.x+n.w))+pad-x,
      h: Math.max(...nodes.map(n => n.y+n.h))+pad-y };
  };

  function ranks(graph, zones) {
    const membership = new Map(graph.nodes.map(n => [n.id, n.group]));
    const anchor = new Map(graph.nodes.map(n => [n.id, n.id]));
    const linked = new Map(graph.nodes.map(n => [n.id, new Set()]));
    for (const e of graph.edges) {
      linked.get(e.from).add(e.to);
      linked.get(e.to).add(e.from);
    }
    for (const e of graph.edges) {
      if (e.kind !== '---' || membership.get(e.from) !== membership.get(e.to)) continue;
      const left = [...linked.get(e.from)].filter(id => id !== e.to);
      const right = linked.get(e.to);
      const peers = /堆叠|同级|同层|stack|peer[\s-]?link|vpc|mlag/i.test(e.label)
        || (left.length > 0 && right.size === left.length+1 && left.every(id => right.has(id)));
      if (!peers) continue;
      const from = anchor.get(e.from), to = anchor.get(e.to);
      for (const [id, rankKey] of anchor) if (rankKey === to) anchor.set(id, from);
    }
    const zoneIndex = new Map(zones.map((z, i) => [z.id, i]));
    const after = new Map([...anchor.values()].map(id => [id, new Set()]));
    const zoneAfter = new Map(zones.map(z => [z.id, new Set()]));
    const reachable = (links, from, to, seen = new Set()) => {
      if (from === to) return true;
      if (seen.has(from)) return false;
      seen.add(from);
      return [...links.get(from)].some(id => reachable(links, id, to, seen));
    };
    const constraints = graph.edges.map(e => {
      const a = membership.get(e.from), b = membership.get(e.to);
      // On a cross-zone cycle, favor forward flow and keep the return edge.
      return { from: anchor.get(e.from), to: anchor.get(e.to), a, b,
        priority: a === b ? 0 : zoneIndex.get(a) > zoneIndex.get(b) ? 2 : 1 };
    }).sort((a, b) => a.priority-b.priority);
    for (const { from, to, a, b } of constraints) {
      if (reachable(after, to, from)) continue;
      if (a && b && a !== b) {
        if (reachable(zoneAfter, b, a)) continue;
        zoneAfter.get(a).add(b);
      }
      after.get(from).add(to);
    }
    const before = new Map([...after.keys()].map(id => [id, []]));
    for (const [from, out] of after) for (const to of out) before.get(to).push(from);
    const values = new Map();
    function rank(id) {
      if (!values.has(id)) values.set(id, Math.max(0, ...before.get(id).map(parent => rank(parent)+1)));
      return values.get(id);
    }
    return new Map(graph.nodes.map(n => [n.id, rank(anchor.get(n.id))]));
  }

  function place(graph, zones, measure) {
    const horizontal = graph.direction === 'RIGHT' || graph.direction === 'LEFT';
    const reverse = graph.direction === 'UP' || graph.direction === 'LEFT';
    const nodeRank = ranks(graph, zones);
    const rows = Array.from({ length: Math.max(...nodeRank.values())+1 }, () => []);
    for (const node of graph.nodes) rows[nodeRank.get(node.id)].push({ ...node });
    const cross = horizontal ? 'h' : 'w', along = horizontal ? 'w' : 'h';
    const coord = horizontal ? 'y' : 'x', flow = horizontal ? 'x' : 'y';
    const gap = 34, zoneGap = 58;
    const peerGaps = new Map();
    const pairKey = (a, b) => a < b ? `${a}:${b}` : `${b}:${a}`;
    for (const e of graph.edges) {
      if (horizontal || !e.label || nodeRank.get(e.from) !== nodeRank.get(e.to)) continue;
      const key = pairKey(e.from,e.to);
      peerGaps.set(key, Math.max(peerGaps.get(key) || 0, Math.ceil(measure(e.label))+12));
    }
    const space = (a, b, min = gap) => Math.max(min, a && b ? peerGaps.get(pairKey(a.id,b.id)) || 0 : 0);
    const rowWidth = items => items.reduce((sum, n, i) => sum+n[cross]+(i ? space(items[i-1], n) : 0), 0);
    const bands = new Map(zones.map(z => {
      const members = rows.flat().filter(n => n.group === z.id);
      const positions = members.map(n => nodeRank.get(n.id));
      const width = Math.max(...rows.map(row => rowWidth(row.filter(n => n.group === z.id))),
        horizontal ? 0 : Math.ceil(measure(z.text)*1.18)+32);
      return [z.id, { id: z.id, first: Math.min(...positions), last: Math.max(...positions), width }];
    }));
    const horizontalLabel = horizontal ? Math.max(0, ...graph.edges.map(e => e.label ? measure(e.label) : 0)) : 0;
    const trackGap = Math.max(100, horizontalLabel+42);
    let cursor = 0;
    for (const row of reverse ? [...rows].reverse() : rows) {
      const height = Math.max(...row.map(n => n[along]));
      for (const n of row) n[flow] = Math.round(cursor+(height-n[along])/2);
      cursor += height+trackGap;
    }
    // Spanning zones reserve the same cross-axis lane on every occupied rank.
    // Ordinary independent rows are centered around the diagram axis.
    const groups = [...bands.values()];
    const spans = groups.filter(g => g.last > g.first);
    const lanes = new Map();
    for (const g of spans) {
      const overlaps = spans.filter(other => other.first <= g.last && g.first <= other.last);
      if (overlaps.length > 1) return null;
      const shares = rows.some((row, i) => i >= g.first && i <= g.last && row.some(n => n.group !== g.id));
      lanes.set(g.id, shares ? 'end' : 'center');
    }
    const order = new Map(zones.map((z, i) => [z.id, i]));
    const sideLane = i => spans.find(g => g.first <= i && i <= g.last && lanes.get(g.id) === 'end');
    const uniform = (row, i) => row.length > 1 && !sideLane(i) && row.every(n => n.group === row[0].group);
    // A complete one-to-one mapping shares the same centered columns across tiers.
    const columnRuns = [];
    for (let i = 1; i < rows.length; i++) {
      const prev = rows[i-1], next = rows[i];
      if (prev.length !== next.length || !uniform(prev,i-1) || !uniform(next,i)) continue;
      const matches = new Map();
      const targets = new Set();
      for (const e of graph.edges) {
        if (nodeRank.get(e.from) === i-1 && nodeRank.get(e.to) === i) {
          if (!matches.has(e.from)) matches.set(e.from, new Set());
          matches.get(e.from).add(e.to);
          targets.add(e.to);
        } else if (nodeRank.get(e.to) === i-1 && nodeRank.get(e.from) === i) {
          targets.clear();
          break;
        }
      }
      if (targets.size !== next.length || !prev.every(n => matches.get(n.id)?.size === 1)) continue;
      const byId = new Map(next.map(n => [n.id,n]));
      rows[i] = prev.map(n => byId.get([...matches.get(n.id)][0]));
      const run = columnRuns.at(-1);
      if (run?.last === i-1) run.last = i;
      else columnRuns.push({ first:i-1, last:i });
    }
    const pitches = new Map();
    for (const { first, last } of columnRuns) {
      const run = rows.slice(first,last+1);
      const clearance = Math.max(...run.flatMap(row => row.slice(1).map((n,i) =>
        space(row[i], n, n.group ? gap : zoneGap))));
      const basePitch = Math.max(...run.flat().map(n => n[cross]))+clearance;
      const headerPitch = horizontal ? 0 : Math.max(0, ...zones.filter(z =>
        run.some(row => row[0].group === z.id)).map(z => titleWidth(z.text,measure)+16));
      const pitch = Math.max(basePitch, Math.min(basePitch+48,headerPitch));
      for (let i = first; i <= last; i++) pitches.set(i,pitch);
    }
    for (const [i, row] of rows.entries()) {
      const pitch = pitches.get(i);
      if (pitch) {
        row.forEach((n,j) => { n[coord] = (j-(row.length-1)/2)*pitch-n[cross]/2; });
        continue;
      }
      const units = new Map();
      for (const n of row) {
        const id = n.group || `:${n.id}`;
        if (!units.has(id)) units.set(id, []);
        units.get(id).push(n);
      }
      const activeSpan = sideLane(i);
      if (activeSpan && !units.has(activeSpan.id)) units.set(activeSpan.id, []);
      const entries = [...units].map(([id, nodes]) => {
        const inside = rowWidth(nodes);
        return { id, nodes, inside, width: Math.max(inside, bands.get(id)?.width || 0) };
      }).sort((a, b) => (order.get(a.id) ?? -1)-(order.get(b.id) ?? -1));
      const between = (a,b) => space(a.nodes.at(-1),b.nodes[0],zoneGap);
      const totalWidth = items => items.reduce((sum,e,j) => sum+e.width+(j ? between(items[j-1],e) : 0), 0);
      function assign(items, start) {
        for (const [j, { nodes, inside, width }] of items.entries()) {
          if (j) start += between(items[j-1],items[j]);
          let spot = start+(width-inside)/2;
          for (const [k,n] of nodes.entries()) {
            if (k) spot += space(nodes[k-1],n);
            n[coord] = Math.round(spot);
            spot += n[cross];
          }
          start += width;
        }
      }
      if (activeSpan) {
        const spanning = entries.find(e => e.id === activeSpan.id);
        const rest = entries.filter(e => e !== spanning);
        assign(rest, -(rest.length ? between(rest.at(-1),spanning) : 0)-totalWidth(rest));
        assign([spanning], 0);
      } else {
        assign(entries, -totalWidth(entries)/2);
      }
    }
    const nodes = rows.flat();
    const boxes = zones.map(z => {
      const box = bounds(nodes.filter(n => n.group === z.id), 20);
      box.y -= 20;
      box.h += 20;
      const titleWidth = Math.ceil(measure(z.text)*1.18)+32;
      if (box.w < titleWidth) { box.x -= (titleWidth-box.w)/2; box.w = titleWidth; }
      return { ...z, ...box };
    });
    const intersects = (a, b) => a.x < b.x+b.w && b.x < a.x+a.w && a.y < b.y+b.h && b.y < a.y+a.h;
    if (boxes.some((zone, i) => boxes.slice(i+1).some(z => intersects(z, zone))
      || nodes.some(n => n.group !== zone.id && intersects(n, zone)))) return null;
    // Score straightness against the actual cards; zone backgrounds do not obstruct a link.
    return { nodes, zones: boxes };
  }

  function hitsBox(a, b, box, pad = 0) {
    let lo = 0, hi = 1;
    for (const [axis, size] of [['x', 'w'], ['y', 'h']]) {
      const min = box[axis]-pad, max = box[axis]+box[size]+pad;
      const d = b[axis]-a[axis];
      if (Math.abs(d) < .0001) {
        if (a[axis] <= min || a[axis] >= max) return false;
      } else {
        const p = (min-a[axis])/d, q = (max-a[axis])/d;
        lo = Math.max(lo, Math.min(p, q));
        hi = Math.min(hi, Math.max(p, q));
        if (lo >= hi) return false;
      }
    }
    return lo < hi;
  }

  const center = n => ({ x: n.x+n.w/2, y: n.y+n.h/2 });
  const anchors = Object.freeze({
    N:[.5,0], E:[1,.5], S:[.5,1], W:[0,.5],
    NW:[0,0], NE:[1,0], SW:[0,1], SE:[1,1],
  });
  const ports = Object.freeze(Object.keys(anchors));
  const sidePorts = { N:['NW','N','NE'], S:['SW','S','SE'], W:['NW','W','SW'], E:['NE','E','SE'] };
  function side(n, point, horizontal) {
    const c = center(n), dx = point.x-c.x, dy = point.y-c.y;
    if (horizontal ? Math.abs(dx) > 1 : Math.abs(dy) < 1) return dx >= 0 ? 'E' : 'W';
    return dy >= 0 ? 'S' : 'N';
  }
  function anchorPoint(n, port, ratio = .5) {
    const [x,y] = Object.hasOwn(anchors,port) ? anchors[port] : anchors.W;
    return { x:n.x+n.w*(x===.5 ? ratio : x), y:n.y+n.h*(y===.5 ? ratio : y) };
  }
  function borderReference(n, point) {
    const nearest = ports.map(port => [port, anchorPoint(n,port)]).find(([,p])=>Math.hypot(p.x-point.x,p.y-point.y)<.01);
    if (nearest) return { port:nearest[0] };
    const port = [['N',Math.abs(point.y-n.y)], ['S',Math.abs(point.y-n.y-n.h)],
      ['W',Math.abs(point.x-n.x)], ['E',Math.abs(point.x-n.x-n.w)]].sort((a,b)=>a[1]-b[1])[0][0];
    const t = port==='N' || port==='S' ? (point.x-n.x)/n.w : (point.y-n.y)/n.h;
    return { port, ratio:Math.min(1,Math.max(0,t)) };
  }
  function outside(p, side) {
    return { x:p.x+(side === 'E' ? 12 : side === 'W' ? -12 : 0),
      y:p.y+(side === 'S' ? 12 : side === 'N' ? -12 : 0) };
  }
  function detour(a, b, obstacles) {
    const candidates = [];
    for (const x of [a.x, b.x, (a.x+b.x)/2, ...obstacles.flatMap(n => [n.x-14, n.x+n.w+14])]) {
      candidates.push([a, { x, y: a.y }, { x, y: b.y }, b]);
    }
    for (const y of [a.y, b.y, (a.y+b.y)/2, ...obstacles.flatMap(n => [n.y-14, n.y+n.h+14])]) {
      candidates.push([a, { x: a.x, y }, { x: b.x, y }, b]);
    }
    const clear = path => path.every((p, i) => !i || !obstacles.some(n => hitsBox(path[i-1], p, n, 6)));
    const length = path => path.reduce((sum, p, i) => i ? sum+Math.hypot(p.x-path[i-1].x, p.y-path[i-1].y) : 0, 0);
    const winner = candidates.filter(clear).sort((p, q) => length(p)-length(q))[0];
    return winner?.filter((p, i) => !i || p.x !== winner[i-1].x || p.y !== winner[i-1].y);
  }
  const titleWidth = (text, measure) => Math.ceil((measure(text)-14)*1.18)+12;
  function labels(edges, nodes, zones, measure) {
    const segments = edges.flatMap(e => e.points.slice(1).map((p, i) => [e, e.points[i], p]));
    const titles = zones.map(z => {
      const title = { x:z.x+14, y:z.y+11, w:titleWidth(z.text,measure), h:20 };
      const limit = Math.max(0,z.w-title.w-26);
      for (const dy of [0,-5,5,-8,8,-12]) {
        for (let dx = 0; ; dx = Math.min(dx+4,limit)) {
          const candidate = { ...title, x:title.x+dx, y:title.y+dy };
          if (!segments.some(([,p,q]) => hitsBox(p,q,candidate,2))) {
            z.titleOffset = { dx, dy };
            return candidate;
          }
          if (dx === limit) break;
        }
      }
      return title;
    });
    const boxes = [...nodes, ...titles];
    const overlaps = (a, b) => a.x < b.x+b.w+3 && b.x < a.x+a.w+3 && a.y < b.y+b.h+3 && b.y < a.y+a.h+3;
    for (const e of edges) {
      if (!e.label) continue;
      const w = measure(e.label), h = 20;
      const options = segments.filter(([other]) => other === e)
        .sort(([,a,b],[,c,d]) => Math.hypot(d.x-c.x,d.y-c.y)-Math.hypot(b.x-a.x,b.y-a.y));
      const candidates = [];
      for (const [,a,b] of options) {
        const dx=b.x-a.x, dy=b.y-a.y, len=Math.hypot(dx,dy);
        if (len < 24) continue;
        for (const t of [.5,.36,.64,.24,.76,.14,.86]) {
          for (const signedGap of [1,-1,8,-8,18,-18]) {
            const sign = Math.sign(signedGap), nx = -dy/len, ny = dx/len;
            const margin = (Math.abs(nx)*w+Math.abs(ny)*h)/2+4+Math.abs(signedGap);
            const box = { x:a.x+t*dx+sign*nx*margin-w/2, y:a.y+t*dy+sign*ny*margin-h/2, w, h };
            let collisions = 0;
            for (const [other,p,q] of segments) if (other !== e && hitsBox(p,q,box,1)) collisions++;
            if (!boxes.some(b => overlaps(box,b))) candidates.push({ box, score: collisions*100+Math.abs(t-.5)*30+Math.abs(signedGap) });
          }
        }
      }
      candidates.sort((a,b) => a.score-b.score);
      e.labelBox = candidates[0]?.box || null;
      if (e.labelBox) boxes.push(e.labelBox);
    }
  }

  function straightLayout(graph, zones, measure, placed = place(graph, zones, measure)) {
    if (!placed) return null;
    const nodes = placed.nodes.map(n => ({ ...n, x:Math.round(n.x), y:Math.round(n.y) }));
    const horizontal = graph.direction === 'RIGHT' || graph.direction === 'LEFT';
    const byId = new Map(nodes.map(n => [n.id, n]));
    const ends = new Map(), slots = new Map();
    for (const e of graph.edges) {
      const from = byId.get(e.from), to = byId.get(e.to);
      const pair = [[from,to],[to,from]].map(([n, other]) => {
        const face = side(n, center(other), horizontal);
        const slot = { face, n, other, edge: e.id };
        const key = `${n.id}:${face}`;
        if (!slots.has(key)) slots.set(key, []);
        slots.get(key).push(slot);
        return slot;
      });
      ends.set(e.id, pair);
    }
    for (const all of slots.values()) {
      const coord = ['N','S'].includes(all[0].face) ? 'x' : 'y';
      all.sort((a,b) => center(a.other)[coord]-center(b.other)[coord] || a.edge.localeCompare(b.edge, 'en', { numeric:true }));
      all.forEach((slot, i) => { slot.index = all.length===1 ? 1 : Math.round(2*i/(all.length-1)); });
    }
    const edges = [], used = new Set();
    const fallback = new Map((placed.edges || []).map(e=>[e.id,e]));
    const faceOptions = slot => sidePorts[slot.face].map((port,index)=>({
      port, point:anchorPoint(slot.n,port), penalty:Math.abs(index-slot.index),
    }));
    for (const e of graph.edges) {
      const [start, end] = ends.get(e.id);
      const obstacles = nodes.filter(n => n !== start.n && n !== end.n);
      const pairs = faceOptions(start).flatMap(a=>faceOptions(end).map(b=>{
        const key = JSON.stringify(e.from < e.to ? [e.from,a.port,e.to,b.port] : [e.to,b.port,e.from,a.port]);
        return { a,b,key,score:a.penalty+b.penalty+(used.has(key)?8:0) };
      })).sort((a,b)=>a.score-b.score);
      const clear = pairs.find(({a,b})=>!obstacles.some(n=>hitsBox(a.point,b.point,n,6)) &&
        !hitsBox(a.point,b.point,start.n) && !hitsBox(a.point,b.point,end.n));
      let route;
      if (clear) route={...clear,points:[clear.a.point,clear.b.point]};
      else {
        for (const pair of pairs) {
          const a=pair.a.point, b=pair.b.point;
          const bypass=detour(outside(a,start.face),outside(b,end.face),[...obstacles,start.n,end.n]);
          if (bypass) { route={...pair,points:[a,...bypass,b]}; break; }
        }
      }
      if (route) {
        used.add(route.key);
        edges.push({ ...e, points:route.points, line:!!clear, start:{ port:route.a.port }, end:{ port:route.b.port } });
      } else {
        const existing=fallback.get(e.id);
        if (!existing) return null;
        edges.push({ ...existing, start:borderReference(start.n,existing.points[0]),
          end:borderReference(end.n,existing.points.at(-1)) });
      }
    }
    labels(edges,nodes,placed.zones,measure);
    return { ...placed, edges };
  }

  const api = { straightLayout, hitsBox, anchorPoint, ports, borderReference };
  if (typeof module !== 'undefined') module.exports = api;
  else root.TopologyLayout = api;
})(globalThis);
