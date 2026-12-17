# TopoTash REST API

Base URL：`http://127.0.0.1:5000/api`
Content-Type：`application/json; charset=utf-8`
时间：ISO-8601 UTC，例如 `2026-11-02T08:06:20Z`
ID：项目/任务/图纸为字符串（`p_` / `t_` / `d_` / `c_` 前缀），节点为画布内 `n1`、`n2`…

错误格式：

```json
{ "error": { "code": "task_not_found", "message": "任务不存在：t_xxx" } }
```

常见状态码：`200` 成功、`201` 创建、`400` 参数错误、`404` 资源不存在、`409` 草稿冲突或已处理、`500` 服务端错误、`502/504` 模型服务失败或超时。

`POST/PUT/PATCH /api/*` 的非空请求体必须是 JSON 对象；格式错误或传入数组、字符串、数字、`null` 时返回 `400 invalid_json`。

---

## 1. 项目 Projects

### `GET /api/projects`

查询参数：

| 参数 | 说明 |
|---|---|
| `stage` | `research/proposal/poc/bidding`，`all` 或不传为全部 |
| `status` | `active/won/lost/paused` |
| `q` | 名称 / 客户 / 编号 / 负责人模糊搜索 |

响应：

```json
{
  "items": [
    {
      "id": "p_f1cfaf273131",
      "name": "星海银行 私有云 POC",
      "customer": "星海银行",
      "owner": "张伟",
      "stage": "poc",
      "stage_label": "POC 验证",
      "status": "active",
      "status_label": "跟进中",
      "color": "#4f5bd5",
      "task_total": 9,
      "task_done": 2,
      "task_open": 7,
      "task_progress": 22,
      "diagram_count": 2,
      "followup_count": 4,
      "next_due": "2026-11-04T10:00:00Z",
      "updated_at": "2026-11-02T08:06:20Z"
    }
  ],
  "total": 4,
  "stages": [{ "key": "research", "label": "需求调研", "hint": "…" }],
  "statuses": [{ "key": "active", "label": "跟进中" }]
}
```

### `POST /api/projects`

```json
{
  "name": "XX 银行 私有云 POC",
  "customer": "XX 银行",
  "owner": "张伟",
  "stage": "poc",
  "status": "active",
  "description": "…",
  "color": "#4f5bd5",
  "start_date": "2026-11-01",
  "end_date": "2026-12-31",
  "code": "PS-2026-018",
  "industry": "金融"
}
```

`name` 必填。创建成功返回 `201` + 项目对象；同时自动创建一个「默认分类」。

### `GET /api/projects/<project_id>`

返回项目 + 统计 + `recent_tasks`（最多 8 个未完成）、`diagrams`、`followup_nodes`、`activity`。

### `PATCH /api/projects/<project_id>`

请求体为任意项目字段子集，例如 `{ "stage": "bidding" }`。返回更新后的项目对象。

### `DELETE /api/projects/<project_id>`

级联删除任务、分类、标签、图纸、节点、关联、动态。返回：

```json
{ "deleted": true, "id": "p_xxx", "name": "XX 银行" }
```

### `GET /api/projects/<project_id>/todo-state`

返回任务台可直接消费的完整状态：

```json
{
  "version": "2.0",
  "lastModified": "2026-11-02T08:06:20Z",
  "projects": [{ "id": "c_xxx", "name": "默认分类", "color": "#6366f1", "createdAt": "…" }],
  "tags": ["POC", "网络"],
  "tasks": [
    {
      "id": "t_xxx",
      "title": "确认 POC 环境与到货时间",
      "description": "…",
      "priority": 0,
      "status": "todo",
      "stage": "poc",
      "dueDate": "2026-11-04T18:00:00Z",
      "recur": null,
      "recurDay": null,
      "projectId": "c_xxx",
      "source": "manual",
      "tags": ["POC"],
      "subtasks": [{ "id": "st_xxx", "title": "确认机柜位置", "completed": true }],
      "order": 0,
      "createdAt": "…",
      "updatedAt": "…"
    }
  ],
  "aiConfig": {},
  "aiChatHistory": [],
  "topotash": {
    "projectId": "p_xxx",
    "projectName": "星海银行 私有云 POC",
    "stage": "poc",
    "stageLabel": "POC 验证"
  }
}
```

