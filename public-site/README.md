# Silent MailBox — public discovery site

Official site: https://mail.silentbot.online/

This directory preserves the reviewed public discovery candidate v1.1.1 (2026-12-13). It is separate from the original static mailbox demo at the repository root. This is public documentation, not the private Node mailbox client, an identity provider, or a running mail server. It provides five public pages, HTML/Markdown representations, discovery metadata, provider help, and three read-only public tools via PHP MCP 2025-11-25 and supported WebMCP browsers. It never receives credentials, reads a mailbox, accesses the database, or sends mail.

Only `public_html/` contains publishable site assets. The exact 25 files are checked against `public-manifest.json`. The original archive is preserved separately, not committed. No historical incident evidence, backups, private configuration, or deployment automation is included here. The exact live source and safe production rollback remain separate release gates. Do not copy this directory directly over the live site.

## Local validation
Requires PHP 8.1+, Python 3.8+, Node.js 22+.

```sh
python3 tests/check_manifest.py
python3 tests/test_public_content.py
find public_html tests -type f -name '*.php' -exec php -l {} \;
npm ci --ignore-scripts
npm test
php -S 127.0.0.1:8765 -t public_html tests/router.php
```

In another shell, run:
```sh
python3 tests/test_mcp.py http://127.0.0.1:8765
SM_AGENT_DEMO_LOOPBACK=http://127.0.0.1:8765 node --test tests/agent-demo.test.js
```
Stop the loopback server when finished. The local router is not intended for production use. The Agents page has an explicit human-click demonstration that calls the same-origin public MCP endpoint, displays real JSON or an error, and never accepts credentials. The loopback integration test exercises the browser click handlers against PHP. The DOM tests simulate browser APIs; they are not proof of native WebMCP support. CI tests against loopback only and never deploys.

Actual provider authentication, SMTP/IMAP, user accounts, and full mailbox functionality remain unreleased and are not implemented by this public source.
