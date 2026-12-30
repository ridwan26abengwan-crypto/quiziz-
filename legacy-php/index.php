<?php
// =====================================================================
// EduPancasila Quiz - REST API Endpoint (PHP + MySQL XAMPP)
// =====================================================================

declare(strict_types=1);

require_once __DIR__ . '/config.php';

sendCorsHeaders();

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$action = trim((string)($_GET['action'] ?? 'health'));
$pdo = getDbConnection();

// =====================================================================
// Row mappers -> match TypeScript interfaces in src/types/edu.ts
// =====================================================================

function mapUserClean(array $row): array {
    $out = [
        'uid' => (string)$row['uid'],
        'name' => (string)$row['name'],
        'email' => (string)$row['email'],
        'role' => (string)$row['role'],
        'createdAt' => isoFromMysql($row['created_at'] ?? null),
        'updatedAt' => isoFromMysql($row['updated_at'] ?? null),
    ];
    if (!empty($row['invite_code'])) {
        $out['inviteCode'] = (string)$row['invite_code'];
    }
    return $out;
}

function mapStudent(array $row): array {
    return [
        'id' => (string)$row['id'],
        'authUid' => (string)$row['id'],
        'authorizedUids' => [(string)$row['id']],
        'studentCode' => (string)$row['student_code'],
        'name' => (string)$row['name'],
        'normalizedName' => (string)$row['normalized_name'],
        'className' => (string)$row['class_name'],
        'bestScore' => (int)$row['best_score'],
        'averageScore' => (float)$row['average_score'],
        'totalScore' => (int)$row['total_score'],
        'quizCount' => (int)$row['quiz_count'],
        'createdAt' => isoFromMysql($row['created_at'] ?? null),
        'updatedAt' => isoFromMysql($row['updated_at'] ?? null),
    ];
}

function mapMaterial(array $row): array {
    $out = [
        'id' => (string)$row['id'],
        'title' => (string)$row['title'],
        'description' => (string)$row['description'],
        'content' => (string)$row['content'],
        'chapter' => (string)$row['chapter'],
        'status' => (string)$row['status'],
        'order' => (int)$row['sort_order'],
        'createdAt' => isoFromMysql($row['created_at'] ?? null),
        'updatedAt' => isoFromMysql($row['updated_at'] ?? null),
    ];
    if (!empty($row['image_url'])) {
        $out['imageUrl'] = (string)$row['image_url'];
    }
    if ($row['book_page'] !== null) {
        $out['bookPage'] = (int)$row['book_page'];
    }
    return $out;
}

function mapBook(array $row): array {
    return [
        'id' => (string)$row['id'],
        'title' => (string)$row['title'],
        'description' => (string)($row['description'] ?? ''),
        'fileName' => (string)$row['file_name'],
        'fileUrl' => (string)$row['file_url'],
        'totalPages' => (int)$row['total_pages'],
        'isActive' => (int)$row['is_active'] === 1,
        'uploadedBy' => (string)$row['uploaded_by'],
        'createdAt' => isoFromMysql($row['created_at'] ?? null),
        'updatedAt' => isoFromMysql($row['updated_at'] ?? null),
    ];
}

function mapQuiz(array $row): array {
    $ids = json_decode((string)$row['question_ids'], true);
    if (!is_array($ids)) {
        $ids = [];
    }
    return [
        'id' => (string)$row['id'],
        'title' => (string)$row['title'],
        'description' => (string)$row['description'],
        'questionIds' => array_values($ids),
        'questionCount' => (int)$row['question_count'],
        'pointsPerQuestion' => (int)$row['points_per_question'],
        'maxScore' => (int)$row['max_score'],
        'difficulty' => (string)($row['difficulty'] ?: 'semua'),
        'isActive' => (int)$row['is_active'] === 1,
        'createdAt' => isoFromMysql($row['created_at'] ?? null),
        'updatedAt' => isoFromMysql($row['updated_at'] ?? null),
    ];
}

function mapQuestion(array $row): array {
    return [
        'id' => (string)$row['id'],
        'quizId' => (string)$row['quiz_id'],
        'question' => (string)$row['question'],
        'optionA' => (string)$row['option_a'],
        'optionB' => (string)$row['option_b'],
        'optionC' => (string)$row['option_c'],
        'optionD' => (string)$row['option_d'],
        'correctOption' => (string)$row['correct_option'],
        'points' => (int)$row['points'],
        'order' => (int)$row['sort_order'],
        'isPublished' => (int)$row['is_published'] === 1,
        'difficulty' => (string)($row['difficulty'] ?: 'sedang'),
        'chapter' => (string)($row['chapter'] ?? ''),
        'explanation' => (string)($row['explanation'] ?? ''),
        'createdAt' => isoFromMysql($row['created_at'] ?? null),
        'updatedAt' => isoFromMysql($row['updated_at'] ?? null),
    ];
}

function mapResult(array $row): array {
    $answers = json_decode((string)$row['answers'], true);
    if (!is_array($answers)) {
        $answers = [];
    }
    return [
        'id' => (string)$row['id'],
        'studentId' => (string)$row['student_id'],
        'authUid' => (string)$row['student_id'],
        'studentName' => (string)$row['student_name'],
        'className' => (string)$row['class_name'],
        'quizId' => (string)$row['quiz_id'],
        'quizTitle' => (string)$row['quiz_title'],
        'score' => (int)$row['score'],
        'correctCount' => (int)$row['correct_count'],
        'wrongCount' => (int)$row['wrong_count'],
        'totalQuestions' => (int)$row['total_questions'],
        'percentage' => (float)$row['percentage'],
        'answers' => $answers,
        'createdAt' => isoFromMysql($row['created_at'] ?? null),
    ];
}

function mapReflection(array $row): array {
    return [
        'id' => (string)$row['id'],
        'studentId' => (string)$row['student_id'],
        'authUid' => (string)$row['student_id'],
        'studentName' => (string)$row['student_name'],
        'className' => (string)$row['class_name'],
        'topic' => (string)$row['topic'],
        'content' => (string)$row['content'],
        'createdAt' => isoFromMysql($row['created_at'] ?? null),
    ];
}

function mapProgress(array $row): array {
    $ids = json_decode((string)$row['completed_material_ids'], true);
    if (!is_array($ids)) {
        $ids = [];
    }
    return [
        'id' => (string)$row['id'],
        'studentId' => (string)$row['student_id'],
        'authUid' => (string)$row['student_id'],
        'bookId' => (string)$row['book_id'],
        'lastPage' => (int)$row['last_page'],
        'totalPages' => (int)$row['total_pages'],
        'completedMaterialIds' => array_values($ids),
        'updatedAt' => isoFromMysql($row['updated_at'] ?? null),
    ];
}

function mapInvite(array $row): array {
    $out = [
        'code' => (string)$row['code'],
        'label' => (string)$row['label'],
        'createdByUid' => (string)$row['created_by_uid'],
        'isActive' => (int)$row['is_active'] === 1,
        'maxUses' => (int)$row['max_uses'],
        'usedCount' => (int)$row['used_count'],
        'createdAt' => isoFromMysql($row['created_at'] ?? null),
        'updatedAt' => isoFromMysql($row['updated_at'] ?? null),
    ];
    if (!empty($row['last_used_by_uid'])) {
        $out['lastUsedByUid'] = (string)$row['last_used_by_uid'];
    }
    return $out;
}

function mapRequest(array $row): array {
    $out = [
        'uid' => (string)$row['uid'],
        'name' => (string)$row['name'],
        'email' => (string)$row['email'],
        'status' => (string)$row['status'],
        'createdAt' => isoFromMysql($row['created_at'] ?? null),
        'updatedAt' => isoFromMysql($row['updated_at'] ?? null),
    ];
    if (!empty($row['reviewed_by_uid'])) {
        $out['reviewedByUid'] = (string)$row['reviewed_by_uid'];
    }
    return $out;
}

