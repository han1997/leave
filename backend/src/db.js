const mysql = require('mysql2/promise');
const { hashPassword } = require('./security');
const { APPROVER_ROLES, USER_ROLES, REQUEST_STATUS, STEP_STATUS } = require('./workflow');

const DB_NAME = process.env.MYSQL_DATABASE || 'leave_report';

const DB_CONFIG = {
  host: process.env.MYSQL_HOST || '127.0.0.1',
  port: Number(process.env.MYSQL_PORT || 3306),
  user: process.env.MYSQL_USER || 'root',
  password: process.env.MYSQL_PASSWORD || 'Hanhuiyuan@1',
  database: DB_NAME,
  waitForConnections: true,
  connectionLimit: Number(process.env.MYSQL_CONNECTION_LIMIT || 10),
  charset: 'utf8mb4',
  timezone: '+08:00',
  dateStrings: true,
  multipleStatements: false
};

let pool;

function getDb() {
  if (!pool) {
    pool = mysql.createPool(DB_CONFIG);
  }
  return pool;
}

async function execStatements(statements) {
  for (const sql of statements) {
    await getDb().execute(sql);
  }
}

async function ensureDatabase() {
  const connection = await mysql.createConnection({
    host: DB_CONFIG.host,
    port: DB_CONFIG.port,
    user: DB_CONFIG.user,
    password: DB_CONFIG.password,
    charset: DB_CONFIG.charset,
    timezone: DB_CONFIG.timezone,
    dateStrings: DB_CONFIG.dateStrings
  });
  try {
    await connection.query(
      `CREATE DATABASE IF NOT EXISTS \`${DB_NAME.replace(/`/g, '``')}\`
       DEFAULT CHARACTER SET utf8mb4
       COLLATE utf8mb4_unicode_ci`
    );
  } finally {
    await connection.end();
  }
}

