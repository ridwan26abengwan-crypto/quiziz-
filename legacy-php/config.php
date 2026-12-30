<?php
// =====================================================================
// EduPancasila Quiz - Konfigurasi Database MySQL & Helpers (XAMPP)
// =====================================================================

declare(strict_types=1);

define('DB_HOST', getenv('EDU_DB_HOST') ?: '127.0.0.1');
define('DB_PORT', getenv('EDU_DB_PORT') ?: '3306');
define('DB_NAME', getenv('EDU_DB_NAME') ?: 'edupancasila_db');
define('DB_USER', getenv('EDU_DB_USER') ?: 'root');
define('DB_PASS', getenv('EDU_DB_PASS') !== false ? getenv('EDU_DB_PASS') : '');
define('APP_SCHEMA_VERSION', 1);

define('DEFAULT_ADMIN_EMAIL', 'rdwanwannn@gmail.com');
define('DEFAULT_ADMIN_PASSWORD', 'Ridwan005');
define('DEFAULT_ADMIN_NAME', 'Admin Guru Pendidikan Pancasila');

function sendCorsHeaders(): void {
    header('Access-Control-Allow-Origin: *');
    header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With');
    header('Content-Type: application/json; charset=utf-8');
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
        http_response_code(204);
        exit;
    }
}