### `PUT /api/projects/<project_id>/todo-state`

任务台桥接脚本使用。请求体与 GET 相同，另外支持：

```json
{ "deleted_task_ids": ["t_old_1", "t_old_2"] }
```

行为：

1. upsert 分类，删除本次未出现的分类（任务 `category_id` 置 NULL）；
2. 逐任务 upsert（保留原有 `stage`，若携带则更新）；子任务按数组替换；
3. 显式删除 `deleted_task_ids`；
4. 同步标签池与任务标签；
5. 保存 `aiConfig/aiChatHistory` 到 `projects.todo_config`；
6. 返回最新 `todo-state`。

---

## 2. 任务 Tasks

### `GET /api/tasks`

查询参数：

| 参数 | 说明 |
|---|---|
| `project_id` | 项目过滤 |
| `stage` | 阶段过滤 |
| `status` | `todo/doing/done/all` |
| `priority` | 0-3 |
| `q` | 标题 / 描述搜索 |
| `tag` | 标签名 |
| `diagram_id` | 只返回关联该图纸的任务 |
| `due` | `today/week/overdue/none` |
| `limit` / `offset` | 分页，默认 200 / 0，单页上限 1000；按响应的 `total` 继续翻页 |
| `order` | `updated` 按更新时间，否则按状态+优先级+截止 |

响应：

```json
{
  "items": [
    {
      "id": "t_xxx", "project_id": "p_xxx", "project_name": "…",
      "category_id": "c_xxx", "title": "…", "description": "…",
      "priority": 1, "priority_label": "P1 重要",
      "status": "doing", "status_label": "进行中",
      "stage": "poc", "stage_label": "POC 验证",
      "due_date": "…", "recur": null, "recur_day": null,
      "sort_order": 1, "source": "manual",
      "tags": ["POC"], "subtasks": [], "subtask_total": 0, "subtask_done": 0,
      "diagrams": [{ "id": "d_xxx", "name": "POC 部署图", "kind": "deployment", "relation": "related" }],
      "created_at": "…", "updated_at": "…"
    }
  ],
  "total": 20, "limit": 200, "offset": 0
}
```

### `POST /api/tasks`

```json
{
  "project_id": "p_xxx",
  "title": "确认 POC 环境",
  "description": "…",
  "priority": 1,
  "status": "todo",
  "stage": "poc",
  "category_id": "c_xxx",
  "due_date": "2026-11-10T10:00:00Z",
  "recur": null,
  "recur_day": null,
  "tags": ["POC"],
  "subtasks": [{ "title": "确认机柜", "completed": false }]
}
```

未传 `category_id` 时自动归入项目第一个分类；未传 `stage` 时继承项目阶段。返回 `201` + 任务详情。

### `GET /api/tasks/<task_id>`

返回任务详情，额外包含：

```json
{
  "node_links": [{ "diagram_id": "d_xxx", "node_key": "n4", "is_primary": 1, "diagram_name": "…", "node_label": "计算节点" }],
  "diagrams": [{ "id": "d_xxx", "name": "…", "kind": "…", "relation": "related" }]
}
```

### `PATCH /api/tasks/<task_id>`

任意字段子集：`title/description/priority/status/stage/category_id/due_date/recur/recur_day/sort_order/tags/subtasks`。

状态变为 `done` 时写 `completed_at`，并同步所有以该任务为主任务的节点角标。

### `DELETE /api/tasks/<task_id>`

删除任务并级联删除子任务、标签关联、任务-图纸关联、节点-任务关联。若删除的是节点主任务，自动提升一个剩余任务为主任务并同步角标；没有剩余任务时角标重置为 `none`。

### 子任务

```
POST   /api/tasks/<task_id>/subtasks
PATCH  /api/tasks/<task_id>/subtasks/<subtask_id>
DELETE /api/tasks/<task_id>/subtasks/<subtask_id>
```

`POST` body：`{ "title": "确认机柜", "completed": false }`。

### 标签

`PUT /api/tasks/<task_id>/tags`

```json
{ "tags": ["POC", "网络"] }
```

### 任务 ↔ 拓扑图

