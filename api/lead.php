<?php
declare(strict_types=1);

header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

function env_load(string $path): array
{
    $out = [];
    if (!is_readable($path)) {
        return $out;
    }
    foreach (file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
        $line = trim($line);
        if ($line === '' || $line[0] === '#' || strpos($line, '=') === false) {
            continue;
        }
        list($key, $value) = explode('=', $line, 2);
        $value = trim($value);
        if (strlen($value) >= 2 && ($value[0] === '"' || $value[0] === "'") && substr($value, -1) === $value[0]) {
            $value = substr($value, 1, -1);
        }
        $out[trim($key)] = $value;
    }
    return $out;
}

function clean($value, int $max): string
{
    $value = trim((string) preg_replace('/[\x00-\x1F\x7F]+/', ' ', (string) $value));
    return function_exists('mb_substr') ? mb_substr($value, 0, $max, 'UTF-8') : substr($value, 0, $max * 2);
}

function reply(bool $ok, int $code, bool $json, string $error = ''): void
{
    http_response_code($code);
    if ($json) {
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['ok' => $ok, 'error' => $error], JSON_UNESCAPED_UNICODE);
        exit;
    }
    header('Content-Type: text/html; charset=utf-8');
    $title = $ok ? 'Заявка у Ришата' : 'Заявка не отправилась';
    $text = $ok ? 'Он перезвонит вам.' : 'Позвоните Ришату: <a href="tel:+79178724551">+7 917 872-45-51</a>';
    echo '<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'
        . $title . '</title><link rel="stylesheet" href="../css/style.css"></head><body><main class="wrap doc"><h1>'
        . $title . '</h1><p>' . $text . '</p><p><a href="../index.html">Вернуться на сайт</a></p></main></body></html>';
    exit;
}

function throttled(string $ip): bool
{
    $file = sys_get_temp_dir() . '/lead_' . md5($ip) . '.json';
    $now = time();
    $hits = is_file($file) ? json_decode((string) file_get_contents($file), true) : [];
    $fresh = [];
    foreach (is_array($hits) ? $hits : [] as $t) {
        if ($t > $now - 600) {
            $fresh[] = $t;
        }
    }
    if (count($fresh) >= 5) {
        return true;
    }
    $fresh[] = $now;
    @file_put_contents($file, json_encode($fresh), LOCK_EX);
    return false;
}

function http_post(string $url, array $fields): string
{
    $payload = http_build_query($fields);
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => $payload,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 10,
        ]);
        $body = curl_exec($ch);
        curl_close($ch);
        return (string) $body;
    }
    $context = stream_context_create(['http' => [
        'method' => 'POST',
        'header' => "Content-Type: application/x-www-form-urlencoded\r\n",
        'content' => $payload,
        'timeout' => 10,
        'ignore_errors' => true,
    ]]);
    return (string) @file_get_contents($url, false, $context);
}

function send_telegram(array $env, string $text): bool
{
    $token = $env['TELEGRAM_BOT_TOKEN'] ?? '';
    $chats = preg_split('/[\s,;]+/', $env['TELEGRAM_CHAT_ID'] ?? '', -1, PREG_SPLIT_NO_EMPTY);
    if ($token === '' || !$chats) {
        return false;
    }
    $sent = false;
    foreach ($chats as $chat) {
        $body = http_post('https://api.telegram.org/bot' . $token . '/sendMessage', [
            'chat_id' => $chat,
            'text' => $text,
            'disable_web_page_preview' => 'true',
        ]);
        $sent = strpos($body, '"ok":true') !== false || $sent;
    }
    return $sent;
}

