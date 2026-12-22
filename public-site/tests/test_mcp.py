"""Public MCP HTTP regression checks; Python 3.6+, standard library only.

Run the PHP server separately, from agent-ready:
  php -S 127.0.0.1:8765 -t public_html tests/router.php
  python3 tests/test_mcp.py http://127.0.0.1:8765

The default target must be loopback. For the explicitly authorized public
deployment, opt in to the one owned HTTPS origin:
  python3 tests/test_mcp.py --owned-https https://mail.silentbot.online

All requests remain fixed public protocol/guidance checks. No authentication,
database, mailbox, or email operation is invoked. Redirects are not followed.
"""
import json
import sys
import unittest
from email.message import Message
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import Request, build_opener, ProxyHandler, HTTPRedirectHandler

ORIGIN = 'https://mail.silentbot.online'
OWNED_HTTPS = '--owned-https' in sys.argv
if OWNED_HTTPS:
    sys.argv.remove('--owned-https')
if OWNED_HTTPS and not (len(sys.argv) > 1 and sys.argv[1].startswith('http')):
    raise SystemExit('--owned-https requires the exact https://mail.silentbot.online origin.')
BASE = sys.argv.pop(1) if len(sys.argv) > 1 and sys.argv[1].startswith('http') else 'http://127.0.0.1:8765'
parsed = urlsplit(BASE)
if OWNED_HTTPS:
    if BASE not in (ORIGIN, ORIGIN + '/'):
        raise SystemExit('--owned-https permits only https://mail.silentbot.online, without a path, port, query, or credentials.')
elif parsed.scheme != 'http' or parsed.hostname not in ('127.0.0.1', 'localhost', '::1') or parsed.username or parsed.password or parsed.path not in ('', '/') or parsed.query or parsed.fragment:
    raise SystemExit('Tests require a loopback HTTP origin unless the exact owned HTTPS origin is explicitly enabled.')
BASE = BASE.rstrip('/')
PROTOCOL = '2025-11-25'


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, request, file_pointer, code, message, headers, new_url):
        return None


OPENER = build_opener(ProxyHandler({}), NoRedirect())


def combined_response_headers(headers):
    # A proxy may add another CSP policy or Vary field without replacing the
    # application's header. Preserve every value of these list-valued fields.
    repeatable = {'content-security-policy', 'vary', 'cache-control', 'allow', 'link'}
    result = {}
    for key, value in headers.items():
        key = key.lower()
        if key in repeatable and key in result:
            result[key] += ', ' + value
        else:
            result[key] = value
    return result


def vary_tokens(headers):
    return set(value.strip().lower() for value in headers.get('vary', '').split(',') if value.strip())


def http(path='/mcp/', method='POST', body=None, headers=None, raw=None):
    values = {'Accept': 'application/json, text/event-stream'}
    if method == 'POST':
        values['Content-Type'] = 'application/json'
        values['MCP-Protocol-Version'] = PROTOCOL
    values.update(headers or {})
    data = raw if raw is not None else (json.dumps(body).encode('utf-8') if body is not None else None)
    req = Request(BASE + path, data=data, headers=values, method=method)
    try:
        response = OPENER.open(req, timeout=5)
    except HTTPError as error:
        response = error
    with response:
        content = response.read(65537)
        if len(content) > 65536:
            raise AssertionError('Unexpectedly large response')
        return response.code, combined_response_headers(response.headers), content


def rpc(method, params=None, identifier=1, headers=None):
    body = {'jsonrpc': '2.0', 'id': identifier, 'method': method}
    if params is not None:
        body['params'] = params
    status, response_headers, raw = http(body=body, headers=headers)
    return status, response_headers, json.loads(raw.decode('utf-8'))


class ResponseHeaderTests(unittest.TestCase):
    def test_proxy_headers_preserve_both_csp_policies_and_exact_vary_tokens(self):
        raw = Message()
        raw['Content-Security-Policy'] = "default-src 'self'; script-src 'self'"
        raw['content-security-policy'] = 'upgrade-insecure-requests'
        raw['Vary'] = 'Accept-Encoding'
        raw['vary'] = 'Accept'
        raw['Content-Type'] = 'text/html; charset=utf-8'
        headers = combined_response_headers(raw)
        self.assertEqual(headers['content-security-policy'], "default-src 'self'; script-src 'self', upgrade-insecure-requests")
        self.assertEqual(vary_tokens(headers), {'accept-encoding', 'accept'})
        self.assertEqual(headers['content-type'], 'text/html; charset=utf-8')
        self.assertNotIn('accept', vary_tokens({'vary': 'Accept-Encoding'}))


