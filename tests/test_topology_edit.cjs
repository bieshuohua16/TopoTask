const { test } = require('node:test');
const assert = require('node:assert/strict');
const { describe, stage } = require('../static/apps/topology/ai-topology-edit.js');

function fixture(fixed = false) {
  const shape = (id, kind, text, x, y, zoneId) => ({ id, type: 'shape', kind, text, x, y, w: 180, h: 58, zoneId });
  const link = (id, start, end, kind = 'line') => ({
    id, type: 'connector', kind, start: { shapeId: start, port: 'S', ratio: 0.65 }, end: { shapeId: end, port: 'N' },
    text: '25G', dash: 'dash', flow: 'forward', topologyRoute: { points: [] }, custom: false,
  });
  const shapes = {
    n1: shape('n1', 'switch', 'ToR A', 105, 35),
    n2: shape('n2', 'switch', 'ToR B', 315, 35),
    n3: shape('n3', 'server', 'HCI 01', 40, 230, 'hci'),
    n4: shape('n4', 'server', 'HCI 02', 250, 230, 'hci'),
    n5: shape('n5', 'server', 'HCI 03', 460, 230, 'hci'),
    n6: shape('n6', 'storage', 'Unrelated backup', 980, 230, 'backup'),
    n7: link('n7', 'n1', 'n3'),
    n8: link('n8', 'n2', 'n3', 'elbow'),
    n9: link('n9', 'n1', 'n4'),
    n10: link('n10', 'n2', 'n4'),
    n11: link('n11', 'n1', 'n5'),
    n12: link('n12', 'n2', 'n5'),
  };
  shapes.n3.tt = { status: 'todo', task_id: 'task-1', device_id: 'asset-1' };
  shapes.n3.fields = [{ key: 'serial', value: '12345' }];
  const zones = {
    hci: { id: 'hci', text: 'HCI', box: { x: 20, y: 190, w: 640, h: 118 }, padding: [20, 40, 20, 20], fixed },
    backup: { id: 'backup', text: 'Backup', box: { x: 960, y: 190, w: 220, h: 118 }, fixed: true },
  };
  return { shapes, order: Object.keys(shapes), zones, groups: { manual: ['n4', 'n5'] } };
}

function zoneBox(drawing, zone) {
  if (zone.fixed) return zone.box;
  const members = Object.values(drawing.shapes).filter(s => s.zoneId === zone.id);
  const [l, t, r, b] = zone.padding;
  const x = Math.min(...members.map(s => s.x)) - l, y = Math.min(...members.map(s => s.y)) - t;
  return { x, y, w: Math.max(...members.map(s => s.x + s.w)) + r - x, h: Math.max(...members.map(s => s.y + s.h)) + b - y };
}

const clone = { op: 'clone_node', id: 'n3', text: 'HCI 04', links: ['n7', 'n8'] };

test('expands a dual-uplink cluster in place without moving or rebinding the existing nodes', () => {
  const drawing = fixture(), before = structuredClone(drawing);
  const draft = stage(drawing, [clone], 12, zoneBox);
  assert.deepEqual(drawing, before);
  for (const [id, shape] of Object.entries(drawing.shapes)) assert.equal(draft.shapes[id], shape);
  assert.equal(draft.zones.hci, drawing.zones.hci);
  assert.equal(draft.zones.backup, drawing.zones.backup);
  assert.deepEqual(draft.added, ['n13', 'n14', 'n15']);
  assert.equal(draft.next, 15);
  const node = draft.shapes.n13;
  assert.deepEqual([node.text, node.zoneId, node.x, node.y], ['HCI 04', 'hci', 670, 230]);
  assert.equal(Object.hasOwn(node, 'tt'), false);
  assert.deepEqual(node.fields, []);
  assert.equal(zoneBox(draft, draft.zones.hci).w, 850);
  for (const [fromId, id, template] of [['n1', 'n14', 'n7'], ['n2', 'n15', 'n8']]) {
    const link = draft.shapes[id];
    assert.deepEqual([link.start.shapeId, link.end.shapeId], [fromId, node.id]);
    assert.deepEqual(link.start, drawing.shapes[template].start);
    assert.notEqual(link.start, drawing.shapes[template].start);
    for (const prop of ['kind', 'dash', 'text', 'flow']) assert.equal(link[prop], drawing.shapes[template][prop]);
    assert.equal(Object.hasOwn(link, 'topologyRoute'), false);
  }
});

test('rejects bad references and placement without applying any part of the batch', () => {
  for (const [drawing, op, error] of [
    [fixture(), { ...clone, id: 'missing' }, /不存在/],
    [fixture(), { ...clone, links: ['n9'] }, /没有连接/],
    [fixture(), { ...clone, links: ['n7', 'n7'] }, /参考连线无效/],
    [fixture(), { ...clone, text: 'HCI 02' }, /同名节点/],
    [fixture(true), clone, /没有足够空间/],
    [fixture(), { op: 'remove', id: 'n3' }, /不支持/],
  ]) {
    const before = structuredClone(drawing);
    assert.throws(() => stage(drawing, [{ op: 'rename', id: 'hci', text: 'Renamed' }, op], 12, zoneBox), error);
    assert.deepEqual(drawing, before);
  }
});

test('summarizes editing context without including asset or task metadata', () => {
  const context = describe(fixture(), ['hci'], ['n6', 'gone']);
  assert.deepEqual(context.nodes.slice(0, 4).map(s => s.id), ['n3', 'n4', 'n5', 'n6']);
  assert.deepEqual(context.selected, ['hci']);
  assert.deepEqual(context.recent, ['n6']);
  assert.equal(context.links.length, 6);
  assert.equal(context.truncated, false);
  assert.doesNotMatch(JSON.stringify(context), /task-1|asset-1|12345/);
  assert.equal(describe({ shapes: {}, order: [], zones: {} }), null);
});

test('renames and connects existing IDs without overwriting their other properties', () => {
  const drawing = fixture();
  const makeConnector = (id, kind, start, end) => ({ id, type: 'connector', kind, start, end });
  const draft = stage(drawing, [
    { op: 'rename', id: 'hci', text: 'New cluster name' },
    { op: 'rename', id: 'n3', text: 'New node name' },
    { op: 'connect', from: 'n1', to: 'n2', from_port: 'E', to_port: 'W', kind: 'line', direction: 'both', text: '' },
  ], 12, zoneBox, makeConnector);
  assert.deepEqual(draft.zones.hci, { ...drawing.zones.hci, text: 'New cluster name' });
  assert.deepEqual(draft.shapes.n3, { ...drawing.shapes.n3, text: 'New node name' });
  assert.deepEqual(draft.shapes.n13, {
    id: 'n13', type: 'connector', kind: 'line',
    start: { shapeId: 'n1', port: 'E' }, end: { shapeId: 'n2', port: 'W' },
    text: '', arrowStart: true, arrowEnd: true,
  });
});
