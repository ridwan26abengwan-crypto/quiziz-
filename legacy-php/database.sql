-- =====================================================================
-- EduPancasila Quiz - MySQL Database Schema (XAMPP)
-- Catatan: Tabel dan data awal juga dibuat otomatis oleh api/config.php
-- saat aplikasi pertama kali diakses. File ini disediakan jika ingin
-- mengimpor manual melalui phpMyAdmin.
-- =====================================================================

CREATE DATABASE IF NOT EXISTS `edupancasila_db`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `edupancasila_db`;

CREATE TABLE IF NOT EXISTS `users` (
  `uid` VARCHAR(64) NOT NULL,
  `name` VARCHAR(120) NOT NULL,
  `email` VARCHAR(160) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `role` ENUM('admin', 'teacher', 'pending', 'rejected') NOT NULL DEFAULT 'pending',
  `invite_code` VARCHAR(32) DEFAULT NULL,
  `api_token` VARCHAR(128) DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`uid`),
  UNIQUE KEY `uniq_users_email` (`email`),
  KEY `idx_users_token` (`api_token`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `teacher_invites` (
  `code` VARCHAR(32) NOT NULL,
  `label` VARCHAR(100) NOT NULL,
  `created_by_uid` VARCHAR(64) NOT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `max_uses` INT NOT NULL DEFAULT 5,
  `used_count` INT NOT NULL DEFAULT 0,
  `last_used_by_uid` VARCHAR(64) DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `teacher_requests` (
  `uid` VARCHAR(64) NOT NULL,
  `name` VARCHAR(120) NOT NULL,
  `email` VARCHAR(160) NOT NULL,
  `status` ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
  `reviewed_by_uid` VARCHAR(64) DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`uid`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `students` (
  `id` VARCHAR(100) NOT NULL,
  `student_code` VARCHAR(24) NOT NULL,
  `name` VARCHAR(100) NOT NULL,
  `normalized_name` VARCHAR(100) NOT NULL,
  `class_name` VARCHAR(20) NOT NULL DEFAULT 'V',
  `best_score` INT NOT NULL DEFAULT 0,
  `average_score` DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  `total_score` INT NOT NULL DEFAULT 0,
  `quiz_count` INT NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_student_code` (`student_code`),
  KEY `idx_student_norm_class` (`normalized_name`, `class_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `materials` (
  `id` VARCHAR(100) NOT NULL,
  `title` VARCHAR(200) NOT NULL,
  `description` TEXT NOT NULL,
  `content` LONGTEXT NOT NULL,
  `chapter` VARCHAR(120) NOT NULL DEFAULT '',
  `image_url` TEXT DEFAULT NULL,
  `book_page` INT DEFAULT NULL,
  `status` ENUM('published', 'draft') NOT NULL DEFAULT 'published',
  `sort_order` INT NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `books` (
  `id` VARCHAR(100) NOT NULL,
  `title` VARCHAR(200) NOT NULL,
  `description` TEXT DEFAULT NULL,
  `file_name` VARCHAR(255) NOT NULL,
  `file_url` TEXT NOT NULL,
  `total_pages` INT NOT NULL DEFAULT 1,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `uploaded_by` VARCHAR(64) NOT NULL DEFAULT 'system',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `quizzes` (
  `id` VARCHAR(100) NOT NULL,
  `title` VARCHAR(180) NOT NULL,
  `description` TEXT NOT NULL,
  `question_ids` JSON NOT NULL,
  `question_count` INT NOT NULL DEFAULT 0,
  `points_per_question` INT NOT NULL DEFAULT 18,
  `max_score` INT NOT NULL DEFAULT 0,
  `difficulty` VARCHAR(20) NOT NULL DEFAULT 'semua',
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `questions` (
  `id` VARCHAR(100) NOT NULL,
  `quiz_id` VARCHAR(100) NOT NULL,
  `question` TEXT NOT NULL,
  `option_a` TEXT NOT NULL,
  `option_b` TEXT NOT NULL,
  `option_c` TEXT NOT NULL,
  `option_d` TEXT NOT NULL,
  `correct_option` ENUM('A', 'B', 'C', 'D') NOT NULL DEFAULT 'A',
  `points` INT NOT NULL DEFAULT 18,
  `sort_order` INT NOT NULL DEFAULT 1,
  `is_published` TINYINT(1) NOT NULL DEFAULT 1,
  `difficulty` ENUM('mudah', 'sedang', 'sulit') NOT NULL DEFAULT 'sedang',
  `chapter` VARCHAR(150) DEFAULT '',
  `explanation` TEXT DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_questions_quiz` (`quiz_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `results` (
  `id` VARCHAR(100) NOT NULL,
  `student_id` VARCHAR(100) NOT NULL,
  `student_name` VARCHAR(100) NOT NULL,
  `class_name` VARCHAR(20) NOT NULL,
  `quiz_id` VARCHAR(100) NOT NULL,
  `quiz_title` VARCHAR(180) NOT NULL,
  `score` INT NOT NULL DEFAULT 0,
  `correct_count` INT NOT NULL DEFAULT 0,
  `wrong_count` INT NOT NULL DEFAULT 0,
  `total_questions` INT NOT NULL DEFAULT 0,
  `percentage` DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  `answers` JSON NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_results_student` (`student_id`),
  KEY `idx_results_quiz` (`quiz_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `reflections` (
  `id` VARCHAR(100) NOT NULL,
  `student_id` VARCHAR(100) NOT NULL,
  `student_name` VARCHAR(100) NOT NULL,
  `class_name` VARCHAR(20) NOT NULL,
  `topic` VARCHAR(150) NOT NULL,
  `content` TEXT NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_reflections_student` (`student_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `reading_progress` (
  `id` VARCHAR(100) NOT NULL,
  `student_id` VARCHAR(100) NOT NULL,
  `book_id` VARCHAR(100) NOT NULL,
  `last_page` INT NOT NULL DEFAULT 1,
  `total_pages` INT NOT NULL DEFAULT 1,
  `completed_material_ids` JSON NOT NULL,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_reading_student` (`student_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
