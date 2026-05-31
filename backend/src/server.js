const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');
const { closeDb, initDb } = require('./db');
const repo = require('./repository');
const { createToken, hashPassword, verifyPassword } = require('./security');
const {
  REQUEST_TYPES,
  APPROVER_ROLES,
  USER_ROLES,
  REQUEST_STATUS,
  STEP_STATUS,
  daysInclusive,
  buildApprovalFlow
} = require('./workflow');

const PORT = Number(process.env.PORT || 3000);
const SESSION_DAYS = 7;
const ADMIN_DIR = path.join(__dirname, '..', 'public', 'admin');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml'
};

function send(res, statusCode, body) {
  const data = JSON.stringify(body);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS'
  });
  res.end(data);
}

function sendFile(res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  fs.readFile(filePath, (err, data) => {
    if (err) {
      fail(res, 404, '资源不存在');
      return;
    }
    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': 'no-store'
    });
    res.end(data);
  });
}

function tryServeAdmin(pathname, res) {
  if (pathname !== '/admin' && !pathname.startsWith('/admin/')) {
    return false;
  }
  const relativePath = pathname === '/admin' || pathname === '/admin/' ? 'index.html' : pathname.replace(/^\/admin\//, '');
  const safePath = path.normalize(relativePath).replace(/^(\.\.(\/|\\|$))+/, '');
  const filePath = path.join(ADMIN_DIR, safePath);
  if (!filePath.startsWith(ADMIN_DIR)) {
    fail(res, 403, '访问路径非法');
    return true;
  }
  sendFile(res, filePath);
  return true;
}

function ok(res, data) {
  send(res, 200, { success: true, data });
}

function fail(res, statusCode, message, detail) {
  send(res, statusCode, { success: false, message, detail });
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 1024) {
        reject(new Error('请求体过大'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(new Error('JSON 格式错误'));
      }
    });
    req.on('error', reject);
  });
}

function stripBearer(header) {
  if (!header) {
    return '';
  }
  return header.replace(/^Bearer\s+/i, '').trim();
}

function publicUser(user) {
  if (!user) {
    return null;
  }
  return {
    id: user.id,
    username: user.username,
    displayName: user.display_name,
    role: user.role,
    roleName: user.role_name || user.role,
    departmentId: user.department_id,
    departmentName: user.department_name || null,
    managedDepartmentId: null
  };
}

function publicDepartment(dept) {
  return {
    id: dept.id,
    name: dept.name,
    leaderUserId: dept.leader_user_id,
    leaderName: dept.leader_name || null,
    managerUserId: dept.manager_user_id,
    headName: dept.head_name || null
  };
}

function publicAdminUser(user) {
  return {
    id: user.id,
    username: user.username,
    displayName: user.display_name,
    role: user.role,
    roleName: user.role_name || user.role,
    departmentId: user.department_id,
    departmentName: user.department_name || null,
    leaderDepartmentNames: user.leader_department_names || '',
    isActive: !!user.is_active,
    createdAt: user.created_at
  };
}

function publicRoleLabel(role) {
  return {
    code: role.code,
    displayName: role.display_name,
    sortOrder: role.sort_order,
    updatedAt: role.updated_at
  };
}

function formatRequest(row, steps, logs) {
  return {
    id: row.id,
    requestCode: row.request_code,
    requestType: row.request_type,
    applicantId: row.applicant_id,
    applicantName: row.applicant_name,
    applicantUsername: row.applicant_username,
    applicantDeptId: row.applicant_dept_id,
    applicantDepartmentName: row.applicant_department_name,
    hostDeptId: row.host_dept_id,
    hostDepartmentName: row.host_department_name,
    title: row.title,
    reason: row.reason,
    destination: row.destination,
    startDate: row.start_date,
    endDate: row.end_date,
    durationDays: row.duration_days,
    returnHome: !!row.return_home,
    holidayFlag: !!row.holiday_flag,
    leaveCounty: !!row.leave_county,
    leaveCity: !!row.leave_city,
    status: row.status,
    currentStep: row.current_step,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    steps: (steps || []).map((step) => ({
      id: step.id,
      level: step.step_level,
      role: step.approver_role,
      roleName: step.role_name || roleText(step.approver_role),
      approverUserId: step.approver_user_id,
      approverName: step.approver_name || null,
      status: step.status,
      comment: step.comment,
      actedAt: step.acted_at
    })),
    logs: (logs || []).map((log) => ({
      id: log.id,
      operatorUserId: log.operator_user_id,
      operatorName: log.operator_name,
      action: log.action,
      detail: log.detail,
      createdAt: log.created_at
    }))
  };
}

