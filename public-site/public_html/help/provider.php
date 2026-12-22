<?php
declare(strict_types=1);
// Public documentation navigation only. No account, session, or provider access.
header('Cache-Control: no-store');
header('Content-Type: text/plain; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: strict-origin-when-cross-origin');
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method !== 'GET' && $method !== 'HEAD') {
    header('Allow: GET, HEAD');
    http_response_code(405);
    echo "Use GET or HEAD for public help.\n";
    exit;
}

$guides = [
    'overview' => '/help/#before-connecting',
    'gmail' => '/help/#gmail',
    'microsoft' => '/help/#microsoft',
    'yahoo' => '/help/#yahoo',
    'imap' => '/help/#imap',
];
$query = $_SERVER['QUERY_STRING'] ?? '';
$provider = $_GET['provider'] ?? 'overview';
// Reject duplicate query keys, arrays, extra fields and ambiguous inputs.
$validQuery = $query === '' || (
    strlen($query) <= 128
    && preg_match('/\Aprovider=(?:overview|gmail|microsoft|yahoo|imap)\z/D', $query) === 1
);
if (!$validQuery || count($_GET) > 1 || !is_string($provider) || !isset($guides[$provider])) {
    http_response_code(400);
    if ($method !== 'HEAD') echo "Choose one of the documented public provider guides.\n";
    exit;
}
header('Location: ' . $guides[$provider], true, 303);
if ($method !== 'HEAD') echo "Open the selected public help guide: " . $guides[$provider] . "\n";
