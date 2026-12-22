<?php
declare(strict_types=1);

// Public, stateless MCP 2025-11-25. This implementation does not use sessions,
// environment variables, databases, outbound requests, or mailbox operations.
ini_set('display_errors', '0');
const SM_PUBLIC_ORIGIN = 'https://mail.silentbot.online';
const SM_MCP_VERSION = '2025-11-25';
const SM_MAX_BODY = 16384;

function sm_reply(int $status, mixed $body = null): never {
    http_response_code($status);
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    if ($body !== null) {
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode($body, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    }
    exit;
}

function sm_error(int $status, int $code, string $message, mixed $id = null): never {
    sm_reply($status, ['jsonrpc' => '2.0', 'id' => $id, 'error' => ['code' => $code, 'message' => $message]]);
}

function sm_object(mixed $value): bool {
    return $value instanceof stdClass;
}

function sm_fields(stdClass $value, array $allowed): bool {
    return count(array_diff(array_keys(get_object_vars($value)), $allowed)) === 0;
}

function sm_metadata(stdClass $params): bool {
    return !property_exists($params, '_meta') || sm_object($params->_meta);
}

function sm_arguments(string $name, stdClass $arguments, stdClass $catalog): bool {
    if ($name === 'site_info') {
        return sm_fields($arguments, []);
    }
    if ($name === 'list_public_pages') {
        return sm_fields($arguments, ['section']) &&
            (!property_exists($arguments, 'section') ||
                (is_string($arguments->section) && in_array($arguments->section, ['all', 'about', 'help', 'agents', 'privacy'], true)));
    }
    if ($name === 'connection_help') {
        return sm_fields($arguments, ['provider']) && property_exists($arguments, 'provider') &&
            is_string($arguments->provider) && property_exists($catalog->connectionGuides, $arguments->provider);
    }
    return false;
}

function sm_tool_result(string $name, stdClass $arguments, stdClass $catalog): mixed {
    if ($name === 'site_info') {
        return $catalog->siteInfo;
    }
    if ($name === 'list_public_pages') {
        $section = $arguments->section ?? 'all';
        $pages = array_values(array_filter($catalog->pages, static fn($page) => $section === 'all' || $page->section === $section));
        return ['pages' => $pages, 'count' => count($pages)];
    }
    return $catalog->connectionGuides->{$arguments->provider};
}

// MCP requires Origin validation when the header is present. Native remote
// clients normally omit Origin; browser callers must use this site's origin.
if (isset($_SERVER['HTTP_ORIGIN'])) {
    if ($_SERVER['HTTP_ORIGIN'] !== SM_PUBLIC_ORIGIN) {
        sm_error(403, -32600, 'Origin is not allowed.');
    }
    header('Access-Control-Allow-Origin: ' . SM_PUBLIC_ORIGIN);
    header('Vary: Origin');
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method === 'OPTIONS') {
    header('Allow: POST, OPTIONS');
    header('Access-Control-Allow-Methods: POST, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, Accept, MCP-Protocol-Version');
    sm_reply(204);
}
if ($method !== 'POST') {
    header('Allow: POST, OPTIONS');
    sm_error(405, -32600, 'Use POST for this JSON-RPC endpoint. GET streaming is not supported.');
}
if (isset($_SERVER['HTTP_MCP_PROTOCOL_VERSION']) && $_SERVER['HTTP_MCP_PROTOCOL_VERSION'] !== SM_MCP_VERSION) {
    sm_error(400, -32600, 'Unsupported MCP-Protocol-Version header. This endpoint supports 2025-11-25.');
}
$contentType = strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0]));
if ($contentType !== 'application/json') {
    sm_error(415, -32600, 'Content-Type must be application/json.');
}
$accept = strtolower($_SERVER['HTTP_ACCEPT'] ?? '*/*');
if (!str_contains($accept, 'application/json') && !str_contains($accept, '*/*') && !str_contains($accept, 'application/*')) {
    sm_error(406, -32600, 'This endpoint returns application/json responses.');
}
if (isset($_SERVER['CONTENT_LENGTH']) && (int) $_SERVER['CONTENT_LENGTH'] > SM_MAX_BODY) {
    sm_error(413, -32600, 'Request body exceeds the 16 KiB limit.');
}
$raw = file_get_contents('php://input', false, null, 0, SM_MAX_BODY + 1);
if ($raw === false) {
    sm_error(400, -32700, 'Unable to read JSON request.');
}
if (strlen($raw) > SM_MAX_BODY) {
    sm_error(413, -32600, 'Request body exceeds the 16 KiB limit.');
}
try {
    $request = json_decode($raw, false, 32, JSON_THROW_ON_ERROR);
} catch (JsonException $error) {
    sm_error(400, -32700, 'Parse error.');
}
if (!sm_object($request) || !sm_fields($request, ['jsonrpc', 'id', 'method', 'params']) ||
    ($request->jsonrpc ?? null) !== '2.0' || !isset($request->method) || !is_string($request->method) ||
    strlen($request->method) < 1 || strlen($request->method) > 128) {
    sm_error(400, -32600, 'Invalid JSON-RPC request. Send one request object, not a batch.');
}
$hasId = property_exists($request, 'id');
$id = $hasId ? $request->id : null;
if ($hasId && !((is_string($id) && strlen($id) <= 128) || (is_int($id) && $id >= -9007199254740991 && $id <= 9007199254740991))) {
    sm_error(400, -32600, 'Request id must be a string or safe integer.');
}
if (property_exists($request, 'params') && !sm_object($request->params)) {
    sm_error(400, -32602, 'Params must be an object.', $id);
}
$params = $request->params ?? new stdClass();
if (!sm_metadata($params)) {
    sm_error(400, -32602, 'Invalid request metadata.', $id);
}
// Notifications are acknowledged without dispatch or persistence. No session
// is created and a missing id never turns a notification into a tool action.
if (!$hasId) {
    sm_reply(202);
}

