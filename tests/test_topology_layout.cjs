const { test } = require('node:test');
const assert = require('node:assert/strict');
const { layout, parse } = require('../static/apps/topology/ai-topology.js');
const preferred = require('../static/apps/topology/topology-layout.js');

const arrange = (mermaid) => layout(parse({ mermaid }), null, () => ({ w: 168, h: 58 }),
  text => 8*text.length+14, preferred);
const cx = n => n.x+n.w/2;
function assertAnchorEndpoints(graph) {
  const nodes = new Map(graph.nodes.map(n=>[n.id,n]));
  for (const e of graph.edges) {
    assert.ok(preferred.ports.includes(e.start.port) && preferred.ports.includes(e.end.port));
    assert.equal(e.start.ratio,undefined);
    assert.equal(e.end.ratio,undefined);
    assert.deepEqual(e.points[0],preferred.anchorPoint(nodes.get(e.from),e.start.port));
    assert.deepEqual(e.points.at(-1),preferred.anchorPoint(nodes.get(e.to),e.end.port));
  }
}

test('centers symmetric tiers and keeps a peer link in the same rank', async () => {
  const graph = await arrange(`flowchart TD
subgraph core["Core"]
a["Core A"]
b["Core B"]
end
subgraph access["Access"]
c["Access 1"]
d["Access 2"]
e["Access 3"]
end
a ---|Stack| b
a --- c
a --- d
a --- e
b --- c
b --- d
b --- e`);
  const [a,b,c,d,e] = graph.nodes;
  assert.equal(a.y,b.y);
  assert.equal(c.y,d.y);
  assert.equal(d.y,e.y);
  assert.equal(cx(a)+cx(b),cx(c)+cx(e));
  assert.equal(cx(d)*2,cx(c)+cx(e));
  assert.ok(graph.edges.every(edge => edge.line && edge.points.length === 2));
  const label = graph.edges[0].labelBox;
  assert.ok(label.x > a.x+a.w && label.x+label.w < b.x);
  assert.deepEqual(graph.edges.slice(1,4).map(edge => edge.start.port),['SW','S','SE']);
  assertAnchorEndpoints(graph);
});

test('matches columns across one-to-one tiers even with different widths and declaration order', async () => {
  const graph = await layout(parse({ mermaid:`flowchart TD
subgraph leaves["Leaves"]
l1["Leaf 1"]
l2["Leaf 2"]
l3["Leaf 3"]
end
subgraph hosts["Hosts"]
h3["Hosts 3"]
h1["Hosts 1"]
h2["Hosts 2"]
end
l1 --- h1
l2 --- h2
l3 --- h3` }), null, n => ({ w:n.group === 'leaves' ? 212 : 168, h:58 }),
  text => 8*text.length+14, preferred);
  const [l1,l2,l3,h1,h2,h3] = graph.nodes;
  assert.deepEqual([h1.id,h2.id,h3.id],['h1','h2','h3']);
  assert.deepEqual([cx(l1),cx(l2),cx(l3)],[cx(h1),cx(h2),cx(h3)]);
  assert.equal(cx(l2)*2,cx(l1)+cx(l3));
  assert.ok(graph.edges.every(e => e.line && e.points[0].x === e.points[1].x));
  assertAnchorEndpoints(graph);
});

test('keeps application tiers aligned while routing a feedback edge', async () => {
  const graph = await arrange(`flowchart LR
subgraph ingress["Ingress"]
gw["Gateway"]
end
subgraph apps["Services"]
order["Order"]
stock["Stock"]
end
subgraph data["Data"]
orders["Orders DB"]
inventory["Stock DB"]
queue["Queue"]
end
gw --> order
gw --> stock
order -->|Write| orders
stock -->|Write| inventory
order -->|Publish| queue
queue -->|Consume| stock`);
  const byId = new Map(graph.nodes.map(node => [node.id,node]));
  assert.equal(byId.get('order').x, byId.get('stock').x);
  assert.equal(byId.get('orders').x, byId.get('queue').x);
  assert.deepEqual(graph.edges.at(-1).from, 'queue');
  assert.deepEqual(graph.edges.at(-1).to, 'stock');
  assertAnchorEndpoints(graph);
  for (const e of graph.edges) {
    for (const obstacle of graph.nodes.filter(n => n.id !== e.from && n.id !== e.to)) {
      assert.ok(!e.points.some((p,i) => i && preferred.hitsBox(e.points[i-1],p,obstacle)));
    }
  }
});

test('does not straighten a shortcut that would cross the middle device', async () => {
  const graph = await arrange('flowchart TD\na["A"]\nb["B"]\nc["C"]\na --> b\nb --> c\na --> c');
  assert.deepEqual(graph.edges.map(e => e.line),[true,true,false]);
  const b = graph.nodes[1];
  const points = graph.edges[2].points;
  assert.ok(points.length > 2);
  assert.ok(!points.some((p,i) => i && preferred.hitsBox(points[i-1],p,b)));
  assertAnchorEndpoints(graph);
});

test('uses distinct native anchors for parallel links in both graph directions', async () => {
  for (const dir of ['TD','LR']) {
    const graph = await arrange(`flowchart ${dir}\na["A"]\nb["B"]\na --- b\na --- b\na --- b`);
    assertAnchorEndpoints(graph);
    assert.equal(new Set(graph.edges.map(e=>e.start.port)).size,3);
    assert.equal(new Set(graph.edges.map(e=>e.end.port)).size,3);
    assert.ok(graph.edges.every(e=>e.line));
  }
});

test('anchors edges after alternate node placement from ELK', () => {
  const nodes=[{ id:'a', x:0, y:0, w:168, h:58 }, { id:'b', x:60, y:170, w:168, h:58 }];
  const edges=[{id:'edge',from:'a',to:'b',points:[{x:25,y:58},{x:95,y:170}]}];
  const graph=preferred.straightLayout({direction:'DOWN',edges},[],()=>50,{nodes,zones:[],edges});
  assertAnchorEndpoints(graph);
  assert.ok(graph.edges[0].line);
});

test('moves a zone title along its header rather than bending a clear route', () => {
  const nodes = [{ id:'a', x:0, y:0, w:168, h:58 }, { id:'b', x:130, y:200, w:168, h:58 }];
  const zone = { id:'compute', text:'Compute', x:110, y:160, w:208, h:118 };
  const edges = [{ id:'ab', from:'a', to:'b', kind:'---', label:'' }];
  const graph = preferred.straightLayout({ direction:'DOWN', edges }, [zone], () => 70,
    { nodes, zones:[zone] });
  const [edge] = graph.edges;
  assert.ok(edge.line && zone.titleOffset.dx > 0);
  assert.ok(!preferred.hitsBox(...edge.points,
    { x:zone.x+14+zone.titleOffset.dx, y:zone.y+11+zone.titleOffset.dy, w:79, h:20 }));
});