function smtp_send(array $env, string $to, string $subject, string $body): bool
{
    $host = $env['SMTP_HOST'] ?? '';
    $port = (int) ($env['SMTP_PORT'] ?? 465);
    $user = $env['SMTP_USER'] ?? '';
    $pass = str_replace(' ', '', $env['SMTP_PASSWORD'] ?? '');
    $from = $env['SMTP_FROM_EMAIL'] ?? $user;
    if ($host === '' || $user === '' || $pass === '' || $to === '') {
        return false;
    }
    $fp = @stream_socket_client(($port === 465 ? 'ssl://' : 'tcp://') . $host . ':' . $port, $errno, $errstr, 12);
    if (!$fp) {
        return false;
    }
    stream_set_timeout($fp, 12);
    $read = function () use ($fp): string {
        $data = '';
        while (($line = fgets($fp, 1024)) !== false) {
            $data .= $line;
            if (strlen($line) < 4 || $line[3] === ' ') {
                break;
            }
        }
        return $data;
    };
    $cmd = function (string $line, string $expect) use ($fp, $read): bool {
        fwrite($fp, $line . "\r\n");
        return strpos($read(), $expect) === 0;
    };

    $ok = strpos($read(), '220') === 0 && $cmd('EHLO localhost', '250');
    if ($ok && $port !== 465) {
        $ok = $cmd('STARTTLS', '220')
            && stream_socket_enable_crypto($fp, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)
            && $cmd('EHLO localhost', '250');
    }
    $ok = $ok
        && $cmd('AUTH LOGIN', '334')
        && $cmd(base64_encode($user), '334')
        && $cmd(base64_encode($pass), '235')
        && $cmd('MAIL FROM:<' . $from . '>', '250')
        && $cmd('RCPT TO:<' . $to . '>', '250')
        && $cmd('DATA', '354');
    if ($ok) {
        $headers = [
            'From: =?UTF-8?B?' . base64_encode('Заявки с сайта') . '?= <' . $from . '>',
            'To: <' . $to . '>',
            'Subject: =?UTF-8?B?' . base64_encode($subject) . '?=',
            'Date: ' . date('r'),
            'Message-ID: <' . bin2hex(random_bytes(12)) . '@' . $host . '>',
            'MIME-Version: 1.0',
            'Content-Type: text/plain; charset=UTF-8',
            'Content-Transfer-Encoding: base64',
        ];
        $ok = $cmd(implode("\r\n", $headers) . "\r\n\r\n" . rtrim(chunk_split(base64_encode($body), 76, "\r\n")) . "\r\n.", '250');
    }
    fwrite($fp, "QUIT\r\n");
    fclose($fp);
    return $ok;
}

$isJson = stripos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') !== false;
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    reply(false, 405, true, 'method');
}

$input = $isJson ? json_decode((string) file_get_contents('php://input'), true) : $_POST;
if (!is_array($input)) {
    $input = [];
}

if (clean($input['company'] ?? '', 20) !== '') {
    reply(true, 200, $isJson);
}

$digits = (string) preg_replace('/\D+/', '', (string) ($input['phone'] ?? ''));
if (strlen($digits) === 10) {
    $digits = '7' . $digits;
}
if (strlen($digits) === 11 && $digits[0] === '8') {
    $digits = '7' . substr($digits, 1);
}
if (strlen($digits) !== 11 || $digits[0] !== '7') {
    reply(false, 422, $isJson, 'phone');
}
if (throttled((string) ($_SERVER['REMOTE_ADDR'] ?? ''))) {
    reply(false, 429, $isJson, 'rate');
}

$env = env_load(dirname(__DIR__, 2) . '/.env');
$phone = '+7 ' . substr($digits, 1, 3) . ' ' . substr($digits, 4, 3) . '-' . substr($digits, 7, 2) . '-' . substr($digits, 9, 2);
$rows = ['Заявка с сайта', 'Телефон: ' . $phone];
foreach (['name' => 'Имя', 'type' => 'Что строим', 'size' => 'Размер', 'form' => 'Форма'] as $key => $label) {
    $value = clean($input[$key] ?? '', 80);
    if ($value !== '') {
        $rows[] = $label . ': ' . $value;
    }
}
$text = implode("\n", $rows);

$telegram = send_telegram($env, $text);
$mail = false;
foreach (preg_split('/[\s,;]+/', $env['LEAD_TO_EMAIL'] ?? '', -1, PREG_SPLIT_NO_EMPTY) as $to) {
    $mail = smtp_send($env, $to, 'Заявка с сайта: ' . $phone, $text) || $mail;
}

if (!$telegram && !$mail) {
    reply(false, 502, $isJson, 'delivery');
}
reply(true, 200, $isJson);