`POST /api/tasks/<task_id>/diagrams`

```json
{ "diagram_id": "d_xxx", "relation": "related", "note": "POC 环境" }
```

校验图纸与任务同项目；重复关联幂等。返回 `201`。

`DELETE /api/tasks/<task_id>/diagrams/<diagram_id>`

```json
{ "deleted": true, "task_id": "t_xxx", "diagram_id": "d_xxx" }
```

---

## 3. 拓扑图 Diagrams

### `GET /api/diagrams`

参数：`project_id`、`unbound=1`、`q`。`unbound=1` 只返回未绑定项目的图纸。响应：

```json
{
  "items": [
    {
      "id": "d_xxx", "project_id": "p_xxx", "project_name": "…",
      "name": "POC 环境部署图", "kind": "deployment", "description": "…",
      "version": 3, "node_count": 7,
      "followup_count": 3, "linked_task_count": 3, "task_link_count": 3,
      "created_at": "…", "updated_at": "…"
    }
  ],
  "total": 2
}
```

未绑定项目的图纸 `project_id` 为 `null`、`project_name` 为空字符串。

### `POST /api/diagrams`

```json
{ "project_id": "p_xxx", "name": "POC 部署图", "kind": "deployment", "description": "…" }
```

`project_id` 可省略或传 `null`，此时图纸只存在拓扑图库、不绑定项目。可选传 `content`（完整画布 JSON）；不传则创建空白画布。

### `POST /api/diagrams/import`

从画布 JSON（例如编辑器导出的 `.vweb.json`）导入一张拓扑图：

```json
{
  "project_id": "p_xxx",
  "source_name": "gpu_cluster_topology.vweb.json",
  "name": "GPU 集群拓扑（可省略，默认取文件名）",
  "kind": "topology",
  "description": "可省略，默认记录来源文件",
  "content": { "shapes": { "n1": {} }, "order": ["n1"], "groups": {}, "imagePool": {} }
}
```

`project_id` 可省略（导入到拓扑图库、不绑定项目）。`content` 必须含 `shapes` 对象，否则返回 `400 invalid_content`。服务端会去除运行时 `tt` 元数据、解析节点索引；同名图纸自动追加序号（`xxx (2)`）。成功返回 `201` 与图纸对象。

### `GET /api/diagrams/<diagram_id>`

返回图纸元信息、`nodes`（含 `linked_tasks`）、`task_links`。

### `PATCH /api/diagrams/<diagram_id>`

`name/kind/description/project_id` 任意子集。传 `project_id` 即把图纸绑定 / 移动到另一个项目；跨项目的节点任务关联与任务级图纸关联会自动解除，并在两个项目的动态中各记一条日志。响应额外包含 `project_name`。

### `POST /api/diagrams/<diagram_id>/duplicate`

复制一张拓扑图：

```json
{ "name": "POC 部署图 副本（可省略）", "project_id": "p_xxx（可省略，默认同项目；原图未绑定时仍不绑定）" }
```

复制画布与节点索引；不复制节点任务关联和任务级图纸关联。返回 `201` 与新图纸对象。

### `DELETE /api/diagrams/<diagram_id>`

级联删除节点与全部关联。

### `GET /api/diagrams/<diagram_id>/content`

返回完整画布 JSON，并为每个节点注入：

```json
"tt": {
  "status": "todo",
  "label": "计算节点 ×3",
  "nodeKey": "n4",
  "tasks": [{ "id": "t_xxx", "title": "…", "status": "todo", "primary": true }]
}
```

同时返回 `_topotash`：`diagramId/diagramName/projectId/projectName/stage/version/nodeCount`。

### `PUT /api/diagrams/<diagram_id>/content`

```json
{
  "content": {
    "app": "topotash",
    "version": 2,
    "shapes": { "n1": { "id": "n1", "type": "shape", "kind": "server", "x": 100, "y": 100, "w": 120, "h": 120, "text": "应用服务器" } },
    "order": ["n1"],
    "groups": {},
    "imagePool": {}
  }
}
```

服务端会：

- 校验 `shapes` 是对象；
- 移除运行时注入的 `tt` 与 `_topotash`；
- `version + 1`；
- 解析节点 upsert 到 `diagram_nodes`，删除已移除节点及其关联；
- 更新 `node_count/updated_at`。

