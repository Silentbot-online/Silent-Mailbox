<?php
declare(strict_types=1);
// Current experimental server-card representation; the canonical URL is
// /mcp/server-card, routed here by the webserver. It is not the RPC endpoint.
ini_set('display_errors', '0');
header('Content-Type: application/mcp-server-card+json');
header('Access-Control-Allow-Origin: *');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: public, max-age=300');
if (!in_array($_SERVER['REQUEST_METHOD'] ?? 'GET', ['GET', 'HEAD'], true)) {
    header('Allow: GET, HEAD');
    http_response_code(405);
    echo '{"error":"Use GET for the public server card."}';
    exit;
}
$card = file_get_contents(__DIR__ . '/server-card.json');
if ($card === false) {
    http_response_code(503);
    header('Cache-Control: no-store');
    echo '{"error":"Public server card temporarily unavailable."}';
    exit;
}
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'HEAD') {
    echo $card;
}
