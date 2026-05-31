const { getDb } = require('./db');
const { REQUEST_STATUS, STEP_STATUS } = require('./workflow');

async function query(sql, params = []) {
  const [rows] = await getDb().query(sql, params);
  return rows;
}

async function execute(sql, params = []) {
  const [result] = await getDb().execute(sql, params);
  return result;
}

async function findUserByUsername(username) {
  const rows = await query(`
    SELECT u.*,
      d.name AS department_name,
      d.leader_user_id,
      d.manager_user_id,
      rl.display_name AS role_name
    FROM users u
    LEFT JOIN departments d ON d.id = u.department_id
    LEFT JOIN role_labels rl ON rl.code = u.role
    WHERE u.username = ? AND u.is_active = 1
    LIMIT 1
  `, [username]);
  return rows[0] || null;
}

async function findUserById(id) {
  const rows = await query(`
    SELECT u.*,
      d.name AS department_name,
      d.leader_user_id,
      d.manager_user_id,
      rl.display_name AS role_name
    FROM users u
    LEFT JOIN departments d ON d.id = u.department_id
    LEFT JOIN role_labels rl ON rl.code = u.role
    WHERE u.id = ?
    LIMIT 1
  `, [id]);
  return rows[0] || null;
}

async function listDepartments() {
  return query(`
    SELECT d.*,
      lu.display_name AS leader_name,
      hu.display_name AS head_name
    FROM departments d
    LEFT JOIN users lu ON lu.id = d.leader_user_id
    LEFT JOIN users hu ON hu.id = d.manager_user_id
    ORDER BY d.id
  `);
}

async function createSession(token, userId, expiresAt) {
  await execute(`
    INSERT INTO sessions(token, user_id, expires_at)
    VALUES(?, ?, ?)
  `, [token, userId, expiresAt]);
}

async function findSession(token) {
  const rows = await query(`
    SELECT s.*,
      u.username,
      u.display_name,
      u.role,
      u.department_id,
      u.is_active,
      rl.display_name AS role_name
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    LEFT JOIN role_labels rl ON rl.code = u.role
    WHERE s.token = ?
    LIMIT 1
  `, [token]);
  return rows[0] || null;
}

async function deleteSession(token) {
  await execute('DELETE FROM sessions WHERE token = ?', [token]);
}

async function deleteSessionsByUserId(userId) {
  await execute('DELETE FROM sessions WHERE user_id = ?', [userId]);
}

async function cleanupExpiredSessions() {
  await execute('DELETE FROM sessions WHERE expires_at <= NOW()');
}

async function nextRequestCode() {
  const rows = await query(`
    SELECT request_code
    FROM request_forms
    ORDER BY id DESC
    LIMIT 1
  `);
  const row = rows[0];
  const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const seq = row ? Number(row.request_code.slice(-4)) + 1 : 1;
  return `LR${today}${String(seq).padStart(4, '0')}`;
}

async function createRequest(payload) {
  const result = await execute(`
    INSERT INTO request_forms(
      request_code, request_type, applicant_id, applicant_dept_id, host_dept_id,
      title, reason, destination, start_date, end_date, duration_days,
      return_home, holiday_flag, leave_county, leave_city, status, current_step
    ) VALUES (
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?
    )
  `, [
    payload.request_code,
    payload.request_type,
    payload.applicant_id,
    payload.applicant_dept_id,
    payload.host_dept_id,
    payload.title,
    payload.reason,
    payload.destination,
    payload.start_date,
    payload.end_date,
    payload.duration_days,
    payload.return_home,
    payload.holiday_flag,
    payload.leave_county,
    payload.leave_city,
    payload.status,
    payload.current_step
  ]);
  return result.insertId;
}

async function insertRequestSteps(requestId, steps) {
  if (!steps.length) {
    return;
  }
  for (const step of steps) {
    await execute(`
      INSERT INTO request_steps(request_id, step_level, approver_role, approver_user_id, status)
      VALUES(?, ?, ?, ?, ?)
    `, [
      requestId,
      step.level,
      step.role,
      step.approverUserId || null,
      step.level === 1 ? STEP_STATUS.PENDING : STEP_STATUS.WAITING
    ]);
  }
}

async function insertRequestLog(requestId, operatorUserId, action, detail) {
  await execute(`
    INSERT INTO request_logs(request_id, operator_user_id, action, detail)
    VALUES(?, ?, ?, ?)
  `, [requestId, operatorUserId, action, detail || null]);
}

async function getRequestById(id) {
  const rows = await query(`
    SELECT r.*,
      a.display_name AS applicant_name,
      a.username AS applicant_username,
      d.name AS applicant_department_name,
      h.name AS host_department_name
    FROM request_forms r
    JOIN users a ON a.id = r.applicant_id
    LEFT JOIN departments d ON d.id = r.applicant_dept_id
    LEFT JOIN departments h ON h.id = r.host_dept_id
    WHERE r.id = ?
    LIMIT 1
  `, [id]);
  return rows[0] || null;
}