function generateUniqueStudentCode(PDO $pdo): string {
    for ($i = 0; $i < 10; $i++) {
        $code = generateCode('EP', 6);
        $stmt = $pdo->prepare('SELECT 1 FROM students WHERE student_code = ?');
        $stmt->execute([$code]);
        if (!$stmt->fetch()) {
            return $code;
        }
    }
    return generateCode('EP', 8);
}

// =====================================================================
// Router
// =====================================================================

switch ($action) {
    // -----------------------------------------------------------------
    // HEALTH / STATUS
    // -----------------------------------------------------------------
    case 'health': {
        $counts = [];
        foreach (['students', 'materials', 'books', 'quizzes', 'questions', 'results', 'reflections', 'users'] as $tbl) {
            $counts[$tbl] = (int)$pdo->query("SELECT COUNT(*) FROM `$tbl`")->fetchColumn();
        }
        jsonResponse([
            'ok' => true,
            'backend' => 'php-mysql',
            'phpVersion' => PHP_VERSION,
            'host' => DB_HOST,
            'port' => DB_PORT,
            'database' => DB_NAME,
            'counts' => $counts,
            'defaultAdminEmail' => DEFAULT_ADMIN_EMAIL,
        ]);
    }

    // -----------------------------------------------------------------
    // STUDENT AUTH
    // -----------------------------------------------------------------
    case 'student_login_name': {
        $body = getJsonBody();
        $cleanName = trim(preg_replace('/\s+/', ' ', (string)($body['name'] ?? '')) ?? '');
        $cleanClass = trim((string)($body['className'] ?? 'V')) ?: 'V';
        if (mb_strlen($cleanName) < 2) {
            jsonError('Masukkan nama lengkap minimal 2 huruf.', 400);
        }
        $normName = normalizeStudentName($cleanName);
        $studentId = buildStudentId($cleanName, $cleanClass);

        $stmt = $pdo->prepare('SELECT * FROM students WHERE normalized_name = ? AND class_name = ? LIMIT 1');
        $stmt->execute([$normName, $cleanClass]);
        $existing = $stmt->fetch();

        if ($existing) {
            // Jika sudah ada dan pengguna tidak mengirim flag allowExisting, beritahu pakai kode
            if (empty($body['forceCodeHint'])) {
                jsonError(
                    'Nama "' . $existing['name'] . '" (Kelas ' . $existing['class_name'] . ') sudah terdaftar. ' .
                    'Gunakan tab "Masuk Pakai Kode" dan masukkan Kode Siswa Unik agar terhubung ke profil yang sama.',
                    409,
                    'STUDENT_EXISTS_USE_CODE'
                );
            }
        }

        $code = generateUniqueStudentCode($pdo);
        $ins = $pdo->prepare(
            'INSERT INTO students (id, student_code, name, normalized_name, class_name) VALUES (?, ?, ?, ?, ?)'
        );
        $ins->execute([$studentId, $code, mb_substr($cleanName, 0, 100), $normName, mb_substr($cleanClass, 0, 20)]);

        jsonResponse([
            'ok' => true,
            'session' => [
                'studentId' => $studentId,
                'studentCode' => $code,
                'name' => mb_substr($cleanName, 0, 100),
                'className' => mb_substr($cleanClass, 0, 20),
                'authUid' => $studentId,
                'mode' => 'mysql',
            ],
        ]);
    }

    case 'student_login_code': {
        $body = getJsonBody();
        $code = strtoupper(trim((string)($body['code'] ?? '')));
        if ($code === '') {
            jsonError('Masukkan Kode Siswa Unik Anda (contoh: EP-7M4K2P).', 400);
        }
        if (!str_starts_with($code, 'EP-')) {
            $code = 'EP-' . ltrim($code, '-');
        }
        $stmt = $pdo->prepare('SELECT * FROM students WHERE student_code = ? LIMIT 1');
        $stmt->execute([$code]);
        $student = $stmt->fetch();
        if (!$student) {
            jsonError("Kode Siswa \"$code\" tidak ditemukan. Periksa kembali huruf/angka atau tanyakan ke Guru.", 404);
        }
        jsonResponse([
            'ok' => true,
            'session' => [
                'studentId' => (string)$student['id'],
                'studentCode' => (string)$student['student_code'],
                'name' => (string)$student['name'],
                'className' => (string)$student['class_name'],
                'authUid' => (string)$student['id'],
                'mode' => 'mysql',
            ],
        ]);
    }

    case 'student_logout': {
        jsonResponse(['ok' => true]);
    }

    // -----------------------------------------------------------------
    // TEACHER AUTH
    // -----------------------------------------------------------------
    case 'teacher_login': {
        $body = getJsonBody();
        $email = strtolower(trim((string)($body['email'] ?? '')));
        $password = (string)($body['password'] ?? '');
        if ($email === '' || $password === '') {
            jsonError('Email dan password wajib diisi.', 400);
        }
        $stmt = $pdo->prepare('SELECT * FROM users WHERE email = ? LIMIT 1');
        $stmt->execute([$email]);
        $user = $stmt->fetch();
        if (!$user || !password_verify($password, (string)$user['password_hash'])) {
            jsonError('Email atau password guru tidak sesuai.', 401);
        }
        $token = bin2hex(random_bytes(32));
        $upd = $pdo->prepare('UPDATE users SET api_token = ? WHERE uid = ?');
        $upd->execute([$token, $user['uid']]);
        $user['api_token'] = $token;

        jsonResponse([
            'ok' => true,
            'token' => $token,
            'user' => mapUserClean($user),
            'status' => in_array($user['role'], ['admin', 'teacher'], true) ? 'approved' : 'pending',
        ]);
    }

    case 'teacher_register': {
        $body = getJsonBody();
        $name = trim((string)($body['name'] ?? ''));
        $email = strtolower(trim((string)($body['email'] ?? '')));
        $password = (string)($body['password'] ?? '');
        $inviteCode = strtoupper(trim((string)($body['inviteCode'] ?? '')));

        if (mb_strlen($name) < 2) {
            jsonError('Masukkan nama lengkap guru minimal 2 huruf.', 400);
        }
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            jsonError('Format alamat email tidak valid.', 400);
        }
        if (strlen($password) < 6) {
            jsonError('Kata sandi minimal terdiri dari 6 karakter.', 400);
        }

        $chk = $pdo->prepare('SELECT uid FROM users WHERE email = ? LIMIT 1');
        $chk->execute([$email]);
        if ($chk->fetch()) {
            jsonError('Email ini sudah terdaftar. Silakan login lewat form Login.', 409, 'EMAIL_EXISTS');
        }

        $uid = generateId('teacher');
        $token = bin2hex(random_bytes(32));
        $role = 'pending';
        $appliedInvite = null;
        $inviteError = null;

        if ($inviteCode !== '') {
            $invStmt = $pdo->prepare('SELECT * FROM teacher_invites WHERE code = ? LIMIT 1');
            $invStmt->execute([$inviteCode]);
            $inv = $invStmt->fetch();
            if (!$inv) {
                $inviteError = "Kode Undangan Guru \"$inviteCode\" tidak ditemukan.";
            } elseif ((int)$inv['is_active'] !== 1) {
                $inviteError = "Kode Undangan Guru \"$inviteCode\" sudah dinonaktifkan.";
            } elseif ((int)$inv['used_count'] >= (int)$inv['max_uses']) {
                $inviteError = "Kode Undangan Guru \"$inviteCode\" sudah mencapai batas pemakaian.";
            } else {
                $role = 'teacher';
                $appliedInvite = $inviteCode;
                $updInv = $pdo->prepare('UPDATE teacher_invites SET used_count = used_count + 1, last_used_by_uid = ? WHERE code = ?');
                $updInv->execute([$uid, $inviteCode]);
            }
        }

        $ins = $pdo->prepare(
            'INSERT INTO users (uid, name, email, password_hash, role, invite_code, api_token) VALUES (?, ?, ?, ?, ?, ?, ?)'
        );
        $ins->execute([
            $uid,
            mb_substr($name, 0, 120),
            mb_substr($email, 0, 160),
            password_hash($password, PASSWORD_DEFAULT),
            $role,
            $appliedInvite,
            $token,
        ]);

        if ($role !== 'teacher') {
            $reqIns = $pdo->prepare(
                'INSERT INTO teacher_requests (uid, name, email, status) VALUES (?, ?, ?, "pending") ' .
                'ON DUPLICATE KEY UPDATE name = VALUES(name), email = VALUES(email), status = "pending"'
            );
            $reqIns->execute([$uid, mb_substr($name, 0, 120), mb_substr($email, 0, 160)]);
        }

        $stmt = $pdo->prepare('SELECT * FROM users WHERE uid = ? LIMIT 1');
        $stmt->execute([$uid]);
        $userRow = $stmt->fetch();

        jsonResponse([
            'ok' => true,
            'token' => $token,
            'user' => mapUserClean($userRow),
            'status' => $role === 'teacher' ? 'approved' : 'pending',
            'inviteApplied' => $appliedInvite !== null,
            'inviteError' => $inviteError,
        ]);
    }

    case 'teacher_logout': {
        $user = getAuthenticatedUser($pdo);
        if ($user) {
            $upd = $pdo->prepare('UPDATE users SET api_token = NULL WHERE uid = ?');
            $upd->execute([$user['uid']]);
        }
        jsonResponse(['ok' => true]);
    }

    case 'teacher_me': {
        $user = getAuthenticatedUser($pdo);
        if (!$user) {
            jsonResponse(['ok' => true, 'user' => null]);
        }
        jsonResponse(['ok' => true, 'user' => mapUserClean($user)]);
    }

    case 'teacher_activate_invite': {
        $user = getAuthenticatedUser($pdo);
        if (!$user) {
            jsonError('Silakan login terlebih dahulu.', 401);
        }
        $body = getJsonBody();
        $code = strtoupper(trim((string)($body['code'] ?? '')));
        if ($code === '') {
            jsonError('Masukkan Kode Undangan Guru terlebih dahulu.', 400);
        }
        $invStmt = $pdo->prepare('SELECT * FROM teacher_invites WHERE code = ? LIMIT 1');
        $invStmt->execute([$code]);
        $inv = $invStmt->fetch();
        if (!$inv) {
            jsonError("Kode Undangan Guru \"$code\" tidak ditemukan.", 404);
        }
        if ((int)$inv['is_active'] !== 1) {
            jsonError("Kode Undangan Guru \"$code\" sudah dinonaktifkan.", 400);
        }
        if ((int)$inv['used_count'] >= (int)$inv['max_uses']) {
            jsonError("Kode Undangan Guru \"$code\" sudah mencapai batas pemakaian.", 400);
        }

        $pdo->beginTransaction();
        $updInv = $pdo->prepare('UPDATE teacher_invites SET used_count = used_count + 1, last_used_by_uid = ? WHERE code = ?');
        $updInv->execute([$user['uid'], $code]);

        $newName = trim((string)($body['name'] ?? '')) ?: (string)$user['name'];
        $updUser = $pdo->prepare('UPDATE users SET role = "teacher", name = ?, invite_code = ? WHERE uid = ?');
        $updUser->execute([mb_substr($newName, 0, 120), $code, $user['uid']]);

        $updReq = $pdo->prepare('UPDATE teacher_requests SET status = "approved" WHERE uid = ?');
        $updReq->execute([$user['uid']]);
        $pdo->commit();

        $fresh = $pdo->prepare('SELECT * FROM users WHERE uid = ? LIMIT 1');
        $fresh->execute([$user['uid']]);
        jsonResponse(['ok' => true, 'user' => mapUserClean($fresh->fetch())]);
    }

    case 'teacher_request_access': {
        $user = getAuthenticatedUser($pdo);
        if (!$user) {
            jsonError('Silakan login terlebih dahulu.', 401);
        }
        $body = getJsonBody();
        $name = trim((string)($body['name'] ?? '')) ?: (string)$user['name'];
        $reqIns = $pdo->prepare(
            'INSERT INTO teacher_requests (uid, name, email, status) VALUES (?, ?, ?, "pending") ' .
            'ON DUPLICATE KEY UPDATE name = VALUES(name), status = "pending", updated_at = CURRENT_TIMESTAMP'
        );
        $reqIns->execute([$user['uid'], mb_substr($name, 0, 120), $user['email']]);
        jsonResponse(['ok' => true]);
    }

    case 'my_teacher_request': {
        $user = getAuthenticatedUser($pdo);
        if (!$user) {
            jsonResponse(['ok' => true, 'request' => null]);
        }
        $stmt = $pdo->prepare('SELECT * FROM teacher_requests WHERE uid = ? LIMIT 1');
        $stmt->execute([$user['uid']]);
        $row = $stmt->fetch();
        jsonResponse(['ok' => true, 'request' => $row ? mapRequest($row) : null]);
    }

    case 'admin_update_credentials': {
        $admin = requireAdmin($pdo);
        $body = getJsonBody();
        $currentPassword = (string)($body['currentPassword'] ?? '');
        $newName = trim((string)($body['newName'] ?? ''));
        $newEmail = strtolower(trim((string)($body['newEmail'] ?? '')));
        $newPassword = (string)($body['newPassword'] ?? '');

        if ($currentPassword === '') {
            jsonError('Masukkan password admin saat ini untuk konfirmasi perubahan.', 400);
        }

        $stmt = $pdo->prepare('SELECT * FROM users WHERE uid = ? LIMIT 1');
        $stmt->execute([$admin['uid']]);
        $fullAdmin = $stmt->fetch();
        if (!$fullAdmin || !password_verify($currentPassword, (string)$fullAdmin['password_hash'])) {
            jsonError('Password admin saat ini tidak sesuai.', 401);
        }

        $targetName = $newName !== '' ? mb_substr($newName, 0, 120) : (string)$fullAdmin['name'];
        $targetEmail = $newEmail !== '' ? $newEmail : (string)$fullAdmin['email'];

        if (!filter_var($targetEmail, FILTER_VALIDATE_EMAIL)) {
            jsonError('Format email admin baru tidak valid.', 400);
        }

        if ($targetEmail !== (string)$fullAdmin['email']) {
            $chk = $pdo->prepare('SELECT uid FROM users WHERE email = ? AND uid != ? LIMIT 1');
            $chk->execute([$targetEmail, $admin['uid']]);
            if ($chk->fetch()) {
                jsonError('Email tersebut sudah digunakan oleh akun lain.', 409);
            }
        }

        if ($newPassword !== '') {
            if (strlen($newPassword) < 6) {
                jsonError('Password baru minimal harus terdiri dari 6 karakter.', 400);
            }
            $pdo->prepare('UPDATE users SET name = ?, email = ?, password_hash = ? WHERE uid = ?')
                ->execute([$targetName, mb_substr($targetEmail, 0, 160), password_hash($newPassword, PASSWORD_DEFAULT), $admin['uid']]);
        } else {
            $pdo->prepare('UPDATE users SET name = ?, email = ? WHERE uid = ?')
                ->execute([$targetName, mb_substr($targetEmail, 0, 160), $admin['uid']]);
        }

        $fresh = $pdo->prepare('SELECT uid, name, email, role, invite_code, created_at, updated_at FROM users WHERE uid = ? LIMIT 1');
        $fresh->execute([$admin['uid']]);
        jsonResponse(['ok' => true, 'user' => mapUserClean($fresh->fetch())]);
    }

    case 'teacher_update_self': {
        $teacher = requireTeacher($pdo);
        $body = getJsonBody();
        $currentPassword = (string)($body['currentPassword'] ?? '');
        $newName = trim((string)($body['newName'] ?? ''));
        $newPassword = (string)($body['newPassword'] ?? '');

        $stmt = $pdo->prepare('SELECT * FROM users WHERE uid = ? LIMIT 1');
        $stmt->execute([$teacher['uid']]);
        $fullUser = $stmt->fetch();
        if (!$fullUser) {
            jsonError('Akun tidak ditemukan.', 404);
        }

        $targetName = $newName !== '' ? mb_substr($newName, 0, 120) : (string)$fullUser['name'];
        if ($newPassword !== '') {
            if ($currentPassword === '' || !password_verify($currentPassword, (string)$fullUser['password_hash'])) {
                jsonError('Password saat ini tidak sesuai.', 401);
            }
            if (strlen($newPassword) < 6) {
                jsonError('Password baru minimal 6 karakter.', 400);
            }
            $pdo->prepare('UPDATE users SET name = ?, password_hash = ? WHERE uid = ?')
                ->execute([$targetName, password_hash($newPassword, PASSWORD_DEFAULT), $teacher['uid']]);
        } else {
            $pdo->prepare('UPDATE users SET name = ? WHERE uid = ?')
                ->execute([$targetName, $teacher['uid']]);
        }

        $fresh = $pdo->prepare('SELECT uid, name, email, role, invite_code, created_at, updated_at FROM users WHERE uid = ? LIMIT 1');
        $fresh->execute([$teacher['uid']]);
        jsonResponse(['ok' => true, 'user' => mapUserClean($fresh->fetch())]);
    }

    // -----------------------------------------------------------------
    // TEACHER INVITES & REQUESTS MANAGEMENT (ADMIN ONLY)
    // -----------------------------------------------------------------
    case 'teacher_invites': {
        requireAdmin($pdo);
        $rows = $pdo->query('SELECT * FROM teacher_invites ORDER BY created_at DESC')->fetchAll();
        jsonResponse(['ok' => true, 'items' => array_map('mapInvite', $rows)]);
    }

    case 'teacher_invite_create': {
        $teacher = requireAdmin($pdo);
        $body = getJsonBody();
        $label = trim((string)($body['label'] ?? 'Guru Kelas V')) ?: 'Guru Kelas V';
        $maxUses = max(1, min(100, (int)($body['maxUses'] ?? 5)));
        $code = generateCode('GURU', 6);
        $ins = $pdo->prepare(
            'INSERT INTO teacher_invites (code, label, created_by_uid, is_active, max_uses, used_count) VALUES (?, ?, ?, 1, ?, 0)'
        );
        $ins->execute([$code, mb_substr($label, 0, 100), $teacher['uid'], $maxUses]);
        $stmt = $pdo->prepare('SELECT * FROM teacher_invites WHERE code = ?');
        $stmt->execute([$code]);
        jsonResponse(['ok' => true, 'item' => mapInvite($stmt->fetch())]);
    }

    case 'teacher_invite_toggle': {
        requireAdmin($pdo);
        $body = getJsonBody();
        $code = strtoupper(trim((string)($body['code'] ?? '')));
        $isActive = !empty($body['isActive']) ? 1 : 0;
        $upd = $pdo->prepare('UPDATE teacher_invites SET is_active = ? WHERE code = ?');
        $upd->execute([$isActive, $code]);
        jsonResponse(['ok' => true]);
    }

    case 'teacher_invite_delete': {
        requireAdmin($pdo);
        $body = getJsonBody();
        $code = strtoupper(trim((string)($body['code'] ?? '')));
        $del = $pdo->prepare('DELETE FROM teacher_invites WHERE code = ?');
        $del->execute([$code]);
        jsonResponse(['ok' => true]);
    }

    case 'teacher_requests': {
        requireAdmin($pdo);
        $rows = $pdo->query('SELECT * FROM teacher_requests ORDER BY updated_at DESC')->fetchAll();
        jsonResponse(['ok' => true, 'items' => array_map('mapRequest', $rows)]);
    }

    case 'teacher_request_approve': {
        $teacher = requireAdmin($pdo);
        $body = getJsonBody();
        $uid = trim((string)($body['uid'] ?? ''));
        $pdo->beginTransaction();
        $pdo->prepare('UPDATE teacher_requests SET status = "approved", reviewed_by_uid = ? WHERE uid = ?')
            ->execute([$teacher['uid'], $uid]);
        $pdo->prepare('UPDATE users SET role = "teacher" WHERE uid = ?')
            ->execute([$uid]);
        $pdo->commit();
        jsonResponse(['ok' => true]);
    }

    case 'teacher_request_reject': {
        $teacher = requireAdmin($pdo);
        $body = getJsonBody();
        $uid = trim((string)($body['uid'] ?? ''));
        $pdo->prepare('UPDATE teacher_requests SET status = "rejected", reviewed_by_uid = ? WHERE uid = ?')
            ->execute([$teacher['uid'], $uid]);
        jsonResponse(['ok' => true]);
    }

    case 'teacher_accounts': {
        requireAdmin($pdo);
        $rows = $pdo->query("SELECT uid, name, email, role, invite_code, created_at, updated_at FROM users WHERE role IN ('admin', 'teacher') ORDER BY FIELD(role, 'admin', 'teacher'), created_at ASC")->fetchAll();
        jsonResponse(['ok' => true, 'items' => array_map('mapUserClean', $rows)]);
    }

    // -----------------------------------------------------------------
    // CURRICULUM SEEDING
    // -----------------------------------------------------------------
    case 'seed_curriculum': {
        $teacher = requireTeacher($pdo);
        $body = getJsonBody();
        $force = !empty($body['force']);

        $materials = is_array($body['materials'] ?? null) ? $body['materials'] : [];
        $book = is_array($body['book'] ?? null) ? $body['book'] : null;
        $quiz = is_array($body['quiz'] ?? null) ? $body['quiz'] : null;
        $questions = is_array($body['questions'] ?? null) ? $body['questions'] : [];

        $pdo->beginTransaction();
        try {
            $matCount = (int)$pdo->query('SELECT COUNT(*) FROM materials')->fetchColumn();
            if (($force || $matCount === 0) && count($materials) > 0) {
                $mStmt = $pdo->prepare(
                    'INSERT INTO materials (id, title, description, content, chapter, image_url, book_page, status, sort_order) ' .
                    'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ' .
                    'ON DUPLICATE KEY UPDATE title = VALUES(title), description = VALUES(description), content = VALUES(content), ' .
                    'chapter = VALUES(chapter), book_page = VALUES(book_page), status = VALUES(status), sort_order = VALUES(sort_order)'
                );
                foreach ($materials as $m) {
                    $mStmt->execute([
                        (string)$m['id'],
                        (string)$m['title'],
                        (string)($m['description'] ?? ''),
                        (string)($m['content'] ?? ''),
                        (string)($m['chapter'] ?? ''),
                        $m['imageUrl'] ?? null,
                        isset($m['bookPage']) ? (int)$m['bookPage'] : null,
                        (string)($m['status'] ?? 'published'),
                        (int)($m['order'] ?? 1),
                    ]);
                }
            }

            $bookCount = (int)$pdo->query('SELECT COUNT(*) FROM books')->fetchColumn();
            if (($force || $bookCount === 0) && $book) {
                $bStmt = $pdo->prepare(
                    'INSERT INTO books (id, title, description, file_name, file_url, total_pages, is_active, uploaded_by) ' .
                    'VALUES (?, ?, ?, ?, ?, ?, ?, ?) ' .
                    'ON DUPLICATE KEY UPDATE title = VALUES(title), description = VALUES(description), ' .
                    'file_name = VALUES(file_name), file_url = VALUES(file_url), total_pages = VALUES(total_pages), is_active = VALUES(is_active)'
                );
                $bStmt->execute([
                    (string)$book['id'],
                    (string)$book['title'],
                    (string)($book['description'] ?? ''),
                    (string)$book['fileName'],
                    (string)$book['fileUrl'],
                    (int)($book['totalPages'] ?? 192),
                    !empty($book['isActive']) ? 1 : 0,
                    $teacher['uid'],
                ]);
            }

            $quizCount = (int)$pdo->query('SELECT COUNT(*) FROM quizzes')->fetchColumn();
            if (($force || $quizCount === 0) && $quiz) {
                $qStmt = $pdo->prepare(
                    'INSERT INTO quizzes (id, title, description, question_ids, question_count, points_per_question, max_score, difficulty, is_active) ' .
                    'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ' .
                    'ON DUPLICATE KEY UPDATE title = VALUES(title), description = VALUES(description), ' .
                    'is_active = VALUES(is_active)'
                );
                $qStmt->execute([
                    (string)$quiz['id'],
                    (string)$quiz['title'],
                    (string)($quiz['description'] ?? ''),
                    json_encode($quiz['questionIds'] ?? [], JSON_UNESCAPED_UNICODE),
                    (int)($quiz['questionCount'] ?? 0),
                    (int)($quiz['pointsPerQuestion'] ?? 18),
                    (int)($quiz['maxScore'] ?? 0),
                    (string)($quiz['difficulty'] ?? 'semua'),
                    !empty($quiz['isActive']) ? 1 : 0,
                ]);
            }

            $questionCount = (int)$pdo->query('SELECT COUNT(*) FROM questions')->fetchColumn();
            if (($force || $questionCount === 0) && count($questions) > 0) {
                $qsStmt = $pdo->prepare(
                    'INSERT INTO questions (id, quiz_id, question, option_a, option_b, option_c, option_d, correct_option, points, sort_order, is_published, difficulty, chapter, explanation) ' .
                    'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ' .
                    'ON DUPLICATE KEY UPDATE question = VALUES(question), option_a = VALUES(option_a), option_b = VALUES(option_b), ' .
                    'option_c = VALUES(option_c), option_d = VALUES(option_d), correct_option = VALUES(correct_option), ' .
                    'points = VALUES(points), sort_order = VALUES(sort_order), is_published = VALUES(is_published), ' .
                    'difficulty = VALUES(difficulty), chapter = VALUES(chapter), explanation = VALUES(explanation)'
                );
                foreach ($questions as $q) {
                    $qsStmt->execute([
                        (string)$q['id'],
                        (string)$q['quizId'],
                        (string)$q['question'],
                        (string)$q['optionA'],
                        (string)$q['optionB'],
                        (string)$q['optionC'],
                        (string)$q['optionD'],
                        (string)$q['correctOption'],
                        (int)($q['points'] ?? 18),
                        (int)($q['order'] ?? 1),
                        !empty($q['isPublished']) ? 1 : 0,
                        (string)($q['difficulty'] ?? 'sedang'),
                        (string)($q['chapter'] ?? ''),
                        (string)($q['explanation'] ?? ''),
                    ]);
                }
                if ($quiz) {
                    recalculateQuizMetrics($pdo, (string)$quiz['id']);
                }
            }
            $pdo->commit();
        } catch (Throwable $e) {
            $pdo->rollBack();
            jsonError('Gagal menyinkronkan data kurikulum awal: ' . $e->getMessage(), 500);
        }

        jsonResponse(['ok' => true]);
    }

    // -----------------------------------------------------------------
    // READ ENDPOINTS (PUBLIC / STUDENT / TEACHER)
    // -----------------------------------------------------------------
    case 'materials': {
        $all = ($_GET['all'] ?? '0') === '1';
        if ($all) {
            $rows = $pdo->query('SELECT * FROM materials ORDER BY sort_order ASC, created_at ASC')->fetchAll();
        } else {
            $rows = $pdo->query('SELECT * FROM materials WHERE status = "published" ORDER BY sort_order ASC, created_at ASC')->fetchAll();
        }
        jsonResponse(['ok' => true, 'items' => array_map('mapMaterial', $rows)]);
    }

    case 'books': {
        $all = ($_GET['all'] ?? '0') === '1';
        if ($all) {
            $rows = $pdo->query('SELECT * FROM books ORDER BY created_at DESC')->fetchAll();
        } else {
            $rows = $pdo->query('SELECT * FROM books WHERE is_active = 1 ORDER BY created_at DESC')->fetchAll();
        }
        jsonResponse(['ok' => true, 'items' => array_map('mapBook', $rows)]);
    }

    case 'quizzes': {
        $all = ($_GET['all'] ?? '0') === '1';
        if ($all) {
            $rows = $pdo->query('SELECT * FROM quizzes ORDER BY created_at DESC')->fetchAll();
        } else {
            $rows = $pdo->query('SELECT * FROM quizzes WHERE is_active = 1 ORDER BY created_at DESC')->fetchAll();
        }
        jsonResponse(['ok' => true, 'items' => array_map('mapQuiz', $rows)]);
    }

    case 'questions': {
        $all = ($_GET['all'] ?? '0') === '1';
        if ($all) {
            $rows = $pdo->query('SELECT * FROM questions ORDER BY sort_order ASC, created_at ASC')->fetchAll();
        } else {
            $rows = $pdo->query('SELECT * FROM questions WHERE is_published = 1 ORDER BY sort_order ASC, created_at ASC')->fetchAll();
        }
        jsonResponse(['ok' => true, 'items' => array_map('mapQuestion', $rows)]);
    }

    case 'students': {
        $rows = $pdo->query('SELECT * FROM students ORDER BY best_score DESC, average_score DESC, name ASC')->fetchAll();
        jsonResponse(['ok' => true, 'items' => array_map('mapStudent', $rows)]);
    }

    case 'student_profile': {
        $studentId = trim((string)($_GET['studentId'] ?? ''));
        if ($studentId === '') {
            jsonResponse(['ok' => true, 'item' => null]);
        }
        $stmt = $pdo->prepare('SELECT * FROM students WHERE id = ? LIMIT 1');
        $stmt->execute([$studentId]);
        $row = $stmt->fetch();
        jsonResponse(['ok' => true, 'item' => $row ? mapStudent($row) : null]);
    }

    case 'results': {
        $all = ($_GET['all'] ?? '0') === '1';
        $studentId = trim((string)($_GET['studentId'] ?? ''));
        if ($all) {
            $rows = $pdo->query('SELECT * FROM results ORDER BY created_at DESC')->fetchAll();
        } elseif ($studentId !== '') {
            $stmt = $pdo->prepare('SELECT * FROM results WHERE student_id = ? ORDER BY created_at DESC');
            $stmt->execute([$studentId]);
            $rows = $stmt->fetchAll();
        } else {
            $rows = [];
        }
        jsonResponse(['ok' => true, 'items' => array_map('mapResult', $rows)]);
    }

    case 'reflections': {
        $all = ($_GET['all'] ?? '0') === '1';
        $studentId = trim((string)($_GET['studentId'] ?? ''));
        if ($all) {
            $rows = $pdo->query('SELECT * FROM reflections ORDER BY created_at DESC')->fetchAll();
        } elseif ($studentId !== '') {
            $stmt = $pdo->prepare('SELECT * FROM reflections WHERE student_id = ? ORDER BY created_at DESC');
            $stmt->execute([$studentId]);
            $rows = $stmt->fetchAll();
        } else {
            $rows = [];
        }
        jsonResponse(['ok' => true, 'items' => array_map('mapReflection', $rows)]);
    }

    case 'reading_progress': {
        $studentId = trim((string)($_GET['studentId'] ?? ''));
        if ($studentId === '') {
            jsonResponse(['ok' => true, 'item' => null]);
        }
        $stmt = $pdo->prepare('SELECT * FROM reading_progress WHERE student_id = ? LIMIT 1');
        $stmt->execute([$studentId]);
        $row = $stmt->fetch();
        jsonResponse(['ok' => true, 'item' => $row ? mapProgress($row) : null]);
    }

    // -----------------------------------------------------------------
    // STUDENT WRITE ENDPOINTS
    // -----------------------------------------------------------------
    case 'save_quiz_attempt': {
        $body = getJsonBody();
        $studentId = trim((string)($body['studentId'] ?? ''));
        if ($studentId === '') {
            jsonError('studentId wajib diisi.', 400);
        }
        $stStmt = $pdo->prepare('SELECT * FROM students WHERE id = ? LIMIT 1');
        $stStmt->execute([$studentId]);
        $student = $stStmt->fetch();
        if (!$student) {
            jsonError('Profil siswa tidak ditemukan.', 404);
        }

        $resId = trim((string)($body['id'] ?? '')) ?: generateId('res');
        $score = (int)($body['score'] ?? 0);
        $correctCount = (int)($body['correctCount'] ?? 0);
        $wrongCount = (int)($body['wrongCount'] ?? 0);
        $totalQuestions = (int)($body['totalQuestions'] ?? 0);
        $percentage = (float)($body['percentage'] ?? 0);
        $answers = is_array($body['answers'] ?? null) ? $body['answers'] : [];

        $pdo->beginTransaction();
        $ins = $pdo->prepare(
            'INSERT INTO results (id, student_id, student_name, class_name, quiz_id, quiz_title, score, correct_count, wrong_count, total_questions, percentage, answers) ' .
            'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $ins->execute([
            $resId,
            $studentId,
            (string)$student['name'],
            (string)$student['class_name'],
            (string)($body['quizId'] ?? ''),
            mb_substr((string)($body['quizTitle'] ?? 'Kuis Pendidikan Pancasila'), 0, 180),
            $score,
            $correctCount,
            $wrongCount,
            $totalQuestions,
            $percentage,
            json_encode($answers, JSON_UNESCAPED_UNICODE),
        ]);

        // Hitung ulang statistik siswa
        $agg = $pdo->prepare(
            'SELECT COUNT(*) AS cnt, COALESCE(MAX(score), 0) AS best, COALESCE(SUM(score), 0) AS total, COALESCE(AVG(score), 0) AS avg_score ' .
            'FROM results WHERE student_id = ?'
        );
        $agg->execute([$studentId]);
        $stats = $agg->fetch();

        $pdo->prepare(
            'UPDATE students SET best_score = ?, total_score = ?, average_score = ?, quiz_count = ? WHERE id = ?'
        )->execute([
            (int)$stats['best'],
            (int)$stats['total'],
            round((float)$stats['avg_score'], 2),
            (int)$stats['cnt'],
            $studentId,
        ]);
        $pdo->commit();

        $saved = $pdo->prepare('SELECT * FROM results WHERE id = ? LIMIT 1');
        $saved->execute([$resId]);
        jsonResponse(['ok' => true, 'item' => mapResult($saved->fetch())]);
    }

    case 'save_reflection': {
        $body = getJsonBody();
        $studentId = trim((string)($body['studentId'] ?? ''));
        $topic = mb_substr(trim((string)($body['topic'] ?? 'Refleksi Belajar')), 0, 150);
        $content = mb_substr(trim((string)($body['content'] ?? '')), 0, 2000);
        if ($studentId === '' || $content === '') {
            jsonError('Isi refleksi wajib diisi.', 400);
        }
        $stStmt = $pdo->prepare('SELECT name, class_name FROM students WHERE id = ? LIMIT 1');
        $stStmt->execute([$studentId]);
        $student = $stStmt->fetch();
        if (!$student) {
            jsonError('Profil siswa tidak ditemukan.', 404);
        }

        $refId = generateId('ref');
        $pdo->prepare(
            'INSERT INTO reflections (id, student_id, student_name, class_name, topic, content) VALUES (?, ?, ?, ?, ?, ?)'
        )->execute([$refId, $studentId, (string)$student['name'], (string)$student['class_name'], $topic, $content]);

        $saved = $pdo->prepare('SELECT * FROM reflections WHERE id = ? LIMIT 1');
        $saved->execute([$refId]);
        jsonResponse(['ok' => true, 'item' => mapReflection($saved->fetch())]);
    }

    case 'save_reading_progress': {
        $body = getJsonBody();
        $studentId = trim((string)($body['studentId'] ?? ''));
        if ($studentId === '') {
            jsonError('studentId wajib diisi.', 400);
        }
        $bookId = trim((string)($body['bookId'] ?? 'buku-pendidikan-pancasila-kelas-5'));
        $lastPage = max(1, (int)($body['lastPage'] ?? 1));
        $totalPages = max(1, (int)($body['totalPages'] ?? 192));
        $completedIds = is_array($body['completedMaterialIds'] ?? null)
            ? array_values(array_unique(array_slice($body['completedMaterialIds'], 0, 100)))
            : [];

        $pdo->prepare(
            'INSERT INTO reading_progress (id, student_id, book_id, last_page, total_pages, completed_material_ids) ' .
            'VALUES (?, ?, ?, ?, ?, ?) ' .
            'ON DUPLICATE KEY UPDATE book_id = VALUES(book_id), last_page = VALUES(last_page), ' .
            'total_pages = VALUES(total_pages), completed_material_ids = VALUES(completed_material_ids)'
        )->execute([
            $studentId,
            $studentId,
            $bookId,
            $lastPage,
            $totalPages,
            json_encode($completedIds, JSON_UNESCAPED_UNICODE),
        ]);

        $saved = $pdo->prepare('SELECT * FROM reading_progress WHERE student_id = ? LIMIT 1');
        $saved->execute([$studentId]);
        jsonResponse(['ok' => true, 'item' => mapProgress($saved->fetch())]);
    }

    // -----------------------------------------------------------------
    // TEACHER CRUD ENDPOINTS
    // -----------------------------------------------------------------
    case 'student_upsert': {
        requireTeacher($pdo);
        $body = getJsonBody();
        $name = trim(preg_replace('/\s+/', ' ', (string)($body['name'] ?? '')) ?? '');
        $className = trim((string)($body['className'] ?? 'V')) ?: 'V';
        if (mb_strlen($name) < 2) {
            jsonError('Nama siswa minimal 2 huruf.', 400);
        }
        $id = trim((string)($body['id'] ?? '')) ?: buildStudentId($name, $className);
        $normName = normalizeStudentName($name);

        $chk = $pdo->prepare('SELECT student_code FROM students WHERE id = ? LIMIT 1');
        $chk->execute([$id]);
        $existing = $chk->fetch();

        if ($existing) {
            $pdo->prepare('UPDATE students SET name = ?, normalized_name = ?, class_name = ? WHERE id = ?')
                ->execute([mb_substr($name, 0, 100), $normName, mb_substr($className, 0, 20), $id]);
        } else {
            $code = generateUniqueStudentCode($pdo);
            $pdo->prepare(
                'INSERT INTO students (id, student_code, name, normalized_name, class_name) VALUES (?, ?, ?, ?, ?)'
            )->execute([$id, $code, mb_substr($name, 0, 100), $normName, mb_substr($className, 0, 20)]);
        }

        $saved = $pdo->prepare('SELECT * FROM students WHERE id = ? LIMIT 1');
        $saved->execute([$id]);
        jsonResponse(['ok' => true, 'item' => mapStudent($saved->fetch())]);
    }

    case 'student_delete': {
        requireTeacher($pdo);
        $body = getJsonBody();
        $id = trim((string)($body['studentId'] ?? ''));
        $pdo->beginTransaction();
        $rStmt = $pdo->prepare('DELETE FROM results WHERE student_id = ?');
        $rStmt->execute([$id]);
        $deletedResults = $rStmt->rowCount();
        $rfStmt = $pdo->prepare('DELETE FROM reflections WHERE student_id = ?');
        $rfStmt->execute([$id]);
        $deletedReflections = $rfStmt->rowCount();
        $pdo->prepare('DELETE FROM reading_progress WHERE student_id = ?')->execute([$id]);
        $pdo->prepare('DELETE FROM students WHERE id = ?')->execute([$id]);
        $pdo->commit();
        jsonResponse([
            'ok' => true,
            'deletedResults' => $deletedResults,
            'deletedReflections' => $deletedReflections,
        ]);
    }

    case 'material_upsert': {
        requireTeacher($pdo);
        $body = getJsonBody();
        $id = trim((string)($body['id'] ?? '')) ?: generateId('materi');
        $pdo->prepare(
            'INSERT INTO materials (id, title, description, content, chapter, image_url, book_page, status, sort_order) ' .
            'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ' .
            'ON DUPLICATE KEY UPDATE title = VALUES(title), description = VALUES(description), content = VALUES(content), ' .
            'chapter = VALUES(chapter), image_url = VALUES(image_url), book_page = VALUES(book_page), ' .
            'status = VALUES(status), sort_order = VALUES(sort_order)'
        )->execute([
            $id,
            mb_substr((string)($body['title'] ?? ''), 0, 200),
            (string)($body['description'] ?? ''),
            (string)($body['content'] ?? ''),
            mb_substr((string)($body['chapter'] ?? ''), 0, 120),
            !empty($body['imageUrl']) ? (string)$body['imageUrl'] : null,
            isset($body['bookPage']) && $body['bookPage'] !== '' ? (int)$body['bookPage'] : null,
            (string)($body['status'] ?? 'published'),
            (int)($body['order'] ?? 1),
        ]);
        $saved = $pdo->prepare('SELECT * FROM materials WHERE id = ? LIMIT 1');
        $saved->execute([$id]);
        jsonResponse(['ok' => true, 'item' => mapMaterial($saved->fetch())]);
    }

    case 'material_delete': {
        requireTeacher($pdo);
        $body = getJsonBody();
        $pdo->prepare('DELETE FROM materials WHERE id = ?')->execute([(string)($body['materialId'] ?? '')]);
        jsonResponse(['ok' => true]);
    }

    case 'book_upsert': {
        $teacher = requireTeacher($pdo);
        $body = getJsonBody();
        $bookId = trim((string)($body['id'] ?? '')) ?: generateId('buku');
        $pdo->prepare(
            'INSERT INTO books (id, title, description, file_name, file_url, total_pages, is_active, uploaded_by) ' .
            'VALUES (?, ?, ?, ?, ?, ?, ?, ?) ' .
            'ON DUPLICATE KEY UPDATE title = VALUES(title), description = VALUES(description), ' .
            'total_pages = VALUES(total_pages), is_active = VALUES(is_active)'
        )->execute([
            $bookId,
            mb_substr(trim((string)($body['title'] ?? 'Buku PDF')), 0, 200),
            trim((string)($body['description'] ?? '')),
            trim((string)($body['fileName'] ?? 'buku.pdf')),
            trim((string)($body['fileUrl'] ?? '')),
            max(1, (int)($body['totalPages'] ?? 1)),
            !empty($body['isActive']) ? 1 : 0,
            $teacher['uid'],
        ]);
        $saved = $pdo->prepare('SELECT * FROM books WHERE id = ? LIMIT 1');
        $saved->execute([$bookId]);
        jsonResponse(['ok' => true, 'item' => mapBook($saved->fetch())]);
    }

    case 'book_upload': {
        $teacher = requireTeacher($pdo);
        $title = trim((string)($_POST['title'] ?? ''));
        $description = trim((string)($_POST['description'] ?? ''));
        $totalPages = max(1, (int)($_POST['totalPages'] ?? 1));
        $isActive = (($_POST['isActive'] ?? '1') === '1' || ($_POST['isActive'] ?? '') === 'true') ? 1 : 0;

        if (!isset($_FILES['file']) || $_FILES['file']['error'] !== UPLOAD_ERR_OK) {
            jsonError('File PDF wajib dipilih dan valid.', 400);
        }
        $file = $_FILES['file'];
        $origName = basename((string)$file['name']);
        $ext = strtolower(pathinfo($origName, PATHINFO_EXTENSION));
        if ($ext !== 'pdf') {
            jsonError('Hanya file PDF yang diperbolehkan.', 400);
        }

        $uploadDir = dirname(__DIR__) . '/uploads/books';
        if (!is_dir($uploadDir)) {
            mkdir($uploadDir, 0775, true);
        }
        $safeBase = preg_replace('/[^a-zA-Z0-9._-]+/', '_', $origName) ?? 'buku.pdf';
        $storedName = time() . '_' . $safeBase;
        $targetPath = $uploadDir . '/' . $storedName;

        if (!move_uploaded_file($file['tmp_name'], $targetPath)) {
            jsonError('Gagal menyimpan file PDF ke server XAMPP.', 500);
        }

        $bookId = trim((string)($_POST['id'] ?? '')) ?: generateId('buku');
        // URL relatif terhadap root aplikasi
        $fileUrl = './uploads/books/' . $storedName;

        $pdo->prepare(
            'INSERT INTO books (id, title, description, file_name, file_url, total_pages, is_active, uploaded_by) ' .
            'VALUES (?, ?, ?, ?, ?, ?, ?, ?) ' .
            'ON DUPLICATE KEY UPDATE title = VALUES(title), description = VALUES(description), ' .
            'file_name = VALUES(file_name), file_url = VALUES(file_url), total_pages = VALUES(total_pages), is_active = VALUES(is_active)'
        )->execute([
            $bookId,
            mb_substr($title ?: $origName, 0, 200),
            $description,
            $origName,
            $fileUrl,
            $totalPages,
            $isActive,
            $teacher['uid'],
        ]);

        $saved = $pdo->prepare('SELECT * FROM books WHERE id = ? LIMIT 1');
        $saved->execute([$bookId]);
        jsonResponse(['ok' => true, 'item' => mapBook($saved->fetch())]);
    }

    case 'book_toggle': {
        requireTeacher($pdo);
        $body = getJsonBody();
        $isActive = !empty($body['isActive']) ? 1 : 0;
        $pdo->prepare('UPDATE books SET is_active = ? WHERE id = ?')->execute([$isActive, (string)($body['bookId'] ?? '')]);
        jsonResponse(['ok' => true]);
    }

    case 'book_delete': {
        requireTeacher($pdo);
        $body = getJsonBody();
        $bookId = (string)($body['bookId'] ?? '');
        $stmt = $pdo->prepare('SELECT file_url FROM books WHERE id = ? LIMIT 1');
        $stmt->execute([$bookId]);
        $row = $stmt->fetch();
        if ($row && str_starts_with((string)$row['file_url'], './uploads/books/')) {
            $path = dirname(__DIR__) . '/' . ltrim((string)$row['file_url'], './');
            if (is_file($path)) {
                @unlink($path);
            }
        }
        $pdo->prepare('DELETE FROM books WHERE id = ?')->execute([$bookId]);
        jsonResponse(['ok' => true]);
    }

    case 'question_upsert': {
        requireTeacher($pdo);
        $body = getJsonBody();
        $id = trim((string)($body['id'] ?? '')) ?: generateId('soal');
        $quizId = trim((string)($body['quizId'] ?? 'kuis-pendidikan-pancasila-kelas-5'));
        $pdo->prepare(
            'INSERT INTO questions (id, quiz_id, question, option_a, option_b, option_c, option_d, correct_option, points, sort_order, is_published, difficulty, chapter, explanation) ' .
            'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ' .
            'ON DUPLICATE KEY UPDATE quiz_id = VALUES(quiz_id), question = VALUES(question), option_a = VALUES(option_a), ' .
            'option_b = VALUES(option_b), option_c = VALUES(option_c), option_d = VALUES(option_d), ' .
            'correct_option = VALUES(correct_option), points = VALUES(points), sort_order = VALUES(sort_order), ' .
            'is_published = VALUES(is_published), difficulty = VALUES(difficulty), chapter = VALUES(chapter), explanation = VALUES(explanation)'
        )->execute([
            $id,
            $quizId,
            (string)($body['question'] ?? ''),
            (string)($body['optionA'] ?? ''),
            (string)($body['optionB'] ?? ''),
            (string)($body['optionC'] ?? ''),
            (string)($body['optionD'] ?? ''),
            (string)($body['correctOption'] ?? 'A'),
            (int)($body['points'] ?? 18),
            (int)($body['order'] ?? 1),
            !empty($body['isPublished']) ? 1 : 0,
            (string)($body['difficulty'] ?? 'sedang'),
            mb_substr((string)($body['chapter'] ?? ''), 0, 150),
            (string)($body['explanation'] ?? ''),
        ]);
        recalculateQuizMetrics($pdo, $quizId);
        $saved = $pdo->prepare('SELECT * FROM questions WHERE id = ? LIMIT 1');
        $saved->execute([$id]);
        jsonResponse(['ok' => true, 'item' => mapQuestion($saved->fetch())]);
    }

    case 'question_toggle': {
        requireTeacher($pdo);
        $body = getJsonBody();
        $qId = (string)($body['questionId'] ?? '');
        $isPublished = !empty($body['isPublished']) ? 1 : 0;
        $pdo->prepare('UPDATE questions SET is_published = ? WHERE id = ?')->execute([$isPublished, $qId]);
        $stmt = $pdo->prepare('SELECT quiz_id FROM questions WHERE id = ? LIMIT 1');
        $stmt->execute([$qId]);
        if ($row = $stmt->fetch()) {
            recalculateQuizMetrics($pdo, (string)$row['quiz_id']);
        }
        jsonResponse(['ok' => true]);
    }

    case 'question_difficulty': {
        requireTeacher($pdo);
        $body = getJsonBody();
        $qId = (string)($body['questionId'] ?? '');
        $difficulty = (string)($body['difficulty'] ?? 'sedang');
        $pdo->prepare('UPDATE questions SET difficulty = ? WHERE id = ?')->execute([$difficulty, $qId]);
        jsonResponse(['ok' => true]);
    }

    case 'questions_batch_save': {
        requireTeacher($pdo);
        $body = getJsonBody();
        $quizId = trim((string)($body['quizId'] ?? 'kuis-pendidikan-pancasila-kelas-5'));
        $drafts = is_array($body['drafts'] ?? null) ? $body['drafts'] : [];
        $points = max(1, (int)($body['points'] ?? 18));
        $publishImmediately = !empty($body['publishImmediately']) ? 1 : 0;
        $startOrder = (int)($body['startOrder'] ?? 1);

        $pdo->beginTransaction();
        $ins = $pdo->prepare(
            'INSERT INTO questions (id, quiz_id, question, option_a, option_b, option_c, option_d, correct_option, points, sort_order, is_published, difficulty, chapter, explanation) ' .
            'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $created = [];
        foreach ($drafts as $idx => $d) {
            $id = generateId('soal');
            $ins->execute([
                $id,
                $quizId,
                (string)($d['question'] ?? ''),
                (string)($d['optionA'] ?? ''),
                (string)($d['optionB'] ?? ''),
                (string)($d['optionC'] ?? ''),
                (string)($d['optionD'] ?? ''),
                (string)($d['correctOption'] ?? 'A'),
                $points,
                $startOrder + $idx,
                $publishImmediately,
                (string)($d['difficulty'] ?? 'sedang'),
                mb_substr((string)($d['chapter'] ?? ''), 0, 150),
                (string)($d['explanation'] ?? ''),
            ]);
            $created[] = $id;
        }
        recalculateQuizMetrics($pdo, $quizId);
        $pdo->commit();
        jsonResponse(['ok' => true, 'createdCount' => count($created), 'createdIds' => $created]);
    }

    case 'question_delete': {
        requireTeacher($pdo);
        $body = getJsonBody();
        $qId = (string)($body['questionId'] ?? '');
        $stmt = $pdo->prepare('SELECT quiz_id FROM questions WHERE id = ? LIMIT 1');
        $stmt->execute([$qId]);
        $row = $stmt->fetch();
        $pdo->prepare('DELETE FROM questions WHERE id = ?')->execute([$qId]);
        if ($row) {
            recalculateQuizMetrics($pdo, (string)$row['quiz_id']);
        }
        jsonResponse(['ok' => true]);
    }

    case 'quiz_upsert': {
        requireTeacher($pdo);
        $body = getJsonBody();
        $id = trim((string)($body['id'] ?? '')) ?: generateId('kuis');
        $questionIds = is_array($body['questionIds'] ?? null) ? array_values($body['questionIds']) : [];
        $count = count($questionIds);
        $ppq = max(1, (int)($body['pointsPerQuestion'] ?? 18));
        $maxScore = isset($body['maxScore']) ? (int)$body['maxScore'] : $count * $ppq;

        $pdo->prepare(
            'INSERT INTO quizzes (id, title, description, question_ids, question_count, points_per_question, max_score, difficulty, is_active) ' .
            'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ' .
            'ON DUPLICATE KEY UPDATE title = VALUES(title), description = VALUES(description), ' .
            'question_ids = VALUES(question_ids), question_count = VALUES(question_count), ' .
            'points_per_question = VALUES(points_per_question), max_score = VALUES(max_score), ' .
            'difficulty = VALUES(difficulty), is_active = VALUES(is_active)'
        )->execute([
            $id,
            mb_substr((string)($body['title'] ?? ''), 0, 180),
            (string)($body['description'] ?? ''),
            json_encode($questionIds, JSON_UNESCAPED_UNICODE),
            $count,
            $ppq,
            $maxScore,
            (string)($body['difficulty'] ?? 'semua'),
            !empty($body['isActive']) ? 1 : 0,
        ]);

        $saved = $pdo->prepare('SELECT * FROM quizzes WHERE id = ? LIMIT 1');
        $saved->execute([$id]);
        jsonResponse(['ok' => true, 'item' => mapQuiz($saved->fetch())]);
    }

    case 'quiz_toggle': {
        requireTeacher($pdo);
        $body = getJsonBody();
        $isActive = !empty($body['isActive']) ? 1 : 0;
        $pdo->prepare('UPDATE quizzes SET is_active = ? WHERE id = ?')->execute([$isActive, (string)($body['quizId'] ?? '')]);
        jsonResponse(['ok' => true]);
    }

    case 'quiz_delete': {
        requireTeacher($pdo);
        $body = getJsonBody();
        $pdo->prepare('DELETE FROM quizzes WHERE id = ?')->execute([(string)($body['quizId'] ?? '')]);
        jsonResponse(['ok' => true]);
    }

    case 'reflection_delete': {
        requireTeacher($pdo);
        $body = getJsonBody();
        $pdo->prepare('DELETE FROM reflections WHERE id = ?')->execute([(string)($body['reflectionId'] ?? '')]);
        jsonResponse(['ok' => true]);
    }

    default: {
        jsonError("Endpoint API '$action' tidak dikenal.", 404, 'NOT_FOUND');
    }
}
