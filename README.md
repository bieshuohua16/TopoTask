# TopoTash 拓事

> 面向 IT 售前工程师的项目工作台：**项目 → 任务 → 拓扑图 → 设备清单** 放在同一条线上。

TopoTash 是一个自带后端的完整 Web 应用。每个项目下有多个任务、多张拓扑图和一份方案设备清单；任务可以关联图纸，拓扑图节点可以标记「待跟进」并直接创建或跳转到任务，也可以关联设备。全局设备模板库可以预置常用设备，创建项目设备时一键带入；所有视图都可以按售前阶段聚合。

- 项目总览、阶段看板、拓扑图库（新建 / 导入 / 复制 / 绑定项目；支持暂不绑定项目的库内图纸）、项目工作台
- 原生任务台：按售前阶段分组的列表、状态看板、优先级、子任务、标签、搜索、任务↔图纸↔节点关联
- 项目设备清单：方案级 BOM、类别/状态/数量/价格、CSV 导出，设备↔拓扑节点双向关联
- 全局设备模板库：手动录入或 CSV 导入常用设备，设备弹窗/拓扑节点可直接套用模板后再按项目修改
- 全局 AI 助手：一处配置 OpenAI 兼容 API，对话式新建项目、补充任务；补任务会先追问目标再生成可编辑草稿，所有写入确认后才执行
- 拓扑编辑器：系统架构图、逻辑拓扑、POC 部署图，节点级任务/设备联动；节点为 180×60 宽卡片，直接显示绑定的设备名称与「型号 × 数量」；支持流式对话明确绘图需求，也可粘贴拓扑照片/截图供多模态模型参考；支持 JSON / PNG / SVG / reveal.js 片段导出，画布自动保存到 TopoTash
- 靛蓝品牌视觉：深蓝导航侧栏 + 浅灰工作区，顶栏固定全局搜索、AI 助手与新建项目；品牌标、favicon 与桌面快捷方式统一为蓝底圆环节点网络；拓扑画布复用同一套设计 token
- 桌面速记浮窗：一行输入**记待办 / 建项目**（`#` 售前阶段、`@` 项目），标题栏「工作台」一键回主站
- SQLite 持久化，数据全部落在项目根目录，离线可用

![项目总览](docs/screenshots/01-dashboard.png)

## 界面预览

| 阶段看板 | 项目工作台（任务列表） |
|---|---|
| ![阶段看板](docs/screenshots/02-board.png) | ![原生任务台](docs/screenshots/04-project-tasks.png) |

| 任务详情（抽屉） | 任务看板 |
|---|---|
| ![任务详情](docs/screenshots/04b-task-detail.png) | ![任务看板](docs/screenshots/04c-task-board.png) |

| 项目概览 | 拓扑图库 |
|---|---|
| ![项目概览](docs/screenshots/03-project-overview.png) | ![拓扑图库](docs/screenshots/05-project-diagrams.png) |

| 拓扑编辑器（180×60 设备卡片） | 关联视图 |
|---|---|
| ![拓扑编辑器](docs/screenshots/06-editor.png) | ![关联视图](docs/screenshots/07-links.png) |

| 拓扑图库（类型缩略图 / 复制 / 绑定项目） |
|---|
| ![拓扑图库缩略图](docs/screenshots/08-diagram-library.png) |

| 项目设备清单 | 设备模板库 |
|---|---|
| ![设备清单](docs/screenshots/13-project-devices-v2.png) | ![设备模板库](docs/screenshots/12-template-library.png) |

| 新增设备（可选模板） | 从模板带入字段 |
|---|---|
| ![新增设备](docs/screenshots/16-actual-device-modal-blank.png) | ![从模板新建设备](docs/screenshots/19-actual-template-preview.png) |

| 拓扑节点设备面板 | 全局 AI 助手 |
|---|---|
| ![拓扑节点设备联动](docs/screenshots/15-topology-device-panel.png) | ![AI 助手](docs/screenshots/21-ai-assistant.png) |