响应：

```json
{ "saved": true, "diagram_id": "d_xxx", "version": 4, "node_count": 7, "updated_at": "…" }
```

### `GET /api/diagrams/<diagram_id>/nodes`

```json
{
  "items": [
    {
      "node_key": "n4", "label": "计算节点 ×3", "kind": "server",
      "x": 250, "y": 250, "w": 120, "h": 120,
      "followup_status": "todo", "note": "",
      "linked_tasks": [
        { "task_id": "t_xxx", "title": "…", "status": "todo", "is_primary": 1 }
      ],
      "primary_task": { "task_id": "t_xxx", "…": "…" }
    }
  ]
}
```

### `PATCH /api/diagrams/<diagram_id>/nodes/<node_key>`

```json
{ "followup_status": "doing", "note": "等待客户确认" }
```

### `POST /api/diagrams/<diagram_id>/nodes/<node_key>/followup`

三种用法：

**只改角标**

```json
{ "status": "doing" }
```

**关联已有任务（设为主任务）**

```json
{ "task_id": "t_xxx" }
```

**创建任务并关联**

```json
{
  "create_task": {
    "title": "跟进：核心交换机",
    "description": "…",
    "priority": 1,
    "stage": "poc",
    "due_date": null,
    "tags": ["拓扑跟进"]
  }
}
```

响应：

```json
{
  "node": { "node_key": "n2", "followup_status": "todo", "linked_tasks": ["…"] },
  "task": { "id": "t_xxx", "title": "跟进：核心交换机", "status": "todo", "stage": "poc" }
}
```

`create_task` 时任务 `source=diagram`，默认标题「跟进：<节点名>」，默认阶段继承项目阶段，未指定分类时归入项目默认分类。

### `POST /api/diagrams/<diagram_id>/nodes/<node_key>/links`

追加关联（不抢占主任务）：

```json
{ "task_id": "t_xxx", "relation": "reference", "is_primary": false, "note": "" }
```

### `DELETE /api/diagrams/<diagram_id>/nodes/<node_key>/links/<task_id>`

删除关联，返回节点最新状态。若删除的是主任务关联，自动提升一个剩余任务为主任务，角标跟随新主任务状态；没有剩余任务时重置为 `none`。

---

## 4. 聚合视图 Views

### `GET /api/views/overview`

```json
{
  "project_total": 4, "active_projects": 3, "won_projects": 0,
  "task_total": 20, "task_done": 2, "task_open": 18, "task_overdue": 0,
  "diagram_total": 4, "followup_total": 5,
  "stage_stats": [
    { "key": "research", "label": "需求调研", "hint": "…",
      "project_count": 1, "task_count": 4, "open_task_count": 4, "done_task_count": 0 }
  ],
  "projects": ["项目对象 + 统计"],
  "upcoming": ["任务对象"],
  "followups": ["节点 + 关联任务"],
  "stages": ["阶段字典"]
}
```

### `GET /api/views/stage-board`

参数：`project_id`、`include_done=1`。响应：

```json
{
  "stages": [
    {
      "key": "poc", "label": "POC 验证", "hint": "环境部署、测试验证、问题闭环",
      "task_count": 5, "project_count": 2,
      "tasks": ["任务对象（含 project_name/diagrams）"]
    }
  ],
  "projects": ["项目对象"],
  "include_done": false,
  "project_id": null
}
```

### `GET /api/views/links`

参数：`project_id`（可选）。

```json
{
  "diagrams": [
    { "id": "d_xxx", "name": "…", "nodes": ["含 linked_tasks 的节点"] }
  ],
  "task_links": [
    { "task_id": "t_xxx", "title": "…", "status": "doing",
      "diagram_id": "d_xxx", "diagram_name": "…", "project_name": "…" }
  ]
}
```

### `GET /api/views/search?q=`

```json
{
  "projects": ["项目对象"],
  "tasks": ["任务对象"],
  "diagrams": ["图纸对象"]
}
```

---

## 5. AI 助手

