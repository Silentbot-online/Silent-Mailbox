<?php
declare(strict_types=1);
// Local test router only. Run with -t public_html; never publish tests/.
$root = dirname(__DIR__) . '/public_html';
$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
if (in_array($path, ['/', '/about/', '/help/', '/agents/', '/privacy/'], true)) {
    require $root . '/public-page.php';
    return true;
}
if (is_string($path) && preg_match('/\.md$/i', $path)) {
    http_response_code(403);
    return true;
}
if ($path === '/mcp' || $path === '/mcp/') {
    require $root . '/mcp/index.php';
    return true;
}
if ($path === '/mcp/server-card' || $path === '/mcp/server-card/') {
    require $root . '/mcp/server-card.php';
    return true;
}
if ($path === '/.well-known/ai-catalog.json') {
    header('Content-Type: application/ai-catalog+json');
    readfile($root . '/.well-known/ai-catalog.json');
    return true;
}
return false;