| 桌面速记浮窗（无边框 / 置顶 / 托盘） | 收起态（点一下展开） |
|---|---|
| ![桌面速记浮窗](docs/screenshots/22-capture-floating.png) | ![收起态](docs/screenshots/23-capture-collapsed.png) |

## 快速开始

环境：Python 3.10+（当前测试环境为 3.12），浏览器用 Chrome / Edge。

### Windows 一键首次启动

双击项目目录里的 **`首次启动.bat`**，向导会依次完成：

1. 检查 Python 版本（≥ 3.10）与依赖；缺少 Flask 时自动执行 `pip install -r requirements.txt`
2. 初始化 `topotash.db`（幂等，已有数据库不会被清空）
3. 数据库为空时写入 4 个示例项目 / 23 个任务 / 5 张拓扑图；已有项目则跳过
4. 在桌面创建「TopoTash 拓事」快捷方式，图标使用 `static/topotash.ico`

之后双击桌面上的「TopoTash 拓事」即可启动：控制台会拉起本地服务并自动打开浏览器。重复双击只会重新打开页面，不会启动第二个实例；在服务窗口按 `Ctrl+C` 或关闭窗口即可停止。

向导也可以手动运行，便于指定数据库或跳过某些步骤：

```bash
python setup_first_run.py                      # 等同双击首次启动.bat
python setup_first_run.py --db D:\data\tt.db   # 换数据库位置
python setup_first_run.py --no-shortcut        # 只初始化，不建快捷方式
python setup_first_run.py --help               # 全部参数
```

启动器本身也可以直接使用：

```bash
python start_topotash.py                # 启动并打开浏览器（127.0.0.1:5000）
python start_topotash.py --port 5050    # 换端口
python start_topotash.py --debug        # Flask 调试模式
python start_topotash.py --db D:\data\tt.db  # 指定数据库
python start_topotash.py --floating    # 服务 + 桌面速记浮窗（需 pywebview）
```

### 桌面速记浮窗（可选）

无边框、始终置顶的小窗，用来**随手记待办**或新建项目；记录直接进项目任务台，不另开一套数据。
完整说明（交互、接口、排错、测试）见 **[docs/CAPTURE.md](docs/CAPTURE.md)**。

```bash
python -m pip install -r requirements-floating.txt   # 只需装一次（pywebview）
python start_topotash.py --floating                  # 服务 + 浮窗，不自动开浏览器
```

- 标题栏与主站同一套品牌：`TopoTash 速记` + 节点网络标；右上角 `＋ 新建`、**`工作台`**、`－ ⚙ ×`
- **`－` 收起成悬浮标题栏**（仍置顶），点标题栏展开；**不是最小化到任务栏**
- 面板里是当前项目的**待办**（未完成前 6 条，优先级圆点 + 截止日），`@` 换项目后立刻刷新
- 输入 `#` 选**售前阶段**（需求调研 / 方案编写 / POC 验证 / 招投标），Enter 建任务
- **Enter** 提交，或确认 `@` / `#` 选择器（`↑↓` 移动）；**Tab 已取消**，避免和中文输入法打架
- 标题栏右侧：`－` 收起、`⚙` 设置（开机自启）、`×` **收进托盘**（不退出，退出走托盘菜单）
- **不进任务栏**：窗口是 `WS_EX_TOOLWINDOW`，只在右下角托盘；托盘左键显示/隐藏，右键菜单「展开 / 收起 · 打开工作台 · 退出」
- 窗口位置记在 `%LOCALAPPDATA%\TopoTash\window.json`，日志在 `app.log`
- 收起态只保留标题栏；展开时最小 380×520，标题栏按钮不会被裁
- 已有实例时重复启动只会唤起，不会开第二个
- 不想装 pywebview 也能用：浏览器直接打开 `http://127.0.0.1:5000/capture`

