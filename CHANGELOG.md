# 更新日志

## 2026-05-31

### 新增
- 补充 `database/mysql-init.sql`，支持 MySQL 手工建库、建表和角色显示名称初始化。
- 在 `README.md` 中补充 MySQL 初始化脚本说明和账号信息位置。

## 2026-05-30

### 新增
- 初始化 Git 仓库并新增 `.gitignore`，忽略依赖目录、本地数据库文件、环境变量和编辑器缓存。
- 后端数据库从 SQLite 切换为 MySQL，新增 `mysql2` 依赖、MySQL 连接环境变量和自动建表/种子数据初始化。
- 审批步骤新增 `WAITING` 状态，创建申请时只激活第一个审批节点，前一节点通过后才激活下一节点，避免所有审批人提前看到待办。
- 拆分独立管理员角色：管理后台改为 `ADMIN` 角色专属，boss 保留为审批角色；新增默认管理员账号 `admin / admin123456`。
- 新增角色显示名称配置：后端增加 `role_labels` 表与 `GET/PUT /api/admin/roles`，Web 后台和小程序后台均可修改角色名称，例如将 boss 显示为“局长”或“校长”。
- 优化管理员登录路径：小程序管理员登录后直接进入管理后台，不再显示提交申请和我的记录入口。
- 优化输入控件体验：统一小程序输入框、textarea、picker 的触控高度、占位符、禁用态和选择提示；优化 Web 后台输入框与下拉选择的焦点、占位和禁用状态。
- 新增小程序原生管理后台 `pages/admin`，管理员可在工作台进入移动端看板、申请筛选、用户维护、部门配置和角色配置。
- 优化小程序端核心界面：工作台入口、申请表单分组、记录列表、审批列表、详情审批链、登录演示账号展示，统一列表单元和空状态样式。
- 优化管理后台界面细节：表格固定表头、表单焦点状态、小屏按钮和指标卡视觉层级。
- 新增管理后台静态资源 `backend/public/admin/styles.css` 与 `backend/public/admin/app.js`，支持管理员登录、看板统计、申请筛选、用户管理、部门审批关系和角色名称配置。
- 从零搭建项目结构：`backend/`（Node.js + SQLite）与 `miniprogram/`（微信小程序原生页面）。
- 新增后端数据库初始化与种子数据：
  - `departments`、`users`、`sessions`、`request_forms`、`request_steps`、`request_logs`。
  - 预置管理员、boss、分管领导、部门负责人、普通员工账号。
- 新增审批规则引擎，覆盖以下流程：
  - 部门负责人请假：分管领导 -> boss。
  - 普通员工请假/外出：按 1 日内、1-3 日（含 3 日）、3 日以上分级审批。
  - 节假日/双休日离县外出：回家与非回家分流审批。
  - 因公外出：离市与市内跨区县（2 日及以上）分流审批。
- 新增后端接口：
  - `POST /api/login`
  - `POST /api/logout`
  - `GET /api/me`
  - `GET /api/departments`
  - `GET /api/users`
  - `POST /api/requests`
  - `GET /api/requests`
  - `GET /api/requests/:id`
  - `GET /api/approvals`
  - `POST /api/requests/:id/approve`
- 新增小程序页面：
  - 登录页 `pages/login`
  - 工作台 `pages/home`
  - 新建申请 `pages/apply`
  - 我的记录 `pages/records`
  - 申请详情与审批操作 `pages/record-detail`
  - 待我审批 `pages/approve`
  - 移动端管理后台 `pages/admin`
- 新增请求封装 `miniprogram/utils/request.js`，支持 token 鉴权与 401 自动回登录。
- 新增产品与设计上下文文档：`PRODUCT.md`、`DESIGN.md`。

### 修复
- 调整后端启动入口，导出 `startServer()` 与 `closeDb()` 以支持本地烟测脚本优雅关闭服务，保持 `npm run start` 启动方式不变。
- 修复后端路由返回值导致误判 404 的问题。
- 调整领导分管关系数据结构，支持“一个分管领导管理多个部门”。
- 校正小程序全局样式变量定义位置，避免 WXSS 兼容问题。
- 修复 SQLite 会话清理语句中 `datetime("now")` 写法导致的 500 错误，改为 `datetime('now')`。

### 调整
- 将演示账号信息从登录首页移除，统一保留到 `README.md` 的账号信息章节。

### 验证
- 完成后端语法检查（`node --check`）及接口冒烟测试。
- 验证普通员工请假 3 日以上审批链：部门负责人 -> 分管领导 -> boss。
- 验证部门负责人请假审批链：分管领导 -> boss。
- 验证因公外出离市审批链：用人出差部门负责人 -> 分管领导 -> boss。