function jsonResponse(array $data, int $status = 200): void {
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function jsonError(string $message, int $status = 400, string $code = 'ERROR'): void {
    jsonResponse([
        'ok' => false,
        'code' => $code,
        'error' => $message,
    ], $status);
}

function getJsonBody(): array {
    $raw = file_get_contents('php://input');
    if (!$raw) {
        return [];
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function isoFromMysql(?string $dt): string {
    if (!$dt) {
        return gmdate('c');
    }
    $ts = strtotime($dt);
    return $ts ? gmdate('c', $ts) : gmdate('c');
}

function generateId(string $prefix = 'id'): string {
    return $prefix . '-' . bin2hex(random_bytes(8));
}

function normalizeStudentName(string $name): string {
    $clean = strtolower(trim(preg_replace('/\s+/', ' ', $name) ?? $name));
    return $clean;
}

function buildStudentId(string $name, string $className): string {
    $normName = preg_replace('/[^a-z0-9]+/', '-', normalizeStudentName($name)) ?? 'siswa';
    $normClass = preg_replace('/[^a-z0-9]+/', '-', strtolower(trim($className))) ?? 'v';
    $base = trim($normClass . '-' . $normName, '-');
    $hash = substr(md5(normalizeStudentName($name) . '|' . strtolower(trim($className))), 0, 6);
    return substr($base, 0, 72) . '-' . $hash;
}

function generateCode(string $prefix, int $length = 6): string {
    $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    $max = strlen($alphabet) - 1;
    $out = '';
    for ($i = 0; $i < $length; $i++) {
        $out .= $alphabet[random_int(0, $max)];
    }
    return $prefix . '-' . $out;
}

function getDbConnection(): PDO {
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    try {
        $dsn = sprintf('mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4', DB_HOST, DB_PORT, DB_NAME);
        $options = [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ];

        try {
            $pdo = new PDO($dsn, DB_USER, DB_PASS, $options);
        } catch (PDOException $e) {
            if ((int)($e->errorInfo[1] ?? 0) !== 1049) {
                throw $e;
            }

            $dsnNoDb = sprintf('mysql:host=%s;port=%s;charset=utf8mb4', DB_HOST, DB_PORT);
            $pdoInit = new PDO($dsnNoDb, DB_USER, DB_PASS, $options);
            $pdoInit->exec(sprintf(
                'CREATE DATABASE IF NOT EXISTS `%s` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci',
                DB_NAME
            ));
            $pdo = new PDO($dsn, DB_USER, DB_PASS, $options);
        }

        if (getSchemaVersion($pdo) < APP_SCHEMA_VERSION) {
            ensureSchemaAndSeed($pdo);
        }
        return $pdo;
    } catch (PDOException $e) {
        jsonError(
            'Tidak dapat terhubung ke MySQL XAMPP (' . DB_HOST . ':' . DB_PORT . '). ' .
            'Pastikan layanan MySQL di XAMPP Control Panel sudah dijalankan. Detail: ' . $e->getMessage(),
            500,
            'DB_CONNECTION_FAILED'
        );
    }
}

function getSchemaVersion(PDO $pdo): int {
    try {
        $version = $pdo->query('SELECT version FROM app_schema_version WHERE id = 1')->fetchColumn();
        return $version === false ? 0 : (int)$version;
    } catch (PDOException $e) {
        if ((int)($e->errorInfo[1] ?? 0) === 1146) {
            return 0;
        }
        throw $e;
    }
}

function ensureSchemaAndSeed(PDO $pdo): void {
    $queries = [
        "CREATE TABLE IF NOT EXISTS `users` (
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
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS `teacher_invites` (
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
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS `teacher_requests` (
            `uid` VARCHAR(64) NOT NULL,
            `name` VARCHAR(120) NOT NULL,
            `email` VARCHAR(160) NOT NULL,
            `status` ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
            `reviewed_by_uid` VARCHAR(64) DEFAULT NULL,
            `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (`uid`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS `students` (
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
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS `materials` (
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
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS `books` (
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
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS `quizzes` (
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
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS `questions` (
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
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS `results` (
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
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS `reflections` (
            `id` VARCHAR(100) NOT NULL,
            `student_id` VARCHAR(100) NOT NULL,
            `student_name` VARCHAR(100) NOT NULL,
            `class_name` VARCHAR(20) NOT NULL,
            `topic` VARCHAR(150) NOT NULL,
            `content` TEXT NOT NULL,
            `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (`id`),
            KEY `idx_reflections_student` (`student_id`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS `reading_progress` (
            `id` VARCHAR(100) NOT NULL,
            `student_id` VARCHAR(100) NOT NULL,
            `book_id` VARCHAR(100) NOT NULL,
            `last_page` INT NOT NULL DEFAULT 1,
            `total_pages` INT NOT NULL DEFAULT 1,
            `completed_material_ids` JSON NOT NULL,
            `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (`id`),
            UNIQUE KEY `uniq_reading_student` (`student_id`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
    ];

    foreach ($queries as $sql) {
        $pdo->exec($sql);
    }

    // Migrasi otomatis enum role agar mendukung 'admin'
    try {
        $pdo->exec("ALTER TABLE `users` MODIFY COLUMN `role` ENUM('admin', 'teacher', 'pending', 'rejected') NOT NULL DEFAULT 'pending'");
    } catch (Throwable $e) {
        // abaikan jika sudah sesuai
    }

    // Pastikan akun admin default memiliki role 'admin'
    $pdo->exec("UPDATE `users` SET `role` = 'admin' WHERE `uid` = 'teacher-admin-default' AND `role` = 'teacher'");

    // Pastikan akun admin default tersedia
    $stmt = $pdo->prepare("SELECT COUNT(*) FROM users WHERE role IN ('admin', 'teacher')");
    $stmt->execute();
    if ((int)$stmt->fetchColumn() === 0) {
        $insertAdmin = $pdo->prepare(
            "INSERT IGNORE INTO users (uid, name, email, password_hash, role) VALUES (?, ?, ?, ?, 'admin')"
        );
        $insertAdmin->execute([
            'teacher-admin-default',
            DEFAULT_ADMIN_NAME,
            DEFAULT_ADMIN_EMAIL,
            password_hash(DEFAULT_ADMIN_PASSWORD, PASSWORD_DEFAULT),
        ]);
    }

    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS `app_schema_version` (' .
        '`id` TINYINT UNSIGNED NOT NULL PRIMARY KEY, `version` INT NOT NULL' .
        ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
    );
    $versionStmt = $pdo->prepare(
        'INSERT INTO app_schema_version (id, version) VALUES (1, ?) ' .
        'ON DUPLICATE KEY UPDATE version = VALUES(version)'
    );
    $versionStmt->execute([APP_SCHEMA_VERSION]);
}

function getBearerToken(): string {
    $headers = [];
    if (function_exists('getallheaders')) {
        $headers = getallheaders();
    }
    $auth = $headers['Authorization'] ?? $headers['authorization'] ?? ($_SERVER['HTTP_AUTHORIZATION'] ?? '');
    if (preg_match('/Bearer\s+(.+)/i', $auth, $matches)) {
        return trim($matches[1]);
    }
    return '';
}

function getAuthenticatedUser(PDO $pdo): ?array {
    $token = getBearerToken();
    if ($token === '') {
        return null;
    }
    $stmt = $pdo->prepare('SELECT uid, name, email, role, invite_code, created_at, updated_at FROM users WHERE api_token = ? LIMIT 1');
    $stmt->execute([$token]);
    $row = $stmt->fetch();
    return $row ?: null;
}

function requireTeacher(PDO $pdo): array {
    $user = getAuthenticatedUser($pdo);
    if (!$user || !in_array($user['role'], ['admin', 'teacher'], true)) {
        jsonError('Akses ditolak. Silakan login sebagai Guru atau Admin terlebih dahulu.', 401, 'UNAUTHORIZED');
    }
    return $user;
}

function requireAdmin(PDO $pdo): array {
    $user = getAuthenticatedUser($pdo);
    if (!$user || $user['role'] !== 'admin') {
        jsonError('Akses khusus Admin. Akun guru tidak memiliki izin untuk pengaturan ini.', 403, 'FORBIDDEN_ADMIN_ONLY');
    }
    return $user;
}

function recalculateQuizMetrics(PDO $pdo, string $quizId): void {
    $qStmt = $pdo->prepare('SELECT id, points, is_published FROM questions WHERE quiz_id = ? ORDER BY sort_order ASC, created_at ASC');
    $qStmt->execute([$quizId]);
    $rows = $qStmt->fetchAll();

    $publishedIds = [];
    $totalPoints = 0;
    foreach ($rows as $row) {
        if ((int)$row['is_published'] === 1) {
            $publishedIds[] = $row['id'];
            $totalPoints += (int)$row['points'];
        }
    }
    $count = count($publishedIds);
    $avgPoints = $count > 0 ? (int)round($totalPoints / $count) : 18;

    $uStmt = $pdo->prepare(
        'UPDATE quizzes SET question_ids = ?, question_count = ?, points_per_question = ?, max_score = ? WHERE id = ?'
    );
    $uStmt->execute([
        json_encode($publishedIds, JSON_UNESCAPED_UNICODE),
        $count,
        $avgPoints,
        $totalPoints,
        $quizId,
    ]);
}