> 快捷方式记录当前 Python 解释器、项目和数据库的绝对路径。更换 Python、移动项目目录后，重新运行首次启动向导即可更新；自定义数据库请继续传入 `--db`。若端口上的实例使用其他数据库，启动器会提示换端口。

### 手动启动

```bash
# 1. 安装依赖（只有一个 Flask）
python -m pip install flask

# 2. 初始化数据库（生成 topotash.db；首次启动也会自动创建）
python app.py init-db

# 3. 可选：写入 4 个示例项目 / 23 个任务 / 5 张拓扑图（画布节点为 180×60 蓝色卡片）
python app.py seed-demo

# 4. 启动（debug，127.0.0.1:5000）
python app.py
```

打开 <http://127.0.0.1:5000>。数据库默认在 `./topotash.db`，可用 `TOPOTASH_DB` 环境变量覆盖。

> 本应用没有登录与权限控制，默认只监听 `127.0.0.1`，请勿直接暴露到公网。

## 测试

后端测试使用标准库 `unittest`，涉及数据库的用例使用临时 SQLite，不会读写 `topotash.db`。

```bash
python -m unittest discover -s tests -t . -v
```

拓扑前端测试使用 Node.js 22+ 的内置测试运行器，无需安装 npm 依赖。用例覆盖助手对话、Mermaid 协议、原位编辑和自动布局，不调用真实模型。

```bash
node --test tests/test_topology*.cjs
```

覆盖范围：

- 项目 / 任务 / 拓扑图的增删改查、过滤、级联删除与错误响应
- 原生任务台的标签、子任务、任务↔图纸关联、任务台全量状态桥接
- 画布保存、节点索引同步、节点跟进状态、节点↔任务主任务联动
- 总览 / 阶段看板 / 关联视图 / 全局搜索、页面路由、静态资源与 JSON 错误格式
- 示例数据、历史任务/画布 JSON 迁移、`init-db` / `seed-demo` CLI
- AI 配置校验、密钥掩码、工具循环、草稿确认/取消/并发保护（模型调用用替身，不联网）
- 设备清单 CRUD、类别/状态/关键词/未关联筛选、汇总与金额、设备↔节点关联、节点删除/项目删除清理、CSV 导出
- 全局设备模板 CRUD/筛选、重复校验、CSV 样例下载、预览导入、跳过/覆盖重复项、模板页路由
- 草稿字段冲突与数据保留、模型等待期间的并行写入、主任务删除后的状态接续、参数校验与批量查询
- 拓扑绘图共用全局配置、流式转发、上游错误、连接关闭与旧配置迁移

真实模型联调：启动服务后打开「AI 助手 → 设置」填写 Base、Key、模型并点「测试连接」，或直接调用 `POST /api/ai/test`。Key 只写入本地 `app_settings` 表（`topotash.db` 已被 `.gitignore` 排除），不会出现在代码或页面里。

## 功能地图

| 页面 | 路径 | 说明 |
|---|---|---|
| 项目总览 | `/` | 项目卡片、阶段筛选、统计、即将到期、节点待跟进 |
| 阶段看板 | `/board` | 四个售前阶段泳道，任务卡片可点击直达任务台 |
| 拓扑图库 | `/diagrams` | 全部项目的拓扑图，显示节点数 / 关联任务 / 待跟进数 |
| 设备模板 | `/device-templates` | 全局设备模板库：手动录入、CSV 导入、按类别/品牌筛选 |
| 项目工作台 | `/projects/<id>` | 概览 / 任务 / 拓扑图 / 关联视图 / 设备清单 五个标签页 |
| 拓扑编辑器 | `/projects/<id>/diagrams/<did>` | 全屏画布，自动保存到 SQLite；节点可关联任务与设备 |

任意页面都可以点击顶部「AI 助手」或按 `Ctrl+K` 打开全局抽屉：对话、项目/任务草稿、确认执行都在这里，不再跳转旧版任务台。

## 架构说明

TopoTash 由一个 Flask 应用统一托管：

