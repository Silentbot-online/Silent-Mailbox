<?php
declare(strict_types=1);
// Only these five public documents have an alternate Markdown representation.
// Paths are fixed constants: no request value becomes a filesystem path.
$pages = [
    '/' => ['index.html', 'public-markdown/home.md'],
    '/about/' => ['about/index.html', 'public-markdown/about.md'],
    '/help/' => ['help/index.html', 'public-markdown/help.md'],
    '/agents/' => ['agents/index.html', 'public-markdown/agents.md'],
    '/privacy/' => ['privacy/index.html', 'public-markdown/privacy.md'],
];
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$path = parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH);
header('Vary: Accept');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: strict-origin-when-cross-origin');
header('X-Frame-Options: DENY');
header("Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'; upgrade-insecure-requests");

function publicPageError(int $status, string $message, string $method): never
{
    http_response_code($status);
    header('Content-Type: text/plain; charset=utf-8');
    header('Cache-Control: no-store');
    if ($method !== 'HEAD') echo $message . "\n";
    exit;
}

if (!is_string($path) || !isset($pages[$path])) {
    publicPageError(404, 'Public page not found.', $method);
}
if ($method !== 'GET' && $method !== 'HEAD') {
    header('Allow: GET, HEAD');
    publicPageError(405, 'Use GET or HEAD for public pages.', $method);
}

// Split a bounded HTTP field without treating delimiters in quoted parameters
// as media-range separators. Unclosed quoted strings are invalid.
function acceptParts(string $value, string $delimiter): ?array
{
    $parts = [];
    $current = '';
    $quoted = false;
    $escaped = false;
    for ($i = 0, $length = strlen($value); $i < $length; $i++) {
        $character = $value[$i];
        if ($escaped) {
            $current .= $character;
            $escaped = false;
        } elseif ($quoted && $character === '\\') {
            $current .= $character;
            $escaped = true;
        } elseif ($character === '"') {
            $current .= $character;
            $quoted = !$quoted;
        } elseif (!$quoted && $character === $delimiter) {
            $parts[] = trim($current);
            $current = '';
        } else {
            $current .= $character;
        }
    }
    if ($quoted || $escaped) return null;
    $parts[] = trim($current);
    return $parts;
}

function publicAcceptRanges(string $header): ?array
{
    if (strlen($header) > 8192 || preg_match('/[\x00-\x08\x0A-\x1F\x7F]/', $header)) return null;
    $entries = acceptParts($header, ',');
    if ($entries === null || count($entries) > 64) return null;
    $ranges = [];
    foreach ($entries as $entry) {
        if ($entry === '') continue;
        $parts = acceptParts($entry, ';');
        if ($parts === null) return null;
        $type = strtolower(array_shift($parts));
        if (!preg_match('~\A(?:[a-z0-9!#$&^_.+\-]+/\*|[a-z0-9!#$&^_.+\-]+/[a-z0-9!#$&^_.+\-]+|\*/\*)\z~D', $type)) return null;
        $quality = 1.0;
        $parameters = [];
        $seenQuality = false;
        foreach ($parts as $part) {
            $pair = explode('=', $part, 2);
            if (count($pair) !== 2) return null;
            $key = strtolower(trim($pair[0]));
            $value = trim($pair[1]);
            if ($key === 'q') {
                if ($seenQuality || !preg_match('/\A(?:0(?:\.[0-9]{0,3})?|1(?:\.0{0,3})?)\z/D', $value)) return null;
                $quality = (float) $value;
                $seenQuality = true;
            } else {
                // RFC 9110 treats media parameters consistently regardless of
                // the position of q; a trailing charset is not an extension.
                if (!preg_match('/\A[a-zA-Z0-9!#$&^_.+\-]+\z/D', $key) || isset($parameters[$key])) return null;
                if (strlen($value) >= 2 && $value[0] === '"' && substr($value, -1) === '"') {
                    $value = preg_replace('/\\\\(.)/s', '$1', substr($value, 1, -1));
                } elseif (!preg_match('/\A[a-zA-Z0-9!#$&^_.+\-]+\z/D', $value)) {
                    return null;
                }
                $parameters[$key] = strtolower($value);
            }
        }
        $ranges[] = [$type, $parameters, $quality];
    }
    return $ranges;
}

function publicQuality(array $ranges, string $representation): float
{
    $bestSpecificity = -1;
    $bestParameterCount = -1;
    $quality = 0.0;
    foreach ($ranges as [$type, $parameters, $candidate]) {
        if ($type === $representation) $specificity = 2;
        elseif ($type === 'text/*') $specificity = 1;
        elseif ($type === '*/*') $specificity = 0;
        else continue;
        // Both available representations are UTF-8. Other media parameters
        // describe a representation this endpoint does not provide.
        foreach ($parameters as $key => $value) {
            if ($key !== 'charset' || $value !== 'utf-8') continue 2;
        }
        $parameterCount = count($parameters);
        if ($specificity > $bestSpecificity || ($specificity === $bestSpecificity && $parameterCount > $bestParameterCount)) {
            $bestSpecificity = $specificity;
            $bestParameterCount = $parameterCount;
            $quality = $candidate;
        } elseif ($specificity === $bestSpecificity && $parameterCount === $bestParameterCount) {
            $quality = max($quality, $candidate);
        }
    }
    return $quality;
}

$accept = $_SERVER['HTTP_ACCEPT'] ?? '';
if ($accept === '' || trim($accept) === '') {
    $markdown = false;
} else {
    $ranges = publicAcceptRanges($accept);
    if ($ranges === null) publicPageError(400, 'Invalid Accept header.', $method);
    $htmlQuality = publicQuality($ranges, 'text/html');
    $markdownQuality = publicQuality($ranges, 'text/markdown');
    if ($htmlQuality <= 0 && $markdownQuality <= 0) {
        publicPageError(406, 'Available public page formats are text/html and text/markdown.', $method);
    }
    $markdown = $markdownQuality > $htmlQuality;
}
$file = __DIR__ . '/' . $pages[$path][$markdown ? 1 : 0];
if (!is_file($file) || !is_readable($file)) publicPageError(503, 'Public page is temporarily unavailable.', $method);
header('Content-Type: ' . ($markdown ? 'text/markdown' : 'text/html') . '; charset=utf-8');
// The production CDN reused an HTML cache entry for Accept: application/json
// despite Vary: Accept. Keep only these five negotiated pages out of shared
// caches so every request reaches the format and quality checks above.
// Static assets and discovery documents retain their separate cache policies.
header('Cache-Control: no-store');
if ($method !== 'HEAD') readfile($file);
