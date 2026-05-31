-- Bootstrap script for the leave_report MySQL database.
-- It creates the schema and role labels only.
-- Default users are still seeded by backend/src/db.js on first startup.

CREATE DATABASE IF NOT EXISTS `leave_report`
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `leave_report`;

CREATE TABLE IF NOT EXISTS `departments` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(100) NOT NULL,
  `leader_user_id` INT UNSIGNED NULL,
  `manager_user_id` INT UNSIGNED NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_departments_name` (`name`),
  KEY `idx_departments_leader` (`leader_user_id`),
  KEY `idx_departments_manager` (`manager_user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `users` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `username` VARCHAR(80) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `display_name` VARCHAR(100) NOT NULL,
  `role` VARCHAR(40) NOT NULL,
  `department_id` INT UNSIGNED NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_users_username` (`username`),
  KEY `idx_users_department` (`department_id`),
  KEY `idx_users_role_active` (`role`, `is_active`),
  CONSTRAINT `fk_users_department`
    FOREIGN KEY (`department_id`) REFERENCES `departments` (`id`)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `role_labels` (
  `code` VARCHAR(40) NOT NULL,
  `display_name` VARCHAR(100) NOT NULL,
  `sort_order` INT NOT NULL DEFAULT 0,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sessions` (
  `token` VARCHAR(96) NOT NULL,
  `user_id` INT UNSIGNED NOT NULL,
  `expires_at` DATETIME NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`token`),
  KEY `idx_sessions_user` (`user_id`),
  KEY `idx_sessions_expires` (`expires_at`),
  CONSTRAINT `fk_sessions_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `request_forms` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `request_code` VARCHAR(32) NOT NULL,
  `request_type` VARCHAR(40) NOT NULL,
  `applicant_id` INT UNSIGNED NOT NULL,
  `applicant_dept_id` INT UNSIGNED NULL,
  `host_dept_id` INT UNSIGNED NULL,
  `title` VARCHAR(200) NOT NULL,
  `reason` TEXT NOT NULL,
  `destination` VARCHAR(200) NULL,
  `start_date` DATE NOT NULL,
  `end_date` DATE NOT NULL,
  `duration_days` INT NOT NULL,
  `return_home` TINYINT(1) NOT NULL DEFAULT 0,
  `holiday_flag` TINYINT(1) NOT NULL DEFAULT 0,
  `leave_county` TINYINT(1) NOT NULL DEFAULT 0,
  `leave_city` TINYINT(1) NOT NULL DEFAULT 0,
  `status` VARCHAR(40) NOT NULL DEFAULT 'PENDING',
  `current_step` INT NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_request_forms_code` (`request_code`),
  KEY `idx_request_forms_applicant` (`applicant_id`),
  KEY `idx_request_forms_status` (`status`),
  KEY `idx_request_forms_created` (`created_at`),
  CONSTRAINT `fk_request_forms_applicant`
    FOREIGN KEY (`applicant_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_request_forms_applicant_dept`
    FOREIGN KEY (`applicant_dept_id`) REFERENCES `departments` (`id`)
    ON DELETE SET NULL,
  CONSTRAINT `fk_request_forms_host_dept`
    FOREIGN KEY (`host_dept_id`) REFERENCES `departments` (`id`)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `request_steps` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `request_id` INT UNSIGNED NOT NULL,
  `step_level` INT NOT NULL,
  `approver_role` VARCHAR(40) NOT NULL,
  `approver_user_id` INT UNSIGNED NULL,
  `status` VARCHAR(40) NOT NULL DEFAULT 'PENDING',
  `comment` TEXT NULL,
  `acted_at` DATETIME NULL,
  PRIMARY KEY (`id`),
  KEY `idx_request_steps_request` (`request_id`, `step_level`),
  KEY `idx_request_steps_approver` (`approver_user_id`, `status`, `step_level`),
  CONSTRAINT `fk_request_steps_request`
    FOREIGN KEY (`request_id`) REFERENCES `request_forms` (`id`)
    ON DELETE CASCADE,
  CONSTRAINT `fk_request_steps_approver`
    FOREIGN KEY (`approver_user_id`) REFERENCES `users` (`id`)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `request_logs` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `request_id` INT UNSIGNED NOT NULL,
  `operator_user_id` INT UNSIGNED NOT NULL,
  `action` VARCHAR(40) NOT NULL,
  `detail` TEXT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_request_logs_request` (`request_id`, `id`),
  CONSTRAINT `fk_request_logs_request`
    FOREIGN KEY (`request_id`) REFERENCES `request_forms` (`id`)
    ON DELETE CASCADE,
  CONSTRAINT `fk_request_logs_operator`
    FOREIGN KEY (`operator_user_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO `role_labels` (`code`, `display_name`, `sort_order`)
VALUES
  ('ADMIN', '管理员', 1),
  ('BOSS', 'boss', 2),
  ('LEADER', '分管领导', 3),
  ('DEPT_HEAD', '部门负责人', 4),
  ('STAFF', '普通员工', 5);