- **Shell**：Jinja 页面骨架 + 原生 JS，负责深色侧栏项目导航、顶栏全局搜索、总览、阶段看板与项目工作台。
- **原生任务台**：`static/js/tasks.js` + REST API，按项目/阶段直接读写 `tasks` 表，不再嵌套旧 TodoFlow 页面。
- **设备清单**：`static/js/devices.js` + `services_devices.py`。设备属于项目，`device_node_links` 维护设备与拓扑节点的多对多关联；清单页负责 CRUD/汇总/CSV，拓扑属性面板负责关联与新建。
- **设备模板库**：`templates/device_templates.html` + `static/js/device-templates.js` + `device_templates` 表。模板全局共享，CSV 预览/导入由服务端解析；设备创建时只复制字段，不存模板外键。
- **全局 AI 助手**：`static/js/ai.js` + `api/ai.py` + `services_ai.py`。浏览器只和本机 Flask 通信，模型 Key 不进入浏览器；读工具直接查库，写工具只生成 `ai_actions` 草稿，用户确认后才通过服务层落库。
- **拓扑编辑器**：自包含的 SVG 编辑器，通过桥接脚本保存画布 JSON，并在属性面板与节点上提供任务联动。
- **桥接层**：拓扑编辑器通过同源 `fetch` 调用 REST API，`postMessage` 向父页面传递保存状态与打开任务事件。
- **数据层**：Flask + sqlite3 标准库，无 ORM；`schema.sql` 是唯一建表来源。

任务台使用 TopoTash 自己的项目、阶段与关联模型；拓扑编辑器是唯一保留 iframe 的复杂画布模块。两者都是原生 JS、零框架依赖，不需要 Vue/React 适配层，也没有前端构建步骤。

## 目录结构