class PublicMcpTests(unittest.TestCase):
    def assert_error(self, result, status, code):
        actual, headers, body = result
        self.assertEqual(actual, status)
        self.assertEqual(body['jsonrpc'], '2.0')
        self.assertEqual(body['error']['code'], code)
        self.assertEqual(headers.get('cache-control'), 'no-store')
        self.assertNotIn('set-cookie', headers)

    def test_initialize_and_version_negotiation(self):
        for offered in (PROTOCOL, '2026-07-28'):
            result = rpc('initialize', {'protocolVersion': offered, 'capabilities': {}, 'clientInfo': {'name': 'local-test', 'version': '1.0'}}, identifier='init', headers={'Origin': ORIGIN})
            status, headers, body = result
            self.assertEqual(status, 200)
            self.assertEqual(body['id'], 'init')
            self.assertEqual(body['result']['protocolVersion'], PROTOCOL)
            self.assertEqual(body['result']['capabilities'], {'tools': {}})
            self.assertEqual(body['result']['serverInfo']['version'], '1.0.0')
            self.assertNotIn('mcp-session-id', headers)
            self.assertNotIn('set-cookie', headers)

    def test_ping_id_zero_and_notifications_are_stateless(self):
        status, headers, body = rpc('ping', identifier=0)
        self.assertEqual((status, body['id'], body['result']), (200, 0, {}))
        for method in ('notifications/initialized', 'notifications/cancelled', 'unknown/notification'):
            status, headers, body = http(body={'jsonrpc': '2.0', 'method': method})
            self.assertEqual(status, 202)
            self.assertEqual(body, b'')
            self.assertNotIn('set-cookie', headers)

    def test_catalog_and_readonly_annotations(self):
        status, headers, body = rpc('tools/list')
        self.assertEqual(status, 200)
        tools = body['result']['tools']
        self.assertEqual([tool['name'] for tool in tools], ['site_info', 'list_public_pages', 'connection_help'])
        for tool in tools:
            self.assertFalse(tool['inputSchema']['additionalProperties'])
            self.assertEqual(tool['annotations'], {'readOnlyHint': True, 'destructiveHint': False, 'idempotentHint': True, 'openWorldHint': False})
        self.assertNotIn('nextCursor', body['result'])

    def test_all_public_tools_return_consistent_structured_text(self):
        cases = [('site_info', {}), ('list_public_pages', {})]
        cases.extend(('list_public_pages', {'section': section}) for section in ['all', 'about', 'help', 'agents', 'privacy'])
        cases.extend(('connection_help', {'provider': provider}) for provider in ['overview', 'gmail', 'microsoft', 'yahoo', 'imap'])
        for name, arguments in cases:
            with self.subTest(name=name, arguments=arguments):
                status, headers, body = rpc('tools/call', {'name': name, 'arguments': arguments})
                self.assertEqual(status, 200)
                result = body['result']
                self.assertFalse(result['isError'])
                self.assertEqual(json.loads(result['content'][0]['text']), result['structuredContent'])
                if name == 'site_info':
                    self.assertFalse(result['structuredContent']['mailboxAccess'])
                if name == 'list_public_pages':
                    pages = result['structuredContent']['pages']
                    self.assertEqual(result['structuredContent']['count'], len(pages))
                    self.assertTrue(all(page['url'].startswith(ORIGIN + '/') for page in pages))
                if name == 'connection_help':
                    self.assertEqual(result['structuredContent']['status'], 'guidance_only')

    def test_unknown_tools_and_finite_arguments_rejected(self):
        cases = [
            {'name': 'read_mail', 'arguments': {}},
            {'name': 'site_info', 'arguments': {'password': 'synthetic-not-a-secret'}},
            {'name': 'list_public_pages', 'arguments': {'section': '../.env'}},
            {'name': 'list_public_pages', 'arguments': {'section': None}},
            {'name': 'connection_help', 'arguments': {}},
            {'name': 'connection_help', 'arguments': {'provider': 'https://127.0.0.1'}},
            {'name': 'connection_help', 'arguments': {'provider': 'gmail', 'password': 'synthetic-not-a-secret'}},
            {'name': 'site_info', 'arguments': []},
            {'name': 'site_info', 'arguments': None}
        ]
        for params in cases:
            with self.subTest(params=params):
                self.assert_error(rpc('tools/call', params), 400, -32602)
        self.assert_error(rpc('server/discover'), 400, -32601)
        self.assert_error(rpc('resources/read', {'uri': 'file:///.env'}), 400, -32601)

    def test_parse_invalid_envelopes_and_batch_errors(self):
        for raw, code in [(b'{', -32700), (b'[]', -32600), (b'null', -32600), (b'{"jsonrpc":"1.0","method":"ping","id":1}', -32600), (b'{"jsonrpc":"2.0","method":"ping","id":null}', -32600), (b'{"jsonrpc":"2.0","method":"ping","id":true}', -32600)]:
            status, headers, content = http(raw=raw)
            self.assert_error((status, headers, json.loads(content.decode('utf-8'))), 400, code)
        self.assert_error(rpc('ping', []), 400, -32602)
        self.assert_error(rpc('initialize', {}), 400, -32602)

    def test_origin_protocol_size_and_media_limits(self):
        self.assert_error(rpc('ping', headers={'Origin': 'https://untrusted.example'}), 403, -32600)
        self.assert_error(rpc('ping', headers={'Origin': 'null'}), 403, -32600)
        self.assert_error(rpc('ping', headers={'MCP-Protocol-Version': '2026-07-28'}), 400, -32600)
        self.assert_error(rpc('ping', headers={'Content-Type': 'text/plain'}), 415, -32600)
        self.assert_error(rpc('ping', headers={'Accept': 'text/event-stream'}), 406, -32600)
        status, headers, raw = http(raw=b' ' * 16385)
        self.assert_error((status, headers, json.loads(raw.decode('utf-8'))), 413, -32600)

    def test_get_no_sse_and_options(self):
        status, headers, body = http(method='GET')
        self.assertEqual(status, 405)
        self.assertIn('POST', headers.get('allow', ''))
        self.assertTrue(headers['content-type'].startswith('application/json'))
        status, headers, body = http(method='OPTIONS', headers={'Origin': ORIGIN})
        self.assertEqual(status, 204)
        self.assertEqual(body, b'')

    def test_two_discovery_cards_and_ai_catalog_match_real_endpoint(self):
        status, headers, raw = http('/mcp/server-card', method='GET')
        self.assertEqual(status, 200)
        self.assertTrue(headers['content-type'].startswith('application/mcp-server-card+json'))
        self.assertEqual(headers.get('access-control-allow-origin'), '*')
        current = json.loads(raw.decode('utf-8'))
        self.assertEqual(current['name'], 'online.silentbot.mail/public-discovery')
        self.assertLess(len(current['description']), 100)
        self.assertEqual(current['remotes'][0]['url'], ORIGIN + '/mcp/')
        self.assertEqual(current['remotes'][0]['supportedProtocolVersions'], [PROTOCOL])
        status, headers, raw = http('/.well-known/mcp/server-card.json', method='GET')
        self.assertEqual(status, 200)
        legacy = json.loads(raw.decode('utf-8'))
        self.assertEqual(legacy['transport']['endpoint'], '/mcp/')
        self.assertEqual(legacy['protocolVersion'], PROTOCOL)
        self.assertEqual(legacy['serverInfo']['version'], current['version'])
        status, headers, raw = http('/.well-known/ai-catalog.json', method='GET')
        self.assertEqual(status, 200)
        self.assertTrue(headers['content-type'].startswith('application/ai-catalog+json'))
        discovery = json.loads(raw.decode('utf-8'))
        self.assertEqual(discovery['entries'][0]['url'], ORIGIN + '/mcp/server-card')