全局助手与拓扑编辑器使用同一份全局配置（不按项目区分），模型请求由 Flask 代理发出，浏览器拿不到已保存的 API Key。项目和任务写操作只生成草稿，确认后才写库；拓扑编辑器用同一流式接口进行需求对话与获授权后的绘图。

### `GET /api/ai/config`

```json
{
  "api_base": "https://api.deepseek.com/v1",
  "model": "deepseek-chat",
  "temperature": 0.7,
  "system_prompt": "",
  "api_key_set": true,
  "api_key_hint": "••••1234",
  "configured": true,
  "presets": [{"key": "deepseek", "label": "DeepSeek", "api_base": "...", "model": "deepseek-chat"}]
}
```

`api_key` 永远不会返回；`configured` 为 `true` 时才能聊天。

### `PUT /api/ai/config`

```json
{
  "api_base": "https://api.deepseek.com/v1",
  "api_key": "sk-...",       // 留空 / 不传 = 保持原 Key；clear_key=true 清空
  "model": "deepseek-chat",
  "temperature": 0.7,
  "system_prompt": ""
}
```

返回同 `GET`。缺少 `api_base` / `model` 返回 400。

### `POST /api/ai/test`

```json
{ "api_base": "https://api.deepseek.com/v1", "api_key": "sk-...", "model": "deepseek-chat" }
→ { "ok": true, "model": "deepseek-chat", "reply": "OK" }
```

失败时返回 `{ "ok": false, "error": "..." }`（HTTP 200，便于设置弹窗内联展示）。

### `GET /api/ai/conversations`

```json
{ "items": [{ "id": "cv_xxx", "title": "新建一个 POC 项目", "project_id": "p_xxx",
              "project_name": "XX 银行", "message_count": 6,
              "created_at": "...", "updated_at": "..." }] }
```

`POST /api/ai/conversations` 可传 `{"project_id": "p_xxx"}`；`DELETE /api/ai/conversations/<id>` 删除会话及其消息、草稿。

### `GET /api/ai/conversations/<id>`

```json
{
  "conversation": { "id": "cv_xxx", "title": "..." },
  "messages": [
    { "id": 1, "role": "user", "content": "帮我建一个项目", "meta": {} },
    { "id": 2, "role": "assistant", "content": "", "tool_calls": [ ... ] },
    { "id": 3, "role": "tool", "name": "create_project", "content": "{...}" },
    { "id": 4, "role": "assistant", "content": "已生成草稿，请确认。" }
  ],
  "actions": [ { "id": "a_xxx", "kind": "create_project", "status": "pending",
                 "title": "新建项目「...」", "form": [ ... ], "values": { ... },
                 "summary": ["客户：..."], "warning": "" } ]
}
```

### `POST /api/ai/chat`

```json
{
  "conversation_id": "cv_xxx",              // 可空，空则新建
  "message": "帮我新建一个售前项目",
  "context": { "page": "project", "project_id": "p_xxx" }
}
```

返回本次新增的消息与草稿：

```json
{
  "ok": true,
  "conversation": { "id": "cv_xxx", "title": "..." },
  "messages": [ { "role": "user", "content": "..." }, { "role": "assistant", "content": "..." } ],
  "actions": [ { "id": "a_xxx", "kind": "create_project", "status": "pending" } ]
}
```

- `ok=false` 时带 `error`；未配置模型时 `need_config=true`。
- 服务端最多执行 6 轮工具调用。
- 读工具：`list_projects / get_project / portfolio_summary / list_tasks / get_task / search`。
- 写工具：`create_project / update_project / delete_project / create_task / update_task / delete_task`，只返回草稿，不写业务表。

### `POST /api/ai/topology`

```json
{
  "messages": [
    { "role": "system", "content": "绘图规则，要求输出 JSON" },
    { "role": "user", "content": "画一台路由器" }
  ]
}
```

供拓扑编辑器使用。`messages` 必须是 1–42 条消息的数组，每条包含 `system/user/assistant` 之一的 `role`。`system/assistant` 的 `content` 必须为文本；`user` 的 `content` 可以是文本，也可以是 OpenAI 兼容的多模态数组：

```json
{
  "role": "user",
  "content": [
    { "type": "text", "text": "画布现状…\n用户指令：照着这张图重画" },
    { "type": "image_url", "image_url": { "url": "data:image/jpeg;base64,..." } }
  ]
}
```