async function runMigrations() {
  await execStatements([
    `CREATE TABLE IF NOT EXISTS departments (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT,
      name VARCHAR(100) NOT NULL,
      leader_user_id INT UNSIGNED NULL,
      manager_user_id INT UNSIGNED NULL,
      PRIMARY KEY (id),
      UNIQUE KEY uk_departments_name (name),
      KEY idx_departments_leader (leader_user_id),
      KEY idx_departments_manager (manager_user_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

    `CREATE TABLE IF NOT EXISTS users (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT,
      username VARCHAR(80) NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      display_name VARCHAR(100) NOT NULL,
      role VARCHAR(40) NOT NULL,
      department_id INT UNSIGNED NULL,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uk_users_username (username),
      KEY idx_users_department (department_id),
      KEY idx_users_role_active (role, is_active),
      CONSTRAINT fk_users_department
        FOREIGN KEY (department_id) REFERENCES departments(id)
        ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

    `CREATE TABLE IF NOT EXISTS role_labels (
      code VARCHAR(40) NOT NULL,
      display_name VARCHAR(100) NOT NULL,
      sort_order INT NOT NULL DEFAULT 0,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (code)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

    `CREATE TABLE IF NOT EXISTS sessions (
      token VARCHAR(96) NOT NULL,
      user_id INT UNSIGNED NOT NULL,
      expires_at DATETIME NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (token),
      KEY idx_sessions_user (user_id),
      KEY idx_sessions_expires (expires_at),
      CONSTRAINT fk_sessions_user
        FOREIGN KEY (user_id) REFERENCES users(id)
        ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

    `CREATE TABLE IF NOT EXISTS request_forms (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT,
      request_code VARCHAR(32) NOT NULL,
      request_type VARCHAR(40) NOT NULL,
      applicant_id INT UNSIGNED NOT NULL,
      applicant_dept_id INT UNSIGNED NULL,
      host_dept_id INT UNSIGNED NULL,
      title VARCHAR(200) NOT NULL,
      reason TEXT NOT NULL,
      destination VARCHAR(200) NULL,
      start_date DATE NOT NULL,
      end_date DATE NOT NULL,
      duration_days INT NOT NULL,
      return_home TINYINT(1) NOT NULL DEFAULT 0,
      holiday_flag TINYINT(1) NOT NULL DEFAULT 0,
      leave_county TINYINT(1) NOT NULL DEFAULT 0,
      leave_city TINYINT(1) NOT NULL DEFAULT 0,
      status VARCHAR(40) NOT NULL DEFAULT '${REQUEST_STATUS.PENDING}',
      current_step INT NOT NULL DEFAULT 1,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uk_request_forms_code (request_code),
      KEY idx_request_forms_applicant (applicant_id),
      KEY idx_request_forms_status (status),
      KEY idx_request_forms_created (created_at),
      CONSTRAINT fk_request_forms_applicant
        FOREIGN KEY (applicant_id) REFERENCES users(id),
      CONSTRAINT fk_request_forms_applicant_dept
        FOREIGN KEY (applicant_dept_id) REFERENCES departments(id)
        ON DELETE SET NULL,
      CONSTRAINT fk_request_forms_host_dept
        FOREIGN KEY (host_dept_id) REFERENCES departments(id)
        ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

    `CREATE TABLE IF NOT EXISTS request_steps (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT,
      request_id INT UNSIGNED NOT NULL,
      step_level INT NOT NULL,
      approver_role VARCHAR(40) NOT NULL,
      approver_user_id INT UNSIGNED NULL,
      status VARCHAR(40) NOT NULL DEFAULT '${STEP_STATUS.PENDING}',
      comment TEXT NULL,
      acted_at DATETIME NULL,
      PRIMARY KEY (id),
      KEY idx_request_steps_request (request_id, step_level),
      KEY idx_request_steps_approver (approver_user_id, status, step_level),
      CONSTRAINT fk_request_steps_request
        FOREIGN KEY (request_id) REFERENCES request_forms(id)
        ON DELETE CASCADE,
      CONSTRAINT fk_request_steps_approver
        FOREIGN KEY (approver_user_id) REFERENCES users(id)
        ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

    `CREATE TABLE IF NOT EXISTS request_logs (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT,
      request_id INT UNSIGNED NOT NULL,
      operator_user_id INT UNSIGNED NOT NULL,
      action VARCHAR(40) NOT NULL,
      detail TEXT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_request_logs_request (request_id, id),
      CONSTRAINT fk_request_logs_request
        FOREIGN KEY (request_id) REFERENCES request_forms(id)
        ON DELETE CASCADE,
      CONSTRAINT fk_request_logs_operator
        FOREIGN KEY (operator_user_id) REFERENCES users(id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
  ]);
}

async function seedRoleLabels() {
  const roles = [
    [USER_ROLES.ADMIN, '管理员', 1],
    [USER_ROLES.BOSS, 'boss', 2],
    [USER_ROLES.LEADER, '分管领导', 3],
    [USER_ROLES.DEPT_HEAD, '部门负责人', 4],
    [USER_ROLES.STAFF, '普通员工', 5]
  ];
  for (const role of roles) {
    await getDb().execute(
      `INSERT IGNORE INTO role_labels(code, display_name, sort_order)
       VALUES(?, ?, ?)`,
      role
    );
  }
}

async function ensureAdminUser() {
  const [rows] = await getDb().execute('SELECT id FROM users WHERE username = ?', ['admin']);
  if (rows.length > 0) {
    await getDb().execute(
      `UPDATE users
       SET role = ?, department_id = NULL, is_active = 1
       WHERE username = ?`,
      [USER_ROLES.ADMIN, 'admin']
    );
    return;
  }
  await getDb().execute(
    `INSERT INTO users(username, password_hash, display_name, role, department_id, is_active)
     VALUES(?, ?, ?, ?, NULL, 1)`,
    ['admin', hashPassword('admin123456'), '系统管理员', USER_ROLES.ADMIN]
  );
}

async function insertUser(username, passwordHash, displayName, role, departmentId = null) {
  const [result] = await getDb().execute(
    `INSERT INTO users(username, password_hash, display_name, role, department_id)
     VALUES(?, ?, ?, ?, ?)`,
    [username, passwordHash, displayName, role, departmentId]
  );
  return result.insertId;
}

async function seedDefaults() {
  const [[row]] = await getDb().query('SELECT COUNT(1) AS c FROM users');
  if (Number(row.c) > 0) {
    return;
  }

  const departments = ['综合部', '财务部', '工程部', '市场部'];
  for (const name of departments) {
    await getDb().execute('INSERT INTO departments(name) VALUES(?)', [name]);
  }

  const bossPwd = hashPassword('boss123456');
  const leaderPwd = hashPassword('leader123456');
  const deptPwd = hashPassword('dept123456');
  const staffPwd = hashPassword('staff123456');

  await insertUser('boss', bossPwd, '董事长', APPROVER_ROLES.BOSS);

  const [deptRows] = await getDb().query('SELECT id, name FROM departments ORDER BY id');
  const deptByName = {};
  for (const dept of deptRows) {
    deptByName[dept.name] = dept.id;
  }

  const leader1Id = await insertUser('leader_a', leaderPwd, '分管领导A', APPROVER_ROLES.LEADER);
  const leader2Id = await insertUser('leader_b', leaderPwd, '分管领导B', APPROVER_ROLES.LEADER);

  const deptHeadUsers = [
    ['head_zh', '综合部负责人', deptByName['综合部'], leader1Id],
    ['head_cw', '财务部负责人', deptByName['财务部'], leader1Id],
    ['head_gc', '工程部负责人', deptByName['工程部'], leader2Id],
    ['head_sc', '市场部负责人', deptByName['市场部'], leader2Id]
  ];

  for (const [username, display, deptId, leaderId] of deptHeadUsers) {
    const deptHeadId = await insertUser(username, deptPwd, display, APPROVER_ROLES.DEPT_HEAD, deptId);
    await getDb().execute(
      `UPDATE departments
       SET leader_user_id = ?, manager_user_id = ?
       WHERE id = ?`,
      [leaderId, deptHeadId, deptId]
    );
  }

  const staffUsers = [
    ['staff_zh_1', '综合部员工1', deptByName['综合部']],
    ['staff_zh_2', '综合部员工2', deptByName['综合部']],
    ['staff_cw_1', '财务部员工1', deptByName['财务部']],
    ['staff_gc_1', '工程部员工1', deptByName['工程部']],
    ['staff_sc_1', '市场部员工1', deptByName['市场部']]
  ];
  for (const [username, display, deptId] of staffUsers) {
    await insertUser(username, staffPwd, display, USER_ROLES.STAFF, deptId);
  }
}

async function closeDb() {
  if (!pool) {
    return;
  }
  await pool.end();
  pool = null;
}

async function initDb() {
  await ensureDatabase();
  await runMigrations();
  await seedRoleLabels();
  await seedDefaults();
  await ensureAdminUser();
}

module.exports = {
  initDb,
  getDb,
  closeDb
};
