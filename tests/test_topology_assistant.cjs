const { test } = require('node:test');
const assert = require('node:assert/strict');
const { aiPartialMessage, aiDiscussionReply, aiRequestDiscussion, aiHistoryReply,
  aiExplicitDrawing, aiConfirmsPlan, aiRequestedMode, aiExplicitEditing } =
  require('../static/apps/topology/ai-topology-editor.js');

test('streams only the visible reply, including split escapes', () => {
  assert.equal(aiPartialMessage('{"mes'), '');
  assert.equal(aiPartialMessage('{"message":"A\\'), 'A');
  assert.equal(aiPartialMessage('{"message":"A\\nB\\u4e'), 'A\nB');
  assert.equal(aiPartialMessage('{"message":"A\\ud83d'), 'A');
  assert.equal(aiPartialMessage('{"message":"A\\ud83d\\ude80\\"","action":"draw'), 'A\u{1f680}"');
});

test('keeps the previous plan in valid JSON without appending internal markers', () => {
  const turn = {
    mode: 'new', response: '建议按双上联绘制。', plan: { brief: '绘制 Spine–Leaf 结构，计算节点双上联。' },
  };
  const reply = aiDiscussionReply(aiHistoryReply(turn));
  assert.equal(reply.message, turn.response);
  assert.equal(reply.action, 'confirm');
  assert.equal(reply.brief, turn.plan.brief);
  assert.doesNotMatch(aiHistoryReply(turn), /本轮绘图方案/);

  const completed = aiDiscussionReply(aiHistoryReply({ ...turn, mode: null, result: '已绘制。' }));
  assert.equal(completed.action, 'reply');
  assert.equal(completed.message, `${turn.response}\n已绘制。`);
});

test('retries a malformed second-turn response without changing the user message', async () => {
  const messages = [
    { role: 'system', content: 'Return JSON.' },
    { role: 'assistant', content: aiHistoryReply({ mode: 'new', response: '建议按双上联绘制。' }) },
    { role: 'user', content: '每台有 8 卡，每台分别接到 8 台 Leaf。' },
  ];
  const expected = { message: '收到，按每台 8 条连接继续规划。', action: 'reply', mode: 'new' };
  const malformed = '[本轮绘图方案，仅作对话上下文]\n每台分别接到 8 台 Leaf。';
  const signal = new AbortController().signal;
  const seen = [], streamed = [];
  const actual = await aiRequestDiscussion(messages, signal, part => streamed.push(part), async (attempt, attemptSignal, onContent) => {
    assert.equal(attemptSignal, signal);
    seen.push(attempt);
    const raw = seen.length === 1 ? malformed : JSON.stringify(expected);
    onContent(raw);
    return raw;
  });
  assert.equal(seen.length, 2);
  assert.deepEqual(seen[1].slice(1), messages.slice(1));
  assert.match(seen[1][0].content, /上一版回复格式无效/);
  assert.equal(aiPartialMessage(streamed[0]), '');
  assert.equal(aiPartialMessage(streamed[1]), expected.message);
  assert.deepEqual(actual, expected);
});

test('does not loop or expose raw data when the retry is also invalid', async () => {
  let attempts = 0;
  await assert.rejects(aiRequestDiscussion([{ role: 'system', content: 'Return JSON.' }], undefined, undefined, async () => {
    attempts++;
    return '[INVALID CONTENT]';
  }), { message: '助手回复不是有效的 JSON，请重试。' });
  assert.equal(attempts, 2);
});

test('rejects incomplete or invalid drawing decisions', () => {
  for (const raw of [
    '{"message":"ready","action":"draw"',
    '{"message":"ready","action":"draw","brief":""}',
    '{"message":"ready","action":"confirm","brief":null}',
    '{"message":"ready","action":"unknown","brief":"Draw a network"}',
    '{"message":"ready","action":"draw","mode":"edit","brief":"Add one node","operations":[]}',
    '{"message":"ready","action":"draw","mode":"replace","brief":"Redraw"}',
  ]) assert.throws(() => aiDiscussionReply(raw));
});

test('holds edit intent across clarification without blocking a separate drawing', () => {
  for (const text of ['把超融合修改成四个节点', '再加一个节点', '把这个节点重命名']) {
    assert.equal(aiRequestedMode(text), 'edit', text);
    assert.equal(aiExplicitEditing(text), true, text);
  }
  for (const text of ['能把超融合改成四个节点吗', '加一个节点但等我确认', '暂时不需要扩容', '不要修改']) {
    assert.equal(aiRequestedMode(text), 'edit', text);
    assert.equal(aiExplicitEditing(text), false, text);
  }
  assert.equal(aiRequestedMode('左边那组', 'edit'), 'edit');
  assert.equal(aiRequestedMode('确认生成', 'edit'), 'edit');
  assert.equal(aiRequestedMode('画一张园区网，再增加一个独立的备份服务器'), 'new');
  assert.equal(aiRequestedMode('改成每台 4 卡，先别画', 'new'), 'new');
  assert.equal(aiRequestedMode('把原图改成横向', 'new'), 'edit');
  assert.equal(aiRequestedMode('另外画一张四节点的，不修改现有图', 'edit'), 'new');
  assert.equal(aiExplicitDrawing('另外画一张四节点的，不修改现有图'), true);
  assert.equal(aiExplicitEditing('另外画一张四节点的，不修改现有图'), false);
});

test('confirmation wording cannot approve the other kind of pending operation', () => {
  for (const text of ['应用修改', '确认修改。', '按这个改', '可以，改吧！']) {
    assert.equal(aiConfirmsPlan(text, 'edit'), true, text);
    assert.equal(aiConfirmsPlan(text, 'new'), false, text);
  }
  assert.equal(aiConfirmsPlan('确认', 'edit'), true);
  assert.equal(aiConfirmsPlan('按此方案绘图', 'edit'), false);
  assert.equal(aiConfirmsPlan('确认修改，但是先不要改', 'edit'), false);
});

test('requires an affirmative drawing instruction', () => {
  for (const text of [
    '画园区网：两台核心交换机，三台接入交换机分别双上联',
    '请画通算平台的逻辑架构',
    '帮我画 200 台 GPU 服务器，每台 8 卡，不要存储网。',
    '两台 Spine 四台 Leaf，按这个方案画',
  ]) assert.equal(aiExplicitDrawing(text), true, text);
  for (const text of [
    '改成每台 4 卡，先别画',
    '帮我画一个例子，但等我确认',
    '如果要画园区网，你会怎么画？',
    '200 卡，每台 4 卡',
    '先聊通算平台有哪些模块',
    '帮我画一个园区网，暂不生成',
    '画两台 Spine，但别自动画',
    '画两层架构，稍后再画',
  ]) assert.equal(aiExplicitDrawing(text), false, text);
});

test('does not approve an old brief when the user changes the requirements', () => {
  for (const text of ['确认生成。', '按这个画', '按此方案绘图', '可以，画吧！']) {
    assert.equal(aiConfirmsPlan(text), true, text);
  }
  for (const text of ['确认一下数量', '按这个画，但改成 4 卡', '确认生成？', '先别画']) {
    assert.equal(aiConfirmsPlan(text), false, text);
  }
});