```
TopoTash/
├── app.py                      # Flask 入口、页面路由、CLI（init-db / seed-demo）
├── start_topotash.py           # 桌面快捷方式调用的启动器（自动开浏览器、防重复启动）
├── quick_capture.py            # 桌面速记浮窗（pywebview 壳 + 全局热键 + 单实例 + 托盘）
├── tray_icon.py                # 托盘图标与任务栏隐藏（纯 ctypes）
├── requirements-floating.txt  # 浮窗依赖（pywebview），不装也能用浏览器版
├── setup_first_run.py          # 首次启动向导：环境检查 / 建库 / 示例数据 / 快捷方式
├── 首次启动.bat                # Windows 双击入口（找到 Python 后运行上面的向导）
├── db.py                       # SQLite 连接、事务、通用工具
├── schema.sql                  # 全部建表语句（含索引、外键、CHECK）
├── services.py                 # 领域服务：项目/任务/节点同步、经典任务台状态
├── services_ai.py              # AI：全局配置、模型客户端、工具定义、Agent 循环、草稿动作
├── services_devices.py         # 设备清单 / 全局设备模板 / 节点关联 / CSV
├── topotash.db                 # 本地运行时数据库（init-db 生成，不提交）
├── api/
│   ├── __init__.py
│   ├── projects.py             # 项目 + 经典任务台全量状态同步
│   ├── tasks.py                # 任务、子任务、标签、任务↔拓扑图
│   ├── diagrams.py             # 图纸内容、节点索引、节点跟进/关联
│   ├── devices.py              # 设备 CRUD、节点关联、CSV、全局设备模板
│   ├── views.py                # 总览、阶段看板、关联视图、全局搜索
│   ├── ai.py                   # AI 配置、会话、对话、草稿确认
│   └── capture.py              # 速记浮窗的窗口控制、托盘状态、开机自启
├── templates/                  # Jinja 页面骨架
│   ├── base.html
│   ├── dashboard.html
│   ├── board.html
│   ├── diagrams.html
│   ├── device_templates.html
│   ├── project.html
│   └── editor.html
├── static/
│   ├── favicon.svg
│   ├── topotash.ico            # 快捷方式图标（首次启动向导生成）
│   ├── css/topotash.css
│   ├── css/ai.css              # 全局 AI 抽屉与草稿卡片
│   ├── css/devices.css         # 项目设备清单 / 设备弹窗模板选择
│   ├── css/device-templates.css # 全局设备模板库
│   ├── js/                     # shell / dashboard / board / project / tasks / devices / device-templates / editor / ai / diagram-thumbs / diagram-actions
│   └── apps/
│       ├── topology/
│       │   ├── index.html      # SVG 画布、绘图工具与选区交互
│       │   ├── ai-topology-editor.js # 流式对话与画布操作调度
│       │   ├── ai-topology.js  # Mermaid 协议解析与新图布局
│       │   ├── ai-topology-edit.js # 现有拓扑的增量修改
│       │   ├── topology-layout.js # 节点对齐、锚点与连线路径
│       │   ├── topology-zones.js  # 分区框、成员关系与交互
│       │   ├── topotash-topology-bridge.js # 自动保存、任务与设备联动
│       │   └── topotash-topology.css
│       └── tasks/              # 旧版任务台兼容页（不再有入口，仅供旧数据回看）
├── tests/                      # 后端与拓扑前端测试
│   ├── support.py              # 测试用临时库与请求辅助
│   ├── test_api_projects.py    # 项目 CRUD 与任务台状态桥接
│   ├── test_api_tasks.py       # 任务、子任务、标签、任务↔图纸关联
│   ├── test_api_diagrams.py    # 画布保存、节点索引、节点跟进与关联
│   ├── test_api_views.py       # 聚合视图、页面路由、静态资源、错误格式
│   ├── test_services.py        # 服务层辅助函数与节点索引
│   ├── test_tools.py           # 示例数据、历史 JSON 迁移、Flask CLI
│   ├── test_setup_scripts.py   # 首次启动向导辅助函数与图标生成
│   ├── test_ai.py              # AI 草稿/确认/配置/会话（假模型，不联网）
│   ├── test_ai_config.py       # AI 配置校验、工具循环、草稿生命周期
│   ├── test_ai_topology.py     # 拓扑绘图全局配置、流式代理与密钥隔离
│   ├── test_topology*.cjs      # 拓扑助手、协议、原位编辑与布局
│   ├── test_devices.py         # 设备 CRUD、筛选汇总、节点关联、CSV、级联清理
│   ├── test_device_templates.py # 模板 CRUD、重复校验、CSV 预览/导入、页面路由
│   ├── test_regressions.py     # 草稿冲突、数据保留、并发、查询与启动回归
│   ├── test_capture_page.py    # 速记页面、浮窗端点、「速记=建任务」契约
│   ├── test_capture_shell.py   # 收起/展开/移动的几何计算（mock）
│   ├── test_capture_window.py  # 真实窗口上的收起/展开（屏幕外 Tk 窗口）
│   ├── test_tray.py            # 任务栏隐藏（WS_EX_TOOLWINDOW）
│   └── test_workbench.py       # 托盘「打开工作台」的 URL 与浏览器调用
├── tools/
│   ├── seed_demo.py            # 示例数据
│   ├── data/gpu_cluster_topology.vweb.json  # 真实画布存档（示例数据里的 GPU 集群拓扑）
│   ├── migrate_json.py         # 历史 JSON 数据导入
│   └── make_icon.py            # 生成 static/topotash.ico（纯标准库，无需 Pillow）
├── docs/
│   ├── README.md               # 文档索引
│   ├── CAPTURE.md              # 桌面速记浮窗：交互、接口、窗口/托盘行为、排错
│   ├── feasibility-capture.md  # 速记的可行性评估、落地记录与踩坑
│   ├── DESIGN.md               # 数据模型、Schema、API、前端架构
│   ├── DESIGN-TEAM.md          # 多用户 / 团队 / 权限设计 + 宝塔部署方案（v1.1）
│   ├── API.md                  # REST API 明细
│   ├── ui-prototype.html       # 四套主题、七个页面的静态 UI 原型
│   ├── prototypes/             # 速记设计原型（图 + demo + archive/ 历史单页）
│   └── screenshots/            # README 与设计文档使用的当前界面截图
├── licenses/
│   └── THIRD_PARTY_NOTICES.md  # 第三方组件与许可
├── .gitignore
├── README.md
└── requirements.txt
```