function formatRequestSummary(row) {
  return {
    id: row.id,
    requestCode: row.request_code,
    requestType: row.request_type,
    applicantName: row.applicant_name,
    applicantDepartmentName: row.applicant_department_name,
    title: row.title,
    destination: row.destination,
    startDate: row.start_date,
    endDate: row.end_date,
    durationDays: row.duration_days,
    status: row.status,
    currentStep: row.current_step,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function formatAdminStats(stats) {
  return {
    totalUsers: stats.totalUsers,
    totalDepartments: stats.totalDepartments,
    totalRequests: stats.totalRequests,
    pendingRequests: stats.pendingRequests,
    byStatus: stats.byStatus.map((item) => ({ status: item.status, count: item.count })),
    byType: stats.byType.map((item) => ({ type: item.type, count: item.count }))
  };
}

async function authenticate(req) {
  await repo.cleanupExpiredSessions();
  const token = stripBearer(req.headers.authorization);
  if (!token) {
    return null;
  }
  const session = await repo.findSession(token);
  if (!session || !session.is_active) {
    return null;
  }
  return await repo.findUserById(session.user_id);
}

function requireFields(payload, fields) {
  const missing = fields.filter((field) => payload[field] === undefined || payload[field] === null || payload[field] === '');
  if (missing.length > 0) {
    const err = new Error(`缺少必填字段: ${missing.join(', ')}`);
    err.statusCode = 400;
    throw err;
  }
}

function requireAdmin(user) {
  if (user.role !== USER_ROLES.ADMIN) {
    const err = new Error('仅管理员可访问管理后台');
    err.statusCode = 403;
    throw err;
  }
}

function assertDateRange(startDate, endDate) {
  const start = Date.parse(startDate);
  const end = Date.parse(endDate);
  if (Number.isNaN(start) || Number.isNaN(end)) {
    const err = new Error('日期格式错误，应为 YYYY-MM-DD');
    err.statusCode = 400;
    throw err;
  }
  if (end < start) {
    const err = new Error('结束日期不能早于开始日期');
    err.statusCode = 400;
    throw err;
  }
}

async function resolveApproverUserId(role, applicantDept, hostDept) {
  if (role === APPROVER_ROLES.DEPT_HEAD) {
    return applicantDept && applicantDept.manager_user_id;
  }
  if (role === APPROVER_ROLES.LEADER) {
    return applicantDept && applicantDept.leader_user_id;
  }
  if (role === APPROVER_ROLES.HOST_DEPT_HEAD) {
    return hostDept && hostDept.manager_user_id;
  }
  if (role === APPROVER_ROLES.HOST_LEADER) {
    return hostDept && hostDept.leader_user_id;
  }
  if (role === APPROVER_ROLES.BOSS) {
    const boss = await repo.findBossUser();
    return boss && boss.id;
  }
  return null;
}

function roleText(role) {
  const map = {
    [APPROVER_ROLES.DEPT_HEAD]: '部门负责人',
    [APPROVER_ROLES.LEADER]: '分管领导',
    [APPROVER_ROLES.BOSS]: 'boss',
    [APPROVER_ROLES.HOST_DEPT_HEAD]: '用人出差部门负责人',
    [APPROVER_ROLES.HOST_LEADER]: '用人出差部门分管领导'
  };
  return map[role] || role;
}

async function buildRequestFromPayload(payload, user) {
  requireFields(payload, ['requestType', 'title', 'reason', 'startDate', 'endDate']);
  assertDateRange(payload.startDate, payload.endDate);

  if (!Object.values(REQUEST_TYPES).includes(payload.requestType)) {
    const err = new Error('申请类型不支持');
    err.statusCode = 400;
    throw err;
  }

  const applicantDept = user.department_id ? await repo.getDepartmentById(user.department_id) : null;
  if (user.role !== APPROVER_ROLES.BOSS && !applicantDept) {
    const err = new Error('当前用户未绑定部门，不能提交申请');
    err.statusCode = 400;
    throw err;
  }

  const hostDeptId = payload.hostDeptId ? Number(payload.hostDeptId) : null;
  const hostDept = hostDeptId ? await repo.getDepartmentById(hostDeptId) : null;
  if (payload.requestType === REQUEST_TYPES.OUTBOUND_WORK && !hostDept) {
    const err = new Error('因公外出必须选择用人出差部门');
    err.statusCode = 400;
    throw err;
  }

  const durationDays = daysInclusive(payload.startDate, payload.endDate);
  const ctx = {
    requestType: payload.requestType,
    applicantRole: user.role,
    startDate: payload.startDate,
    endDate: payload.endDate,
    returnHome: !!payload.returnHome,
    holidayFlag: !!payload.holidayFlag,
    leaveCounty: !!payload.leaveCounty,
    leaveCity: !!payload.leaveCity
  };
  const flow = buildApprovalFlow(ctx);
  const resolvedSteps = [];
  for (const step of flow) {
    const approverUserId = await resolveApproverUserId(step.role, applicantDept, hostDept);
    if (!approverUserId) {
      const err = new Error(`未配置${roleText(step.role)}，无法提交`);
      err.statusCode = 400;
      throw err;
    }
    if (approverUserId === user.id && flow.length === 1) {
      const err = new Error('审批链只有本人，不能提交自审流程');
      err.statusCode = 400;
      throw err;
    }
    resolvedSteps.push({ ...step, approverUserId });
  }

  const hasApprovals = resolvedSteps.length > 0;
  return {
    request: {
      request_code: await repo.nextRequestCode(),
      request_type: payload.requestType,
      applicant_id: user.id,
      applicant_dept_id: user.department_id || null,
      host_dept_id: hostDeptId,
      title: String(payload.title).trim(),
      reason: String(payload.reason).trim(),
      destination: payload.destination ? String(payload.destination).trim() : null,
      start_date: payload.startDate,
      end_date: payload.endDate,
      duration_days: durationDays,
      return_home: payload.returnHome ? 1 : 0,
      holiday_flag: payload.holidayFlag ? 1 : 0,
      leave_county: payload.leaveCounty ? 1 : 0,
      leave_city: payload.leaveCity ? 1 : 0,
      status: hasApprovals ? REQUEST_STATUS.PENDING : REQUEST_STATUS.APPROVED,
      current_step: hasApprovals ? 1 : 0
    },
    steps: resolvedSteps
  };
}

function assertRole(role) {
  const roles = Object.values(USER_ROLES);
  if (!roles.includes(role)) {
    const err = new Error('用户角色不支持');
    err.statusCode = 400;
    throw err;
  }
}

async function normalizeDepartmentId(value) {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  const id = Number(value);
  if (!Number.isInteger(id)) {
    const err = new Error('部门 ID 格式错误');
    err.statusCode = 400;
    throw err;
  }
  const dept = await repo.getDepartmentById(id);
  if (!dept) {
    const err = new Error('部门不存在');
    err.statusCode = 400;
    throw err;
  }
  return id;
}

async function normalizeUserId(value, label) {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  const id = Number(value);
  if (!Number.isInteger(id)) {
    const err = new Error(`${label} ID 格式错误`);
    err.statusCode = 400;
    throw err;
  }
  const user = await repo.findUserById(id);
  if (!user || !user.is_active) {
    const err = new Error(`${label}不存在或已停用`);
    err.statusCode = 400;
    throw err;
  }
  return id;
}

async function handleAdmin(req, res, user, method, pathname, searchParams) {
  requireAdmin(user);

  if (method === 'GET' && pathname === '/api/admin/stats') {
    ok(res, formatAdminStats(await repo.getAdminStats()));
    return true;
  }

  if (method === 'GET' && pathname === '/api/admin/requests') {
    const filters = {
      status: searchParams.get('status') || '',
      requestType: searchParams.get('requestType') || '',
      keyword: searchParams.get('keyword') || ''
    };
    ok(res, (await repo.listAllRequests(filters)).map(formatRequestSummary));
    return true;
  }

  if (method === 'GET' && pathname === '/api/admin/users') {
    ok(res, (await repo.listUsers()).map(publicAdminUser));
    return true;
  }

  if (method === 'GET' && pathname === '/api/admin/roles') {
    ok(res, (await repo.listRoleLabels()).map(publicRoleLabel));
    return true;
  }

  const roleMatch = pathname.match(/^\/api\/admin\/roles\/([A-Z_]+)$/);
  if (method === 'PUT' && roleMatch) {
    const payload = await parseBody(req);
    requireFields(payload, ['displayName']);
    const code = roleMatch[1];
    assertRole(code);
    const displayName = String(payload.displayName).trim();
    if (!displayName) {
      fail(res, 400, '角色名称不能为空');
      return true;
    }
    const updated = await repo.updateRoleLabel(code, displayName);
    if (!updated) {
      fail(res, 404, '角色不存在');
      return true;
    }
    ok(res, publicRoleLabel(updated));
    return true;
  }

  if (method === 'POST' && pathname === '/api/admin/users') {
    const payload = await parseBody(req);
    requireFields(payload, ['username', 'displayName', 'role', 'password']);
    assertRole(payload.role);
    const departmentId = await normalizeDepartmentId(payload.departmentId);
    const id = await repo.createUser({
      username: String(payload.username).trim(),
      password_hash: hashPassword(String(payload.password)),
      display_name: String(payload.displayName).trim(),
      role: payload.role,
      department_id: departmentId,
      is_active: payload.isActive === false ? 0 : 1
    });
    ok(res, { id });
    return true;
  }

  const userMatch = pathname.match(/^\/api\/admin\/users\/(\d+)$/);
  if (method === 'PUT' && userMatch) {
    const payload = await parseBody(req);
    requireFields(payload, ['displayName', 'role']);
    assertRole(payload.role);
    const id = Number(userMatch[1]);
    const target = await repo.findUserById(id);
    if (!target) {
      fail(res, 404, '用户不存在');
      return true;
    }
    const departmentId = await normalizeDepartmentId(payload.departmentId);
    await repo.updateUser(id, {
      display_name: String(payload.displayName).trim(),
      role: payload.role,
      department_id: departmentId,
      is_active: payload.isActive === false ? 0 : 1
    });
    if (payload.password) {
      await repo.updateUserPassword(id, hashPassword(String(payload.password)));
    }
    ok(res, true);
    return true;
  }

  if (method === 'GET' && pathname === '/api/admin/departments') {
    ok(res, (await repo.listDepartments()).map(publicDepartment));
    return true;
  }

  if (method === 'POST' && pathname === '/api/admin/departments') {
    const payload = await parseBody(req);
    requireFields(payload, ['name']);
    const id = await repo.createDepartment(String(payload.name).trim());
    ok(res, { id });
    return true;
  }

  const departmentMatch = pathname.match(/^\/api\/admin\/departments\/(\d+)$/);
  if (method === 'PUT' && departmentMatch) {
    const payload = await parseBody(req);
    requireFields(payload, ['name']);
    const id = Number(departmentMatch[1]);
    const current = await repo.getDepartmentById(id);
    if (!current) {
      fail(res, 404, '部门不存在');
      return true;
    }
    await repo.updateDepartment(id, {
      name: String(payload.name).trim(),
      leader_user_id: await normalizeUserId(payload.leaderUserId, '分管领导'),
      manager_user_id: await normalizeUserId(payload.managerUserId, '部门负责人')
    });
    ok(res, true);
    return true;
  }

  return false;
}

async function handleLogin(req, res) {
  const payload = await parseBody(req);
  requireFields(payload, ['username', 'password']);
  const user = await repo.findUserByUsername(payload.username);
  if (!user || !verifyPassword(payload.password, user.password_hash)) {
    fail(res, 401, '账号或密码错误');
    return;
  }
  const token = createToken();
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await repo.createSession(token, user.id, expires);
  ok(res, { token, user: publicUser(user), expiresAt: expires.toISOString() });
}

async function handleChangePassword(req, res, user) {
  const payload = await parseBody(req);
  requireFields(payload, ['oldPassword', 'newPassword']);

  const oldPassword = String(payload.oldPassword);
  const newPassword = String(payload.newPassword).trim();
  if (!newPassword || newPassword.length < 6) {
    fail(res, 400, '新密码至少 6 位');
    return true;
  }
  if (!verifyPassword(oldPassword, user.password_hash)) {
    fail(res, 400, '原密码错误');
    return true;
  }
  if (oldPassword === newPassword) {
    fail(res, 400, '新密码不能与原密码相同');
    return true;
  }

  await repo.updateUserPassword(user.id, hashPassword(newPassword));
  await repo.deleteSessionsByUserId(user.id);
  ok(res, true);
  return true;
}

async function handleAuthenticated(req, res, method, pathname, searchParams) {
  const user = await authenticate(req);
  if (!user) {
    fail(res, 401, '请先登录');
    return true;
  }

  if (method === 'GET' && pathname === '/api/me') {
    ok(res, publicUser(user));
    return true;
  }

  if (method === 'POST' && pathname === '/api/logout') {
    const token = stripBearer(req.headers.authorization);
    await repo.deleteSession(token);
    ok(res, true);
    return true;
  }

  if (method === 'POST' && pathname === '/api/change-password') {
    return handleChangePassword(req, res, user);
  }

  if (method === 'GET' && pathname === '/api/departments') {
    ok(res, (await repo.listDepartments()).map(publicDepartment));
    return true;
  }

  if (method === 'GET' && pathname === '/api/users') {
    ok(res, (await repo.listUsers()).map((u) => ({
      id: u.id,
      username: u.username,
      displayName: u.display_name,
      role: u.role,
      roleName: u.role_name || u.role,
      departmentName: u.department_name,
      managedDepartmentName: null
    })));
    return true;
  }

  if (pathname.startsWith('/api/admin/')) {
    return handleAdmin(req, res, user, method, pathname, searchParams);
  }

  if (method === 'POST' && pathname === '/api/requests') {
    if (user.role === USER_ROLES.ADMIN) {
      fail(res, 403, '管理员账号只能访问管理后台');
      return true;
    }
    const payload = await parseBody(req);
    const built = await buildRequestFromPayload(payload, user);
    const requestId = await repo.createRequest(built.request);
    await repo.insertRequestSteps(requestId, built.steps);
    await repo.insertRequestLog(requestId, user.id, 'CREATE', '提交申请');
    if (built.steps.length === 0) {
      await repo.insertRequestLog(requestId, user.id, 'AUTO_APPROVED', '该事项不触发逐级审批，系统自动办结');
    }
    const request = await repo.getRequestById(requestId);
    ok(res, formatRequest(request, await repo.listRequestSteps(requestId), await repo.listRequestLogs(requestId)));
    return true;
  }

  if (method === 'GET' && pathname === '/api/requests') {
    ok(res, (await repo.listRequestsForUser(user)).map(formatRequestSummary));
    return true;
  }

  if (method === 'GET' && pathname === '/api/approvals') {
    ok(res, (await repo.listPendingForApprover(user)).map(formatRequestSummary));
    return true;
  }

  const requestDetailMatch = pathname.match(/^\/api\/requests\/(\d+)$/);
  if (method === 'GET' && requestDetailMatch) {
    const requestId = Number(requestDetailMatch[1]);
    const row = await repo.getRequestById(requestId);
    if (!row) {
      fail(res, 404, '申请不存在');
      return true;
    }
    const steps = await repo.listRequestSteps(requestId);
    const canView = row.applicant_id === user.id || steps.some((step) => step.approver_user_id === user.id);
    if (!canView && user.role !== APPROVER_ROLES.BOSS && user.role !== USER_ROLES.ADMIN) {
      fail(res, 403, '无权查看该申请');
      return true;
    }
    ok(res, formatRequest(row, steps, await repo.listRequestLogs(requestId)));
    return true;
  }

  const approveMatch = pathname.match(/^\/api\/requests\/(\d+)\/approve$/);
  if (method === 'POST' && approveMatch) {
    const payload = await parseBody(req);
    const requestId = Number(approveMatch[1]);
    const row = await repo.getRequestById(requestId);
    if (!row) {
      fail(res, 404, '申请不存在');
      return true;
    }
    if (row.status !== REQUEST_STATUS.PENDING) {
      fail(res, 400, '该申请已办结，不能重复审批');
      return true;
    }
    const step = await repo.getNextPendingStep(requestId);
    if (!step) {
      fail(res, 400, '该申请没有待审批节点');
      return true;
    }
    if (step.approver_user_id !== user.id) {
      fail(res, 403, '当前节点不属于你审批');
      return true;
    }

    const action = String(payload.action || '').toUpperCase();
    if (!['APPROVE', 'REJECT'].includes(action)) {
      fail(res, 400, '审批动作必须为 APPROVE 或 REJECT');
      return true;
    }

    const comment = payload.comment ? String(payload.comment).trim() : '';
    if (action === 'REJECT' && !comment) {
      fail(res, 400, '驳回时必须填写意见');
      return true;
    }

    if (action === 'REJECT') {
      await repo.updateStepStatus(step.id, STEP_STATUS.REJECTED, comment, user.id);
      await repo.skipWaitingSteps(requestId);
      await repo.updateRequestStatus(requestId, REQUEST_STATUS.REJECTED, step.step_level);
      await repo.insertRequestLog(requestId, user.id, 'REJECT', comment || '审批驳回');
    } else {
      await repo.updateStepStatus(step.id, STEP_STATUS.APPROVED, comment, user.id);
      await repo.insertRequestLog(requestId, user.id, 'APPROVE', comment || '审批通过');
      const nextStep = await repo.getNextWaitingStep(requestId);
      if (nextStep) {
        await repo.activateRequestStep(requestId, nextStep.step_level);
        await repo.updateRequestStatus(requestId, REQUEST_STATUS.PENDING, nextStep.step_level);
      } else {
        await repo.updateRequestStatus(requestId, REQUEST_STATUS.APPROVED, 0);
        await repo.insertRequestLog(requestId, user.id, 'FINISH', '流程审批完成');
      }
    }

    const updated = await repo.getRequestById(requestId);
    ok(res, formatRequest(updated, await repo.listRequestSteps(requestId), await repo.listRequestLogs(requestId)));
    return true;
  }

  return false;
}

async function router(req, res) {
  if (req.method === 'OPTIONS') {
    send(res, 204, {});
    return;
  }
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = url.pathname.replace(/\/$/, '') || '/';
  const method = req.method.toUpperCase();
  try {
    if (method === 'GET' && tryServeAdmin(pathname, res)) {
      return;
    }
    if (method === 'GET' && pathname === '/') {
      ok(res, { name: '请销假及外出报备服务', version: '1.0.0' });
      return;
    }
    if (method === 'POST' && pathname === '/api/login') {
      await handleLogin(req, res);
      return;
    }

    const handled = await handleAuthenticated(req, res, method, pathname, url.searchParams);
    if (!handled) {
      fail(res, 404, '接口不存在');
    }
  } catch (err) {
    fail(res, err.statusCode || 500, err.message || '服务异常');
  }
}

async function startServer(port = PORT) {
  await initDb();
  const server = http.createServer(router);
  server.listen(port, () => {
    console.log(`Leave report backend running at http://127.0.0.1:${port}`);
  });
  return server;
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}

module.exports = {
  closeDb,
  router,
  startServer
};