图片仅接受 `data:image/png|jpeg|webp|gif;base64,...`，单次最多 2 张，单张编码后最多约 6 MB。每次请求读取最新全局 `api_base/model/api_key/temperature`，忽略客户端指定的模型或密钥；本地模型可不配置 Key。

成功返回 `Content-Type: text/event-stream`，转发模型的 `data: {"choices":[{"delta":{"content":"..."}}]}` 事件和 `data: [DONE]`。模型需支持流式 Chat Completions、`response_format: {"type":"json_object"}`；使用图片时还需支持 OpenAI `image_url` 多模态内容。绘图系统提示词与画布摘要由编辑器提供；全局助手的业务系统提示词不用于绘图。

请求参数错误返回 `400 invalid_messages`，不支持的图片 URL 返回 `400 invalid_image`，图片过大返回 `400 image_too_large`，超过 2 张返回 `400 too_many_images`；未配置模型返回 `400 ai_not_configured`，上游连接失败或超时在流开始前返回 JSON 错误。流开始后的网络错误通过 `data: {"error":{"message":"..."}}` 提示；浏览器关闭连接时释放上游响应。

### `POST /api/ai/actions/<id>/confirm`

```json
{ "values": { "name": "XX 银行 POC", "stage": "poc", "starter_tasks": "POC 验证 | 确认环境" } }
→ { "action": { "id": "a_xxx", "status": "applied", "result": { "project_id": "p_xxx", "task_count": 2 } } }
```

`values` 可覆盖草稿字段（用户在卡片里修改）。草稿只能应用一次；重复确认返回 409。`POST /api/ai/actions/<id>/cancel` 取消草稿。

修改草稿只应用相对于生成时快照的字段变化，保留其他手动修改。目标字段在此后发生冲突时返回 `409 action_conflict`，草稿仍为待确认状态；缺少快照的旧修改草稿返回 `409 action_stale`，需要重新生成。AI 截止时间按 UTC 保存，表单按浏览器本地时间显示，未修改时保留原时间精度。

---

## 6. 设备清单 Devices

设备属于项目；`device_node_links` 保存设备与拓扑节点的多对多关联，`quantity` 是本节点数量。

### `GET /api/devices`

查询参数：`project_id`（必填）、`category`、`status`、`q`、`linked=yes|no`。

```json
{
  "items": [{
    "id": "d_xxx", "name": "核心交换机", "category": "network", "category_label": "网络",
    "brand": "华为", "model": "S12700E-8", "spec": "48×10GE",
    "quantity": 2, "unit": "台", "status": "selected", "status_label": "已选型",
    "unit_price": 168000, "currency": "CNY", "total": 336000,
    "vendor": "华为技术有限公司", "owner": "张伟", "note": "",
    "linked_nodes": [{
      "device_id": "d_xxx", "diagram_id": "d_xxx", "diagram_name": "POC 环境部署图",
      "node_key": "n3", "node_label": "核心交换机", "quantity": 2, "note": ""
    }],
    "linked_count": 1
  }],
  "total": 1,
  "summary": {
    "types": 8, "quantity": 19, "linked_types": 6,
    "node_count": 5, "diagram_count": 1, "amount": 1574200
  },
  "categories": [{ "key": "server", "label": "服务器", "count": 1 }],
  "statuses": [{ "key": "planned", "label": "规划中" }]
}
```

`summary` 始终是项目全量，不受筛选影响；`items` 受筛选影响。

### `POST /api/devices`

```json
{
  "project_id": "p_xxx",
  "name": "核心交换机", "category": "network",
  "brand": "华为", "model": "S12700E-8", "spec": "48×10GE",
  "quantity": 2, "unit": "台", "status": "selected",
  "unit_price": 168000, "vendor": "华为技术有限公司", "owner": "张伟", "note": "",
  "links": [{ "diagram_id": "d_xxx", "node_key": "n3", "quantity": 2 }]
}
```

`name` 必填；`links` 可省略。返回 `201` + 设备对象。

### `PATCH /api/devices/<device_id>`

任意设备字段子集；`links` 若提供则**全量替换**节点关联：