## 历史数据导入

如果手头已有旧版任务 JSON 或画布 JSON，可以用迁移脚本导入：

```bash
# 导入任务 JSON 为一个 TopoTash 项目（原「项目分类」变任务分类）
python tools/migrate_json.py --todo data/todos.json --project-name "历史任务迁移"

# 每个旧分类拆成一个项目
python tools/migrate_json.py --todo data/todos.json --split-projects

# 同时导入目录下的画布 JSON（默认挂到第一个项目）
python tools/migrate_json.py --todo data/todos.json --visio data/diagrams

# 指定数据库 / 目标项目 / 阶段
python tools/migrate_json.py --todo todos.json --db my.db \
  --project-name "XX 银行" --stage poc --visio-project "XX 银行"
```

迁移脚本会保留任务 id、创建时间、子任务、标签、循环规则、AI 配置与对话记录；画布 JSON 会解析出节点索引，但不会自动建立节点-任务关联。首次打开全局 AI 助手时，会把最近一份旧 `aiConfig` 自动迁移为全局配置。

## 主要接口

完整说明见 [docs/API.md](docs/API.md)。

```
GET    /api/projects                         项目列表（含统计）
POST   /api/projects                         新建项目
GET    /api/projects/<id>                     项目详情（任务/拓扑/动态）
GET    /api/projects/<id>/todo-state          经典任务台兼容状态
PUT    /api/projects/<id>/todo-state          经典任务台全量回写（桥接/迁移用）

GET    /api/tasks?project_id=&stage=&status=  任务查询
POST   /api/tasks                             新建任务
PATCH  /api/tasks/<id>                        更新任务
POST   /api/tasks/<id>/diagrams               任务关联拓扑图
DELETE /api/tasks/<id>/diagrams/<did>         取消关联

GET    /api/diagrams?project_id=              拓扑图列表（unbound=1 查未绑定图纸）
POST   /api/diagrams                          新建拓扑图（project_id 可省略）
POST   /api/diagrams/import                   导入画布 JSON（project_id 可省略）
POST   /api/diagrams/<id>/duplicate           复制拓扑图
PATCH  /api/diagrams/<id>                     重命名 / 修改类型 / 绑定项目
GET    /api/diagrams/<id>/content             画布 JSON（含节点跟进信息）
PUT    /api/diagrams/<id>/content             保存画布 JSON（同步节点索引）
POST   /api/diagrams/<id>/nodes/<key>/followup 标记节点 / 创建或关联任务
DELETE /api/diagrams/<id>/nodes/<key>/links/<task_id> 取消节点任务关联
POST   /api/diagrams/<id>/nodes/<key>/devices  节点关联设备 / 从节点创建设备
DELETE /api/diagrams/<id>/nodes/<key>/devices/<device_id> 取消节点设备关联

GET    /api/devices?project_id=&category=&status=&q=&linked= 设备清单
POST   /api/devices                           新建设备（可带 links）
PATCH  /api/devices/<id>                      更新设备（links 全量替换）
DELETE /api/devices/<id>                      删除设备
POST   /api/devices/<id>/nodes                设备关联节点
DELETE /api/devices/<id>/nodes/<did>/<node_key> 取消关联
GET    /api/projects/<id>/devices/summary     设备汇总
GET    /api/projects/<id>/devices/export.csv  导出设备清单

GET    /api/device-templates?category=&brand=&q= 全局设备模板
POST   /api/device-templates                  新增模板
GET    /api/device-templates/<id>             模板详情
PATCH  /api/device-templates/<id>             更新模板
DELETE /api/device-templates/<id>             删除模板
GET    /api/device-templates/sample.csv       下载标准导入 CSV（仅表头）
POST   /api/device-templates/import           CSV 预览 / 导入（multipart；dry_run=1 预览）

GET    /api/views/overview                    总览聚合
GET    /api/views/stage-board                 阶段看板
GET    /api/views/links                       任务↔图 / 节点↔任务
GET    /api/views/search?q=                   全局搜索

GET    /api/ai/config                         全局 AI 配置（Key 仅返回掩码）
PUT    /api/ai/config                         保存全局 AI 配置
POST   /api/ai/test                           测试模型连接
GET    /api/ai/conversations                  对话列表
POST   /api/ai/conversations                  新建对话
GET    /api/ai/conversations/<id>             对话详情（消息 + 草稿）
DELETE /api/ai/conversations/<id>             删除对话
POST   /api/ai/chat                           发送消息（服务端代理模型 + 工具循环）
POST   /api/ai/topology                       拓扑绘图流式生成（使用全局 AI 配置）
POST   /api/ai/actions/<id>/confirm           确认执行草稿
POST   /api/ai/actions/<id>/cancel            取消草稿

POST   /api/capture/window                    浮窗窗口动作（收起/展开/移动/关闭）
GET    /api/capture/state                     浮窗状态（是否收起 + 窗口坐标）
GET    /api/capture/autostart                 开机自启状态
PUT    /api/capture/autostart                 开关开机自启
```

