const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parse, layout } = require('../static/apps/topology/ai-topology.js');

const source = `flowchart TD
subgraph core["Core"]
  a["Core A"]
  b["Core B"]
end
leaf["Leaf"]
a ---|100G| leaf
b ---|100G| leaf
a ---|OOB| leaf
class a,b,leaf switch`;

test('parses zones, labels, device classes and parallel links', () => {
  const graph = parse({ mermaid: source });
  assert.equal(graph.direction, 'DOWN');
  assert.deepEqual(graph.groups[0].members, ['a', 'b']);
  assert.equal(graph.nodes[2].kind, 'switch');
  assert.deepEqual(graph.edges.map(e => e.label), ['100G', '100G', 'OOB']);
  assert.equal(new Set(graph.edges.map(e => e.id)).size, 3);
});

test('rejects ambiguous or unsupported statements', () => {
  for (const [change, message] of [
    [`${source}\na["Duplicate"]`, /duplicate ID/],
    [`${source}\na --> missing`, /undeclared node/],
    [`${source}\nclick a "https://example.com"`, /unsupported statement/],
    [source.replace('\nend', ''), /unsupported statement/],
    [`${source}\nclass ghost db`, /undeclared node/],
  ]) assert.throws(() => parse({ mermaid: change }), message);
});

test('keeps compound node coordinates and layout paths and labels', async () => {
  const graph = parse({ mermaid: 'flowchart LR\nsubgraph core["Core"]\na["A"]\nend\nb["B"]\na -->|API| b' });
  const elk = { layout: async (input, opts) => {
    assert.equal(opts.layoutOptions['elk.edgeRouting'], 'ORTHOGONAL');
    const [b, zone] = input.children;
    const [a] = zone.children;
    return { children: [
      { ...b, x: 180, y: 50 },
      { ...zone, x: 20, y: 10, width: 140, height: 100, children: [{ ...a, x: 20, y: 40 }] },
    ], edges: [{ ...input.edges[0], sections: [
      { id: 'first', startPoint: { x: 140, y: 70 }, endPoint: { x: 160, y: 70 }, outgoingSections: ['second'] },
      { id: 'second', startPoint: { x: 160, y: 70 }, endPoint: { x: 180, y: 70 }, incomingSections: ['first'] },
    ], labels: [{ x: 142, y: 48, width: 25, height: 20 }] }] };
  } };
  const result = await layout(graph, elk, () => ({ w: 100, h: 40 }), () => 25);
  assert.equal(result.nodes[0].x, 40);
  assert.equal(result.nodes[0].y, 50);
  assert.equal(result.zones[0].w, 140);
  assert.deepEqual(result.edges[0].points, [{ x: 140, y: 70 }, { x: 160, y: 70 }, { x: 180, y: 70 }]);
  assert.deepEqual(result.edges[0].labelBox, { x: 142, y: 48, w: 25, h: 20 });
});

test('translates compound edge geometry from the ELK edge container', async () => {
  const graph = parse({ mermaid: 'flowchart LR\nsubgraph core["Core"]\na["A"]\nb["B"]\nend\na ---|peer| b' });
  const elk = { layout: async ({ children: [group], edges: [edge] }) => ({
    id: 'root',
    children: [{ ...group, x: 100, y: 200, width: 300, height: 100, children: [
      { ...group.children[0], x: 24, y: 44 },
      { ...group.children[1], x: 180, y: 44 },
    ] }],
    edges: [{ ...edge, container: group.id, sections: [
      { startPoint: { x: 124, y: 64 }, endPoint: { x: 180, y: 64 } },
    ], labels: [{ x: 130, y: 45, width: 30, height: 20 }] }],
  }) };
  const result = await layout(graph, elk, () => ({ w: 100, h: 40 }), () => 30);
  assert.deepEqual(result.edges[0].points, [{ x: 224, y: 264 }, { x: 280, y: 264 }]);
  assert.deepEqual(result.edges[0].labelBox, { x: 230, y: 245, w: 30, h: 20 });
});