```json
{ "status": "quoted", "links": [{ "diagram_id": "d_xxx", "node_key": "n3", "quantity": 2 }] }
```

### `DELETE /api/devices/<device_id>`

级联删除设备与节点的关联；返回 `{ "deleted": true, "id": "...", "name": "..." }`。

### 节点侧关联

```
POST   /api/diagrams/<diagram_id>/nodes/<node_key>/devices
       { "device_id": "d_xxx" }
       { "create_device": { "name": "边界防火墙", "category": "security", "quantity": 1 } }
→ 201 { "node": { ..., "linked_devices": [...] }, "device": { ... } }

DELETE /api/diagrams/<diagram_id>/nodes/<node_key>/devices/<device_id>
→ 200 { "node": { ... }, "device": { ... } }
```

`POST` 未传 `quantity` 时默认等于设备数量。节点响应中的 `linked_devices` 会同时注入画布 `tt.devices`，供拓扑节点设备卡片和属性面板使用：绑定设备的节点首行显示全部设备名称、次行显示「型号 × 数量」（多设备用「；」连接）；无绑定时退回节点文本与自定义「型号」字段。

### 设备侧关联

```
POST   /api/devices/<device_id>/nodes  { "diagram_id": "d_xxx", "node_key": "n3", "quantity": 2 }
DELETE /api/devices/<device_id>/nodes/<diagram_id>/<node_key>
```

### `GET /api/projects/<project_id>/devices/summary`

返回 `{ "types", "quantity", "linked_types", "node_count", "diagram_count", "amount" }`。

### `GET /api/projects/<project_id>/devices/export.csv`

导出 UTF-8 BOM CSV，列为：设备名称、类别、品牌、型号、关键参数、数量、单位、状态、单价、小计、供应商、负责人、备注、关联拓扑。响应带 `Content-Disposition: attachment`。

---

## 7. 设备模板 Device Templates

全局设备模板，不绑定项目。模板不要求设备名称，按「品牌+型号」识别；`display_label` 是给选择器用的显示标签。模板字段：

```json
{
  "id": "tpl_xxx",
  "category": "network",
  "brand": "华为",
  "model": "S12700E-8",
  "spec": "48×10GE, 8×100GE, 双主控",
  "unit": "台",
  "unit_price": 168000,
  "note": "POC 主交换模板",
  "created_at": "2026-11-07T01:00:00Z",
  "updated_at": "2026-11-07T01:00:00Z",
  "category_label": "网络",
  "display_label": "华为 S12700E-8"
}
```

### `GET /api/device-templates`

查询参数：`category`（key 或中文）、`brand`、`q`（名称/品牌/型号/参数/备注）。

```json
{
  "items": [...],
  "total": 6,
  "summary": { "total": 6, "categories": 5, "brands": 4, "updated_at": "..." },
  "categories": [{ "key": "server", "label": "服务器", "count": 1 }, ...],
  "brands": ["华为", "深信服", "浪潮"]
}
```

### 模板 CRUD

```
POST   /api/device-templates
PATCH  /api/device-templates/<template_id>
GET    /api/device-templates/<template_id>
DELETE /api/device-templates/<template_id>
```

`brand + model` 相同的模板会返回 `409 template_duplicate`；`category` 缺省为 `server`。删除模板不影响已创建的项目设备。

### `GET /api/device-templates/sample.csv`

下载标准导入 CSV（UTF-8 BOM，仅表头）：

```
类别,品牌,型号,关键参数,单位,参考单价,备注
```

### `POST /api/device-templates/import`

`multipart/form-data`：

```
file      CSV 文件（≤2 MB，UTF-8 / UTF-8 BOM / GBK）
mode      skip | overwrite（默认 skip）
dry_run   1 只预览，不写入
```

也支持 JSON `{ "text": "...csv...", "mode": "skip", "dry_run": true }`（测试/脚本用）。

预览响应：

```json
{
  "items": [
    { "row": 2, "name": "...", "category": "network", "category_label": "网络",
      "status": "new|duplicate|invalid", "error": "" }
  ],
  "summary": { "total": 8, "new": 7, "duplicate": 1, "invalid": 0 }
}
```

导入响应：

