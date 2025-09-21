<?php
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');

$db = dirname(dirname(dirname(__DIR__))) . '/data/zerro_blog.db';
$pdo = new PDO('sqlite:' . $db);
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

$action = $_REQUEST['action'] ?? '';

switch($action) {
    case 'getApiToken':
        $token = $pdo->query("SELECT value FROM remote_api_settings WHERE key='api_token'")->fetchColumn();
        echo json_encode(['ok' => true, 'token' => $token]);
        break;
        
    case 'regenerateToken':
        $token = bin2hex(random_bytes(32));
        $pdo->prepare("INSERT OR REPLACE INTO remote_api_settings (key, value) VALUES ('api_token', ?)")
            ->execute([$token]);
        echo json_encode(['ok' => true, 'token' => $token]);
        break;
        
    case 'addSite':
        $domain = trim($_POST['domain'] ?? '');
        $name = trim($_POST['name'] ?? $domain);
        
        if (!$domain) {
            echo json_encode(['ok' => false, 'error' => 'Укажите домен']);
            break;
        }
        
        // Нормализуем домен
        $domain = str_replace(['http://', 'https://', '/'], '', $domain);
        
        try {
            $token = $pdo->query("SELECT value FROM remote_api_settings WHERE key='api_token'")->fetchColumn();
            $pdo->prepare("INSERT INTO remote_sites (domain, api_token, site_name) VALUES (?, ?, ?)")
                ->execute([$domain, $token, $name]);
            echo json_encode(['ok' => true, 'id' => $pdo->lastInsertId()]);
        } catch(Exception $e) {
            echo json_encode(['ok' => false, 'error' => 'Домен уже добавлен']);
        }
        break;
        
    case 'getSites':
        $sites = $pdo->query("SELECT * FROM remote_sites WHERE status='active' ORDER BY site_name")->fetchAll(PDO::FETCH_ASSOC);
        echo json_encode(['ok' => true, 'sites' => $sites]);
        break;
        
    case 'deleteSite':
        $id = (int)($_POST['id'] ?? 0);
        $pdo->prepare("UPDATE remote_sites SET status='deleted' WHERE id=?")->execute([$id]);
        echo json_encode(['ok' => true]);
        break;
        
    case 'checkConnection':
        $domain = $_POST['domain'] ?? '';
        $token = $pdo->query("SELECT value FROM remote_api_settings WHERE key='api_token'")->fetchColumn();
        
        // Проверяем доступность сайта через CORS запрос
        $testUrl = "https://{$domain}/api/remote-check";
        
        $ch = curl_init($testUrl);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_TIMEOUT, 5);
        curl_setopt($ch, CURLOPT_HTTPHEADER, [
            'X-API-Token: ' . $token,
            'X-Action: ping'
        ]);
        
        $response = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        
        if ($httpCode === 200) {
            $pdo->prepare("UPDATE remote_sites SET last_check=CURRENT_TIMESTAMP WHERE domain=?")
                ->execute([$domain]);
            echo json_encode(['ok' => true, 'message' => 'Соединение установлено']);
        } else {
            echo json_encode(['ok' => false, 'error' => "Сайт недоступен (HTTP {$httpCode})"]);
        }
        break;
        
    case 'searchFiles':
        $domains = json_decode($_POST['domains'] ?? '[]', true);
        $fileUrl = $_POST['fileUrl'] ?? '';
        
        $results = [];
        foreach($domains as $domain) {
            // Отправляем запрос на удаленный сайт
            $searchUrl = "https://{$domain}/api/remote-check";
            $token = $pdo->query("SELECT value FROM remote_api_settings WHERE key='api_token'")->fetchColumn();
            
            $ch = curl_init($searchUrl);
            curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
            curl_setopt($ch, CURLOPT_TIMEOUT, 5);
            curl_setopt($ch, CURLOPT_HTTPHEADER, [
                'X-API-Token: ' . $token,
                'X-Action: search-file',
                'X-File-Url: ' . $fileUrl
            ]);
            
            $response = curl_exec($ch);
            $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);
            
            if ($httpCode === 200) {
                $data = json_decode($response, true);
                $results[$domain] = $data['found'] ?? [];
            } else {
                $results[$domain] = ['error' => "HTTP {$httpCode}"];
            }
        }
        
        echo json_encode(['ok' => true, 'results' => $results]);
        break;
        
    case 'replaceFile':
        $domains = json_decode($_POST['domains'] ?? '[]', true);
        $oldUrl = $_POST['oldUrl'] ?? '';
        $newUrl = $_POST['newUrl'] ?? '';
        $fileName = $_POST['fileName'] ?? '';
        
        $results = [];
        $token = $pdo->query("SELECT value FROM remote_api_settings WHERE key='api_token'")->fetchColumn();
        
        foreach($domains as $domain) {
            $replaceUrl = "https://{$domain}/api/remote-check";
            
            $ch = curl_init($replaceUrl);
            curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
            curl_setopt($ch, CURLOPT_TIMEOUT, 10);
            curl_setopt($ch, CURLOPT_HTTPHEADER, [
                'X-API-Token: ' . $token,
                'X-Action: replace-file',
                'X-Old-Url: ' . $oldUrl,
                'X-New-Url: ' . $newUrl,
                'X-File-Name: ' . $fileName
            ]);
            
            $response = curl_exec($ch);
            $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);
            
            $status = ($httpCode === 200) ? 'success' : 'failed';
            $error = ($httpCode !== 200) ? "HTTP {$httpCode}" : null;
            
            // Логируем изменение
            $pdo->prepare("INSERT INTO remote_changes_log (domain, change_type, old_value, new_value, status, error_message) 
                          VALUES (?, 'file', ?, ?, ?, ?)")
                ->execute([$domain, $oldUrl, $newUrl, $status, $error]);
            
            $results[$domain] = [
                'success' => ($httpCode === 200),
                'message' => $error ?: 'Файл обновлен'
            ];
        }
        
        echo json_encode(['ok' => true, 'results' => $results]);
        break;
        
    case 'searchLinks':
        // Аналогично searchFiles
        break;
        
    case 'replaceLink':
        // Аналогично replaceFile
        break;
        
    case 'getHistory':
        $limit = (int)($_GET['limit'] ?? 100);
        $history = $pdo->prepare("SELECT * FROM remote_changes_log ORDER BY id DESC LIMIT ?");
        $history->execute([$limit]);
        echo json_encode(['ok' => true, 'history' => $history->fetchAll(PDO::FETCH_ASSOC)]);
        break;
        
    case 'clearHistory':
        $days = (int)($_POST['days'] ?? 30);
        $pdo->prepare("DELETE FROM remote_changes_log WHERE created_at < datetime('now', '-' || ? || ' days')")
            ->execute([$days]);
        echo json_encode(['ok' => true]);
        break;
        
    default:
        echo json_encode(['ok' => false, 'error' => 'Unknown action']);
}