async function listRequestSteps(requestId) {
  return query(`
    SELECT s.*,
      u.display_name AS approver_name,
      u.username AS approver_username,
      rl.display_name AS role_name
    FROM request_steps s
    LEFT JOIN users u ON u.id = s.approver_user_id
    LEFT JOIN role_labels rl ON rl.code = s.approver_role
    WHERE s.request_id = ?
    ORDER BY s.step_level ASC, s.id ASC
  `, [requestId]);
}

async function listRequestLogs(requestId) {
  return query(`
    SELECT l.*, u.display_name AS operator_name, u.username AS operator_username
    FROM request_logs l
    JOIN users u ON u.id = l.operator_user_id
    WHERE l.request_id = ?
    ORDER BY l.id ASC
  `, [requestId]);
}

async function listRequestsForUser(user) {
  return query(`
    SELECT r.*, a.display_name AS applicant_name, d.name AS applicant_department_name
    FROM request_forms r
    JOIN users a ON a.id = r.applicant_id
    LEFT JOIN departments d ON d.id = r.applicant_dept_id
    WHERE r.applicant_id = ?
    ORDER BY r.id DESC
  `, [user.id]);
}

async function listAllRequests(filters = {}) {
  const where = [];
  const params = [];
  if (filters.status) {
    where.push('r.status = ?');
    params.push(filters.status);
  }
  if (filters.requestType) {
    where.push('r.request_type = ?');
    params.push(filters.requestType);
  }
  if (filters.keyword) {
    where.push('(r.title LIKE ? OR r.reason LIKE ? OR a.display_name LIKE ? OR r.request_code LIKE ?)');
    const keyword = `%${filters.keyword}%`;
    params.push(keyword, keyword, keyword, keyword);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  return query(`
    SELECT r.*,
      a.display_name AS applicant_name,
      d.name AS applicant_department_name,
      h.name AS host_department_name
    FROM request_forms r
    JOIN users a ON a.id = r.applicant_id
    LEFT JOIN departments d ON d.id = r.applicant_dept_id
    LEFT JOIN departments h ON h.id = r.host_dept_id
    ${whereSql}
    ORDER BY r.id DESC
    LIMIT 300
  `, params);
}

async function getAdminStats() {
  const [statusRows, typeRows, totalUsersRows, totalDepartmentsRows, totalRequestsRows, pendingRequestsRows] = await Promise.all([
    query(`
      SELECT status, COUNT(1) AS count
      FROM request_forms
      GROUP BY status
    `),
    query(`
      SELECT request_type AS type, COUNT(1) AS count
      FROM request_forms
      GROUP BY request_type
    `),
    query('SELECT COUNT(1) AS count FROM users WHERE is_active = 1'),
    query('SELECT COUNT(1) AS count FROM departments'),
    query('SELECT COUNT(1) AS count FROM request_forms'),
    query("SELECT COUNT(1) AS count FROM request_forms WHERE status = 'PENDING'")
  ]);
  return {
    totalUsers: Number(totalUsersRows[0]?.count || 0),
    totalDepartments: Number(totalDepartmentsRows[0]?.count || 0),
    totalRequests: Number(totalRequestsRows[0]?.count || 0),
    pendingRequests: Number(pendingRequestsRows[0]?.count || 0),
    byStatus: statusRows,
    byType: typeRows
  };
}

async function listPendingForApprover(user) {
  return query(`
    SELECT r.*, a.display_name AS applicant_name, d.name AS applicant_department_name
    FROM request_steps s
    JOIN request_forms r ON r.id = s.request_id
    JOIN users a ON a.id = r.applicant_id
    LEFT JOIN departments d ON d.id = r.applicant_dept_id
    WHERE s.status = ?
      AND r.status = ?
      AND s.approver_user_id = ?
      AND s.step_level = r.current_step
    ORDER BY r.id DESC, s.step_level ASC
  `, [STEP_STATUS.PENDING, REQUEST_STATUS.PENDING, user.id]);
}

async function getNextPendingStep(requestId) {
  const rows = await query(`
    SELECT *
    FROM request_steps
    WHERE request_id = ? AND status = ?
    ORDER BY step_level ASC, id ASC
    LIMIT 1
  `, [requestId, STEP_STATUS.PENDING]);
  return rows[0] || null;
}

async function getNextWaitingStep(requestId) {
  const rows = await query(`
    SELECT *
    FROM request_steps
    WHERE request_id = ? AND status = ?
    ORDER BY step_level ASC, id ASC
    LIMIT 1
  `, [requestId, STEP_STATUS.WAITING]);
  return rows[0] || null;
}

async function updateStepStatus(stepId, status, comment, approverUserId) {
  await execute(`
    UPDATE request_steps
    SET status = ?, comment = ?, approver_user_id = COALESCE(approver_user_id, ?), acted_at = NOW()
    WHERE id = ?
  `, [status, comment || null, approverUserId, stepId]);
}

async function activateRequestStep(requestId, stepLevel) {
  await execute(`
    UPDATE request_steps
    SET status = ?
    WHERE request_id = ? AND step_level = ? AND status = ?
  `, [STEP_STATUS.PENDING, requestId, stepLevel, STEP_STATUS.WAITING]);
}

async function skipWaitingSteps(requestId) {
  await execute(`
    UPDATE request_steps
    SET status = ?
    WHERE request_id = ? AND status = ?
  `, [STEP_STATUS.SKIPPED, requestId, STEP_STATUS.WAITING]);
}

async function updateRequestStatus(requestId, status, currentStep) {
  await execute(`
    UPDATE request_forms
    SET status = ?, current_step = ?, updated_at = NOW()
    WHERE id = ?
  `, [status, currentStep, requestId]);
}

async function getDepartmentById(id) {
  const rows = await query('SELECT * FROM departments WHERE id = ? LIMIT 1', [id]);
  return rows[0] || null;
}

async function listUsers() {
  return query(`
    SELECT u.*,
      d.name AS department_name,
      rl.display_name AS role_name,
      (
        SELECT GROUP_CONCAT(ld.name ORDER BY ld.id SEPARATOR '、')
        FROM departments ld
        WHERE ld.leader_user_id = u.id
      ) AS leader_department_names
    FROM users u
    LEFT JOIN departments d ON d.id = u.department_id
    LEFT JOIN role_labels rl ON rl.code = u.role
    ORDER BY u.id
  `);
}

async function listRoleLabels() {
  return query(`
    SELECT code, display_name, sort_order, updated_at
    FROM role_labels
    ORDER BY sort_order ASC, code ASC
  `);
}

async function findRoleLabel(code) {
  const rows = await query(`
    SELECT code, display_name, sort_order, updated_at
    FROM role_labels
    WHERE code = ?
    LIMIT 1
  `, [code]);
  return rows[0] || null;
}

async function updateRoleLabel(code, displayName) {
  await execute(`
    UPDATE role_labels
    SET display_name = ?, updated_at = NOW()
    WHERE code = ?
  `, [displayName, code]);
  return findRoleLabel(code);
}

async function createUser(payload) {
  const result = await execute(`
    INSERT INTO users(username, password_hash, display_name, role, department_id, is_active)
    VALUES(?, ?, ?, ?, ?, ?)
  `, [
    payload.username,
    payload.password_hash,
    payload.display_name,
    payload.role,
    payload.department_id,
    payload.is_active
  ]);
  return result.insertId;
}

async function updateUser(id, payload) {
  await execute(`
    UPDATE users
    SET display_name = ?,
      role = ?,
      department_id = ?,
      is_active = ?
    WHERE id = ?
  `, [payload.display_name, payload.role, payload.department_id, payload.is_active, id]);
}

async function updateUserPassword(id, passwordHash) {
  await execute('UPDATE users SET password_hash = ? WHERE id = ?', [passwordHash, id]);
}

async function createDepartment(name) {
  const result = await execute('INSERT INTO departments(name) VALUES(?)', [name]);
  return result.insertId;
}

async function updateDepartment(id, payload) {
  await execute(`
    UPDATE departments
    SET name = ?,
      leader_user_id = ?,
      manager_user_id = ?
    WHERE id = ?
  `, [payload.name, payload.leader_user_id, payload.manager_user_id, id]);
}

async function findBossUser() {
  const rows = await query(`
    SELECT *
    FROM users
    WHERE role = 'BOSS' AND is_active = 1
    ORDER BY id ASC
    LIMIT 1
  `);
  return rows[0] || null;
}

module.exports = {
  findUserByUsername,
  findUserById,
  listDepartments,
  createSession,
  findSession,
  deleteSession,
  deleteSessionsByUserId,
  cleanupExpiredSessions,
  nextRequestCode,
  createRequest,
  insertRequestSteps,
  insertRequestLog,
  getRequestById,
  listRequestSteps,
  listRequestLogs,
  listRequestsForUser,
  listAllRequests,
  getAdminStats,
  listPendingForApprover,
  getNextPendingStep,
  getNextWaitingStep,
  updateStepStatus,
  activateRequestStep,
  skipWaitingSteps,
  updateRequestStatus,
  getDepartmentById,
  listUsers,
  listRoleLabels,
  findRoleLabel,
  updateRoleLabel,
  createUser,
  updateUser,
  updateUserPassword,
  createDepartment,
  updateDepartment,
  findBossUser
};