```json
{ "imported": 7, "updated": 0, "skipped": 1, "invalid": 0, "errors": [], "summary": {...} }
```

CSV 表头固定为 `类别,品牌,型号,关键参数,单位,参考单价,备注`；类别可写中文（服务器/存储/网络/安全/软件/其他）或英文 key。重复键是 `brand + model`。

---

## 8. 调用示例

```bash
# 新建项目
curl -X POST http://127.0.0.1:5000/api/projects \
  -H "Content-Type: application/json" \
  -d '{"name":"XX 银行 POC","customer":"XX 银行","stage":"poc"}'

# 新建任务
curl -X POST http://127.0.0.1:5000/api/tasks \
  -H "Content-Type: application/json" \
  -d '{"project_id":"p_xxx","title":"确认 POC 环境","stage":"poc","priority":1}'

# 任务关联拓扑图
curl -X POST http://127.0.0.1:5000/api/tasks/t_xxx/diagrams \
  -H "Content-Type: application/json" -d '{"diagram_id":"d_xxx"}'

# 节点标记待跟进并创建任务
curl -X POST http://127.0.0.1:5000/api/diagrams/d_xxx/nodes/n4/followup \
  -H "Content-Type: application/json" \
  -d '{"create_task":{"title":"确认计算节点到货","priority":1,"stage":"poc"}}'

# 阶段看板
curl "http://127.0.0.1:5000/api/views/stage-board?include_done=1"

# 配置 AI（一次即可，全局生效）
curl -X PUT http://127.0.0.1:5000/api/ai/config \
  -H "Content-Type: application/json" \
  -d '{"api_base":"https://api.deepseek.com/v1","api_key":"sk-...","model":"deepseek-chat"}'

# 发起对话（会返回草稿 action）
curl -X POST http://127.0.0.1:5000/api/ai/chat \
  -H "Content-Type: application/json" \
  -d '{"message":"帮我新建一个 XX 银行 POC 项目","context":{"page":"dashboard"}}'

# 确认草稿
curl -X POST http://127.0.0.1:5000/api/ai/actions/a_xxx/confirm \
  -H "Content-Type: application/json" \
  -d '{"values":{"name":"XX 银行 POC","stage":"poc"}}'

# 新建设备并关联拓扑节点（links 可省略）
curl -X POST http://127.0.0.1:5000/api/devices \
  -H "Content-Type: application/json" \
  -d '{"project_id":"p_xxx","name":"核心交换机","category":"network","brand":"华为","model":"S12700E-8","quantity":2,"status":"selected","unit_price":168000,"links":[{"diagram_id":"d_xxx","node_key":"n3","quantity":2}]}'

# 设备清单与汇总
curl "http://127.0.0.1:5000/api/devices?project_id=p_xxx&category=network"
curl "http://127.0.0.1:5000/api/projects/p_xxx/devices/summary"

# 节点侧关联已有设备
curl -X POST http://127.0.0.1:5000/api/diagrams/d_xxx/nodes/n3/devices \
  -H "Content-Type: application/json" -d '{"device_id":"d_xxx"}'

# 导出设备清单
curl -o devices.csv "http://127.0.0.1:5000/api/projects/p_xxx/devices/export.csv"

# 下载标准设备模板 CSV（仅表头，填写后导入）
curl -o device-template.csv "http://127.0.0.1:5000/api/device-templates/sample.csv"

# 预览模板 CSV（dry_run=1 不写入）
curl -X POST http://127.0.0.1:5000/api/device-templates/import \
  -F "file=@device-template.csv" -F "dry_run=1"

# 导入模板（默认跳过重复；mode=overwrite 覆盖更新）
curl -X POST http://127.0.0.1:5000/api/device-templates/import \
  -F "file=@device-template.csv" -F "mode=skip"

# 手动新增模板
curl -X POST http://127.0.0.1:5000/api/device-templates \
  -H "Content-Type: application/json" \
  -d '{"category":"network","brand":"华为","model":"S12700E-8","spec":"48×10GE","unit":"台","unit_price":168000}'
```

PowerShell 里用 `Invoke-RestMethod` 时注意 UTF-8；建议用 `-ContentType 'application/json; charset=utf-8'` 并传 UTF-8 字节。
