# 请销假及外出报备小程序

本项目提供一套完整可运行的“请销假及外出报备”系统，包含：
- 微信小程序前端（原生）
- Node.js 后端接口
- MySQL 数据库

适配组织架构：
- 1 个管理员角色，专门维护后台配置
- 1 个 boss
- m 个公司主要领导（可分管多个部门）
- n 个部门（普通员工 + 部门负责人）

## 1. 功能范围

### 1.1 请假流程
- 部门负责人请假：分管主要领导审批后再由 boss 审批。
- 普通员工请假或外出（离开县城）：
  - 1 日以内：部门负责人审批
  - 1 日以上 3 日（含）以内：部门负责人 -> 分管主要领导
  - 3 日以上：部门负责人 -> 分管主要领导 -> boss

### 1.2 节假日/双休日离县外出报备
- 离县回家：部门负责人审批报备
- 离县非回家：部门负责人 -> 分管领导逐级审批

### 1.3 因公外出（出差/培训）
- 离开市：用人出差部门负责人 -> 分管领导 -> boss
- 市内其他区县且持续 2 日（含）以上：用人出差部门负责人 -> 分管领导

## 2. 技术栈

- 后端：Node.js 18+ + `mysql2` + 原生 HTTP
- 数据库：MySQL
- 小程序：微信小程序原生框架

## 3. 项目结构

```text
leave_1/
├─ backend/
│  ├─ package.json
│  └─ src/
│     ├─ db.js
│     ├─ repository.js
│     ├─ security.js
│     ├─ server.js
│     └─ workflow.js
├─ database/
│  └─ mysql-init.sql
├─ miniprogram/
│  ├─ app.js
│  ├─ app.json
│  ├─ app.wxss
│  ├─ project.config.json
│  ├─ sitemap.json
│  ├─ pages/
│  └─ utils/request.js
├─ PRODUCT.md
├─ DESIGN.md
└─ CHANGELOG.md
```

## 4. 启动方式

### 4.1 启动后端

```bash
cd backend
npm install
npm run start
```

默认监听：`http://127.0.0.1:3000`

管理后台入口：`http://127.0.0.1:3000/admin`。使用管理员账号登录后，可查看流程看板、筛选申请记录、维护用户、部门审批关系和角色显示名称。

小程序内也提供管理员专属“管理后台”入口，可在移动端查看看板、筛选申请、维护用户、部门审批关系和角色显示名称。

后端首次启动会自动执行 MySQL 建库、建表和默认账号初始化。如果数据库账号没有足够权限，也可以先手工执行下方的 MySQL 初始化脚本，再启动后端。

### 4.2 启动小程序

1. 打开微信开发者工具
2. 导入项目目录 `miniprogram`
3. 在 `miniprogram/app.js` 中确认 `baseUrl` 为后端地址（默认 `http://127.0.0.1:3000`）
4. 编译运行

说明：本地调试已在 `project.config.json` 中关闭 `urlCheck`，便于联调。
MySQL 连接通过环境变量配置：`MYSQL_HOST`、`MYSQL_PORT`、`MYSQL_USER`、`MYSQL_PASSWORD`、`MYSQL_DATABASE`。

### 4.3 MySQL 初始化脚本

仓库提供了手工初始化脚本：`database/mysql-init.sql`。

```bash
mysql -u root -p < database/mysql-init.sql
```

脚本会创建 `leave_report` 数据库和基础表结构，并预置角色显示名称。默认账号仍由后端首次启动自动初始化。如果你修改了 `MYSQL_DATABASE`，请同步调整脚本中的库名。

## 5. 账号信息

登录页不展示演示账号，联调和验收时使用以下默认账号：

- 管理员：`admin` / `admin123456`
- boss：`boss` / `boss123456`
- 分管领导：`leader_a`、`leader_b` / `leader123456`
- 部门负责人：`head_zh`、`head_cw`、`head_gc`、`head_sc` / `dept123456`
- 普通员工：`staff_zh_1` 等 / `staff123456`

## 6. 核心接口

- `POST /api/login` 登录
- `POST /api/logout` 退出
- `POST /api/change-password` 当前用户修改密码
- `GET /api/me` 当前用户
- `GET /api/departments` 部门列表
- `GET /api/users` 用户列表（调试）
- `POST /api/requests` 提交申请
- `GET /api/requests` 我的申请
- `GET /api/requests/:id` 申请详情
- `GET /api/approvals` 待我审批
- `POST /api/requests/:id/approve` 审批通过/驳回
- `GET /api/admin/roles` 管理员查看角色显示名称
- `PUT /api/admin/roles/:code` 管理员修改角色显示名称

## 7. 数据库说明

关键表：
- `departments`：部门与部门负责人、分管领导映射
- `users`：用户账号与角色
- `role_labels`：角色码与界面显示名称
- `sessions`：登录态 token
- `request_forms`：申请主单
- `request_steps`：审批步骤
- `request_logs`：审批日志

## 8. 编码与日志规范

- 代码文件统一 UTF-8 编码，避免中文乱码。
- 后续每次代码修改均需追加到 `CHANGELOG.md`。
- 若新增运行方式、配置项、流程规则，需同步更新本 `README.md` 对应章节。

## 9. 后续扩展建议

- 接入企业微信/钉钉单点登录
- 增加“销假”回执流程
- 增加法定节假日自动识别能力（当前节假日由提交人手工标记）