## 设计说明

- 技术选型：Flask 3 + sqlite3 标准库 + Jinja + 原生 JS，无 ORM、无前端构建步骤，便于本地运行和二次修改。
- 视觉基线：靛蓝 `#4f5bd5` 主色 + 深蓝侧栏 + 浅灰画布，设计 token 集中在 `static/css/topotash.css` 的 `:root`，拓扑编辑器、设备清单和设备模板页复用同一套颜色、圆角与阴影；品牌图标为三颗圆环节点 + 主干/分支连线的蓝底白色网络标（`static/favicon.svg` 与 `static/topotash.ico` 同源）。
- 任务归属项目；拓扑图可先放在图库中，再绑定项目。跨项目查询由聚合接口完成。
- 节点索引：`diagram_nodes` 不是画布副本，而是从 `content_json` 解析出的「可检索节点」，保存画布时增量 upsert、删除已不存在的节点。
- 节点角标状态：`diagram_nodes.followup_status` 与主任务状态联动；任务完成时自动把角标改成「已完成」。
- 自动保存：拓扑编辑器修改、撤销和重做后 900ms 防抖 PUT；保存期间的新改动会继续保存，完成前保留未保存标记。原生任务台按操作立即 PATCH/POST，项目统计通过事件刷新。
- 任务台不再嵌套 TodoFlow：列表按售前阶段分组，看板按状态分列，任务详情直接管理子任务、标签、关联图纸和拓扑节点。
- 设备清单是项目级 BOM：设备与拓扑节点通过 `device_node_links` 多对多关联；节点绑定设备后改成 180×60 宽卡片（左侧设备图形、右侧名称与副标题），首行显示全部设备名称、次行显示「型号 × 数量」（多设备用「；」分隔），集群节点保留群集图形；完整列表在属性面板，节点删除只解除关联，设备删除级联清理关联。
- 设备模板是全局预设：`device_templates` 不绑定项目，设备保存时只复制模板字段，因此改模板不会影响历史项目；模板不要求设备名称，按「品牌+型号」识别，字段不包含项目数量、供应商、负责人。
- 设备模板 CSV 由服务端生成表头并解析：支持 UTF-8/BOM/GBK、中文类别；导入先预览，重复键为「品牌+型号」，默认跳过、可切换覆盖。
- 设备金额只用于方案估算：`quantity × unit_price`，单价为空时不参与合计；CSV 导出带 UTF-8 BOM，方便 Excel 打开。
- 输入校验策略：枚举与数值越界统一归一（未知阶段/状态回落默认值、优先级钳制在 0–3、数量与单价负数按 0 处理），名称/标题/描述超长与日期格式非法则返回 400 `text_too_long` / `invalid_date`；CSV 导出会给以 `= + - @` 开头的文本加 `'` 前缀，避免 Excel/WPS 公式注入。请求体上限 32 MB（超出返回 413）。
- 全局 AI 两阶段写入：读工具直接查询；`create/update/delete` 工具只生成 `ai_actions` 草稿，用户在抽屉里改字段并点确认后才调用 `services.py` 落库，失败不会留下半成品。
- 修改草稿只写入实际改动的字段；同一字段在草稿生成后被修改时会提示冲突，需要重新生成草稿。升级前生成、缺少字段快照的修改草稿也需要重新生成。
- AI 配置只存一份：`app_settings.ai_config`，首次打开会自动迁移最近一个项目的旧 `aiConfig`；模型请求由 Flask 转发，Key 不回传浏览器。
- 拓扑编辑器与全局助手共用上述配置；编辑器中的「全局 AI 设置」也保存到同一处，API Key 留空保留已存密钥。绘图使用流式转发，每次调用读取最新配置，不再读取浏览器中的独立 LLM 配置。绘图输入支持直接粘贴拓扑照片/截图；图片以 OpenAI 兼容的 `image_url` data URL 随消息发送，要求所配置的模型/网关支持多模态图片输入。
- AI 会话和草稿持久化在 `ai_conversations/ai_messages/ai_actions`，刷新页面或切换项目仍可继续。