try {
    $catalogText = file_get_contents(__DIR__ . '/public-catalog.json');
    if ($catalogText === false) {
        throw new RuntimeException('Catalog unavailable');
    }
    $catalog = json_decode($catalogText, false, 32, JSON_THROW_ON_ERROR);
    if (!sm_object($catalog) || $catalog->protocolVersion !== SM_MCP_VERSION) {
        throw new RuntimeException('Catalog unavailable');
    }
    switch ($request->method) {
        case 'initialize':
            if (!sm_fields($params, ['protocolVersion', 'capabilities', 'clientInfo', '_meta']) ||
                !isset($params->protocolVersion) || !is_string($params->protocolVersion) ||
                preg_match('/^\d{4}-\d{2}-\d{2}$/D', $params->protocolVersion) !== 1 ||
                !isset($params->capabilities) || !sm_object($params->capabilities) ||
                !isset($params->clientInfo) || !sm_object($params->clientInfo) ||
                !isset($params->clientInfo->name, $params->clientInfo->version) ||
                !is_string($params->clientInfo->name) || !is_string($params->clientInfo->version) ||
                strlen($params->clientInfo->name) > 128 || strlen($params->clientInfo->version) > 128) {
                sm_error(400, -32602, 'Invalid initialize parameters.', $id);
            }
            $result = ['protocolVersion' => SM_MCP_VERSION, 'capabilities' => ['tools' => new stdClass()],
                'serverInfo' => $catalog->serverInfo,
                'instructions' => 'Three read-only tools return fixed public site information. No mailbox, user account, database, credential, or external network access.'];
            break;
        case 'ping':
            if (!sm_fields($params, ['_meta'])) {
                sm_error(400, -32602, 'Invalid ping parameters.', $id);
            }
            $result = new stdClass();
            break;
        case 'tools/list':
            if (!sm_fields($params, ['_meta'])) {
                sm_error(400, -32602, 'This fixed catalog has no pagination cursor.', $id);
            }
            $result = ['tools' => $catalog->tools];
            break;
        case 'tools/call':
            if (!sm_fields($params, ['name', 'arguments', '_meta']) || !isset($params->name) || !is_string($params->name) ||
                !in_array($params->name, ['site_info', 'list_public_pages', 'connection_help'], true)) {
                sm_error(400, -32602, 'Unknown public tool or invalid call parameters.', $id);
            }
            $arguments = $params->arguments ?? new stdClass();
            if ((property_exists($params, 'arguments') && !sm_object($params->arguments)) || !sm_arguments($params->name, $arguments, $catalog)) {
                sm_error(400, -32602, 'Tool arguments do not match the finite public input schema.', $id);
            }
            $output = sm_tool_result($params->name, $arguments, $catalog);
            $result = ['content' => [['type' => 'text', 'text' => json_encode($output, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR)]],
                'structuredContent' => $output, 'isError' => false];
            break;
        default:
            sm_error(400, -32601, 'Method not found.', $id);
    }
    sm_reply(200, ['jsonrpc' => '2.0', 'id' => $id, 'result' => $result]);
} catch (Throwable $error) {
    sm_error(500, -32603, 'Public tool service temporarily unavailable.', $id);
}