class PublicPageTests(unittest.TestCase):
    def assert_not_stored(self, headers):
        directives = set(value.strip().lower() for value in headers.get('cache-control', '').split(','))
        self.assertIn('no-store', directives, headers.get('cache-control'))

    def test_finite_provider_help_get_and_head_redirect_only_to_local_guides(self):
        guides = {'overview': 'before-connecting', 'gmail': 'gmail', 'microsoft': 'microsoft', 'yahoo': 'yahoo', 'imap': 'imap'}
        for provider, anchor in guides.items():
            for method in ('GET', 'HEAD'):
                with self.subTest(provider=provider, method=method):
                    status, headers, body = http('/help/provider.php?provider=' + provider, method=method)
                    self.assertEqual(status, 303)
                    self.assertEqual(headers['location'], '/help/#' + anchor)
                    self.assertEqual(headers.get('cache-control'), 'no-store')
                    self.assertNotIn('set-cookie', headers)
                    if method == 'HEAD':
                        self.assertEqual(body, b'')
        status, headers, body = http('/help/provider.php', method='GET')
        self.assertEqual((status, headers['location']), (303, '/help/#before-connecting'))

    def test_provider_help_rejects_arrays_duplicates_arbitrary_paths_and_writes(self):
        for query in ('provider=', 'provider=unknown', 'provider[]=gmail', 'provider=gmail&provider=imap', 'provider=gmail&next=https://untrusted.example', 'provider=../.env'):
            with self.subTest(query=query):
                status, headers, body = http('/help/provider.php?' + query, method='GET')
                self.assertEqual(status, 400)
                self.assertNotIn('location', headers)
                self.assertNotIn('set-cookie', headers)
                self.assertNotIn(b'untrusted.example', body)
        status, headers, body = http('/help/provider.php?provider=invalid', method='HEAD')
        self.assertEqual((status, body), (400, b''))
        for method in ('POST', 'PUT'):
            status, headers, body = http('/help/provider.php?provider=gmail', method=method, raw=b'')
            self.assertEqual(status, 405)
            self.assertEqual(headers.get('allow'), 'GET, HEAD')

    def test_five_public_documents_have_html_and_markdown_with_vary_and_security_headers(self):
        for path in ('/', '/about/', '/help/', '/agents/', '/privacy/'):
            for accept in ('text/html', 'text/markdown'):
                with self.subTest(path=path, accept=accept):
                    status, headers, body = http(path, method='GET', headers={'Accept': accept})
                    self.assertEqual(status, 200)
                    self.assertTrue(headers['content-type'].startswith(accept))
                    self.assertIn('accept', vary_tokens(headers))
                    self.assert_not_stored(headers)
                    self.assertEqual(headers.get('x-content-type-options'), 'nosniff')
                    self.assertIn("script-src 'self'", headers.get('content-security-policy', ''))
                    self.assertNotIn('set-cookie', headers)
                    self.assertGreater(len(body), 200)
                    if accept == 'text/html':
                        self.assertIn(b'<html', body.lower())
                        self.assertIn(b'<main', body.lower())
                    else:
                        self.assertTrue(body.startswith(b'# '))
                        self.assertNotIn(b'<script', body.lower())
                        self.assertIn(b'https://mail.silentbot.online/', body)

    def test_accept_preferences_wildcards_specificity_and_charset(self):
        cases = [
            ('', 'text/html'),
            ('*/*', 'text/html'),
            ('text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7', 'text/html'),
            ('text/markdown', 'text/markdown'),
            ('text/html;q=0,text/markdown;q=0.5', 'text/markdown'),
            ('text/markdown;q=0,text/*;q=1', 'text/html'),
            ('text/markdown;q=0.2,*/*;q=0.9', 'text/html'),
            ('text/*;q=0.6,text/markdown;q=0.8', 'text/markdown'),
            ('text/html;q=0.7,text/markdown;q=0.7', 'text/html'),
            ('text/markdown;charset=utf-8', 'text/markdown'),
            ('text/markdown;charset="utf-8"', 'text/markdown'),
            ('text/markdown;q=0.5;charset=utf-8', 'text/markdown'),
            ('text/markdown;charset=iso-8859-1,text/html;q=0.2', 'text/html'),
            ('text/markdown;q=1;charset=iso-8859-1,text/html;q=0.2', 'text/html'),
            ('text/markdown;charset=utf-8;q=0,text/markdown;q=1,text/html;q=0.2', 'text/html')
        ]
        for accept, representation in cases:
            with self.subTest(accept=accept):
                status, headers, body = http('/', method='GET', headers={'Accept': accept})
                self.assertEqual(status, 200)
                self.assertTrue(headers['content-type'].startswith(representation))
                self.assert_not_stored(headers)
        for accept in ('application/json', 'text/html;q=0,text/markdown;q=0', 'text/markdown;charset=iso-8859-1', 'text/markdown;q=1;charset=iso-8859-1'):
            with self.subTest(unsupported_accept=accept):
                status, headers, body = http('/', method='GET', headers={'Accept': accept})
                self.assertEqual(status, 406)
                self.assertIn('accept', vary_tokens(headers))
                self.assert_not_stored(headers)
        for accept in ('text/markdown;q=1.2', 'text/markdown;q=NaN', 'text/markdown;charset="unterminated'):
            with self.subTest(malformed_accept=accept):
                status, headers, body = http('/', method='GET', headers={'Accept': accept})
                self.assertEqual(status, 400)
                self.assert_not_stored(headers)

    def test_warm_public_pages_do_not_reuse_an_incompatible_representation(self):
        # Use the exact public URLs and ordinary requests: cache-busting query
        # strings or no-cache request headers would conceal the deployed bug.
        sequence = (
            ('warm-html', 'text/html', 200),
            ('warm-markdown', 'text/markdown', 200),
            ('unsupported-after-warming', 'application/json', 406),
            ('html-after-error', 'text/html', 200),
            ('markdown-after-html', 'text/markdown', 200),
            ('unsupported-after-switching', 'application/json', 406),
        )
        for path in ('/', '/about/', '/help/', '/agents/', '/privacy/'):
            for phase, accept, expected_status in sequence:
                with self.subTest(path=path, phase=phase, accept=accept):
                    status, headers, body = http(path, method='GET', headers={'Accept': accept})
                    self.assertEqual(status, expected_status)
                    self.assert_not_stored(headers)
                    self.assertIn('accept', vary_tokens(headers))
                    self.assertNotIn('set-cookie', headers)
                    media_type = headers.get('content-type', '').split(';', 1)[0].strip().lower()
                    if expected_status == 406:
                        self.assertEqual(media_type, 'text/plain')
                        self.assertEqual(body, b'Available public page formats are text/html and text/markdown.\n')
                    else:
                        self.assertEqual(media_type, accept)
                        if accept == 'text/html':
                            self.assertIn(b'<html', body.lower())
                            self.assertIn(b'<main', body.lower())
                        else:
                            self.assertTrue(body.startswith(b'# '))
                            self.assertNotIn(b'<script', body.lower())

    def test_root_head_and_negotiation_cannot_expose_private_or_arbitrary_files(self):
        for accept in ('text/html', 'text/markdown'):
            status, headers, body = http('/', method='HEAD', headers={'Accept': accept})
            self.assertEqual((status, body), (200, b''))
            self.assertTrue(headers['content-type'].startswith(accept))
            self.assertIn('accept', vary_tokens(headers))
            self.assert_not_stored(headers)
        for path in ('/public-page.php', '/public-page.php?page=../.env', '/public-page.php?path=/'):
            with self.subTest(blocked_path=path):
                status, headers, body = http(path, method='GET', headers={'Accept': 'text/markdown'})
                if OWNED_HTTPS and path == '/public-page.php?page=../.env':
                    # The verified Hostinger filter rejects this traversal-
                    # shaped query before PHP. No other path may substitute403.
                    self.assertIn(status, (403, 404))
                else:
                    self.assertEqual(status, 404)
                if status == 404:
                    self.assertEqual(body, b'Public page not found.\n')
        for path in ('/public-markdown/home.md', '/public-markdown/privacy.md'):
            status, headers, body = http(path, method='GET', headers={'Accept': 'text/markdown'})
            self.assertEqual(status, 403)
        status, headers, body = http('/', method='POST', raw=b'', headers={'Accept': 'text/markdown'})
        self.assertEqual(status, 405)
        self.assertEqual(headers.get('allow'), 'GET, HEAD')


if __name__ == '__main__':
    unittest.main(verbosity=2)