## 已知限制

- 单用户本地应用，没有认证 / 多租户 / 冲突合并；同一个项目不要同时在两个浏览器里编辑。
- 拓扑图缩略图暂用占位图，未生成真实 PNG 预览。
- 全局助手的拓扑工具仍为只读。编辑器内的 AI 助手支持多轮流式对话；明确下达指令或确认方案后才操作画布。新图使用内部 Mermaid 协议，已有拓扑支持原位扩容、改名和接线。结果校验后一次写入、可一步撤销，不覆盖整图。任务与项目支持草稿确认后读写。
- AI 模型需支持 OpenAI 兼容的 `tools` / function calling，否则无法生成项目/任务草稿。
- 设备清单首版支持手动新增、编辑、筛选、CSV 导出与拓扑节点关联；设备清单 CSV/Excel 导入、从拓扑批量生成、设备↔任务、AI 管理设备暂未实现。
- 设备模板库支持手动录入与 CSV 导入；暂不提供模板导出、模板默认数量/供应商、批量删除；模板 CSV 下载为仅表头的标准格式。
- 拓扑节点绑定设备后以 180×60 宽卡片显示设备名称与「型号 × 数量」，多设备用「；」连接；节点右上角仍保留任务跟进角标；完整列表在属性面板，过长型号会截断并保留悬浮提示。
- 设备关联的节点数量默认等于设备数量；暂未提供逐节点数量编辑界面（数据模型已保留 `device_node_links.quantity`）。
- 全局搜索暂不检索设备名称/型号/设备模板；设备清单与模板库页内搜索可用。
- API Key 以明文保存在本地 SQLite；本应用默认只监听 `127.0.0.1`，请勿直接暴露到公网。
- 删除项目会级联删除任务、拓扑图与关联，界面有二次确认；AI 删除项目同样需要确认草稿。
- `static/apps/tasks/` 旧版任务台不再有入口，仅保留用于回看历史数据；其 AI 面板已不再使用。

## 许可

内置拓扑编辑器包含 ELK.js（EPL-2.0）、web-worker（Apache-2.0）、Affinity 图标集（The Unlicense）等第三方组件，许可与版权声明见 [licenses/THIRD_PARTY_NOTICES.md](licenses/THIRD_PARTY_NOTICES.md)。
