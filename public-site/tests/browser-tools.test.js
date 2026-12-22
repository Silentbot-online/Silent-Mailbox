'use strict';
// Run with jsdom installed as test tooling (never deployed in public_html):
// SM_AGENT_JSDOM=/absolute/path/node_modules/jsdom node --test tests/browser-tools.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require(process.env.SM_AGENT_JSDOM || 'jsdom');
const root = path.resolve(__dirname, '../public_html');
const script = fs.readFileSync(path.join(root, 'assets/agent-tools.js'), 'utf8');
const catalog = JSON.parse(fs.readFileSync(path.join(root, 'mcp/public-catalog.json'), 'utf8'));
const plain = value => JSON.parse(JSON.stringify(value));

async function page(mode, rejectName, pagePath = 'agents/index.html') {
  const html = fs.readFileSync(path.join(root, pagePath), 'utf8');
  const dom = new JSDOM(html, { url: 'https://mail.silentbot.online/' + pagePath.replace(/index\.html$/, ''), runScripts: 'outside-only' });
  const { window } = dom;
  const attempts = [], registered = [], readiness = [];
  const context = {
    async registerTool(tool) {
      attempts.push(tool.name);
      if (tool.name === rejectName) throw Error('Synthetic browser policy refusal');
      registered.push(tool);
    },
    waitForToolsUntil(promise) { readiness.push(promise); }
  };
  const legacyCalls = [];
  if (mode === 'document') {
    Object.defineProperty(window.document, 'modelContext', { value: context });
    Object.defineProperty(window.navigator, 'modelContext', { value: { registerTool(tool) { legacyCalls.push(tool.name); } } });
  } else if (mode === 'legacy') {
    Object.defineProperty(window.navigator, 'modelContext', { value: context });
  }
  window.fetch = () => { throw Error('Public browser tools must not fetch'); };
  for (const field of ['localStorage', 'sessionStorage']) {
    Object.defineProperty(window, field, { get() { throw Error('Public browser tools must not read storage'); } });
  }
  const body = window.document.body;
  const nav = window.document.querySelector('nav');
  const main = window.document.querySelector('main');
  assert.ok(body && nav && main, 'Use the actual public page DOM');
  const navMarkup = nav.outerHTML;
  // Even a mistakenly added message marker on a structural root must not cause
  // the status renderer to replace the entire page with text.
  window.document.documentElement.setAttribute('data-webmcp-status-message', '');
  body.setAttribute('data-webmcp-status-message', '');
  const complete = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(Error('Browser registration did not report status')), 2000);
    window.document.addEventListener('silentmailbox:agenttools', event => { clearTimeout(timeout); resolve(plain(event.detail)); }, { once: true });
  });
  window.eval(script);
  const event = await complete;
  return { dom, window, body, nav, main, navMarkup, attempts, registered, readiness, legacyCalls, event };
}

test('embedded browser catalog matches the PHP public catalog exactly', () => {
  const embedded = script.match(/BEGIN PUBLIC CATALOG \*\/\n([\s\S]*?)\n\/\* END PUBLIC CATALOG/);
  assert.ok(embedded);
  assert.deepEqual(JSON.parse(embedded[1]), catalog);
});

test('status updates preserve actual body, navigation and main content with and without native tools', async () => {
  for (const mode of ['document', 'unavailable']) {
    const p = await page(mode);
    try {
      assert.equal(p.window.document.body, p.body);
      assert.equal(p.window.document.querySelector('nav'), p.nav);
      assert.equal(p.window.document.querySelector('main'), p.main);
      assert.equal(p.nav.outerHTML, p.navMarkup);
      assert.ok(p.main.isConnected);
      assert.ok(p.window.document.querySelectorAll('a').length > 5);
      const message = [...p.window.document.querySelectorAll('[data-webmcp-status-message]')].find(element => element !== p.body && element !== p.window.document.documentElement);
      assert.ok(message && message.textContent.length > 20);
      assert.equal(p.event.status, mode === 'document' ? 'registered' : 'unavailable');
    } finally { p.dom.window.close(); }
  }
});

test('document API takes precedence, registers three read-only tools and exposes one readiness promise', async () => {
  const p = await page('document');
  try {
    assert.deepEqual(p.attempts, ['site_info', 'list_public_pages', 'connection_help']);
    assert.deepEqual(p.legacyCalls, []);
    assert.equal(p.readiness.length, 1);
    await p.readiness[0];
    for (const tool of p.registered) {
      assert.deepEqual(plain(tool.annotations), { readOnlyHint: true, untrustedContentHint: false, consequentialHint: false });
      assert.equal(tool.inputSchema.additionalProperties, false);
    }
    p.window.eval(script);
    assert.equal(p.attempts.length, 3, 'A duplicate script load must not register duplicate tools');
  } finally { p.dom.window.close(); }
});

test('legacy API fallback works and one refused registration does not erase the page', async () => {
  const fallback = await page('legacy');
  try { assert.equal(fallback.registered.length, 3); assert.equal(fallback.event.status, 'registered'); }
  finally { fallback.dom.window.close(); }
  const partial = await page('document', 'connection_help');
  try {
    assert.equal(partial.event.status, 'partial');
    assert.deepEqual(partial.event.tools, ['site_info', 'list_public_pages']);
    assert.equal(partial.window.document.body, partial.body);
    assert.equal(partial.window.document.querySelector('nav'), partial.nav);
  } finally { partial.dom.window.close(); }
});

test('browser executions return fixed plain JSON, finite guidance and no remote-MCP envelope', async () => {
  const p = await page('document');
  try {
    const tools = Object.fromEntries(p.registered.map(tool => [tool.name, tool]));
    const info = await tools.site_info.execute({});
    assert.deepEqual(plain(info), catalog.siteInfo);
    assert.equal(info.mailboxAccess, false);
    assert.equal(info.content, undefined);
    info.name = 'Changed by caller';
    assert.equal((await tools.site_info.execute({})).name, 'Silent MailBox');
    const all = await tools.list_public_pages.execute({});
    assert.equal(all.count, 5);
    assert.deepEqual(plain(all.pages), catalog.pages);
    for (const section of ['about', 'help', 'agents', 'privacy']) {
      const result = await tools.list_public_pages.execute({ section });
      assert.equal(result.count, 1);
      assert.equal(result.pages[0].section, section);
    }
    for (const provider of ['overview', 'gmail', 'microsoft', 'yahoo', 'imap']) {
      const result = await tools.connection_help.execute({ provider });
      assert.deepEqual(plain(result), catalog.connectionGuides[provider]);
    }
  } finally { p.dom.window.close(); }
});

test('browser inputs reject secrets, addresses, arbitrary fields, invalid shapes and cancellation', async () => {
  const p = await page('document');
  try {
    const tools = Object.fromEntries(p.registered.map(tool => [tool.name, tool]));
    for (const input of [null, [], 'text', { password: 'synthetic' }]) {
      await assert.rejects(tools.site_info.execute(input));
    }
    await assert.rejects(tools.list_public_pages.execute({ section: '../.env' }));
    await assert.rejects(tools.list_public_pages.execute({ section: null }));
    await assert.rejects(tools.connection_help.execute({}));
    await assert.rejects(tools.connection_help.execute({ provider: 'https://127.0.0.1' }));
    await assert.rejects(tools.connection_help.execute({ provider: 'gmail', token: 'synthetic' }));
    await assert.rejects(tools.connection_help.execute(Object.create({ provider: 'gmail' })));
    await assert.rejects(tools.site_info.execute({}, { signal: { aborted: true } }), { name: 'AbortError' });
  } finally { p.dom.window.close(); }
});

test('visible guide form retains the real GET fallback for human and unsupported agent submits', async () => {
  const p = await page('unavailable', undefined, 'index.html');
  try {
    const form = p.window.document.getElementById('public-connection-help');
    const select = p.window.document.getElementById('public-provider');
    const output = p.window.document.getElementById('public-connection-result');
    assert.equal(form.method, 'get');
    assert.equal(form.action, 'https://mail.silentbot.online/help/provider.php');
    assert.equal(form.getAttribute('toolname'), 'show_connection_guide');
    assert.ok(form.hasAttribute('toolautosubmit'));
    assert.equal(select.form, form);
    assert.deepEqual([...select.options].map(option => option.value), ['overview', 'gmail', 'microsoft', 'yahoo', 'imap']);
    const initial = output.textContent;
    for (const agentInvoked of [false, true]) {
      const event = new p.window.SubmitEvent('submit', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'agentInvoked', { value: agentInvoked });
      assert.equal(form.dispatchEvent(event), true);
      assert.equal(event.defaultPrevented, false);
    }
    assert.equal(output.textContent, initial);
  } finally { p.dom.window.close(); }
});

test('supported declarative submissions synchronously respond after cancellation with immutable finite guides', async () => {
  for (const mode of ['document', 'unavailable']) {
    const p = await page(mode, undefined, 'index.html');
    try {
      const form = p.window.document.getElementById('public-connection-help');
      const select = p.window.document.getElementById('public-provider');
      const output = p.window.document.getElementById('public-connection-result');
      for (const provider of ['overview', 'gmail', 'microsoft', 'yahoo', 'imap']) {
        select.value = provider;
        let response, calls = 0, dispatchReturned = false;
        const event = new p.window.SubmitEvent('submit', { bubbles: true, cancelable: true });
        Object.defineProperties(event, {
          agentInvoked: { value: true },
          respondWith: { value(promise) {
            assert.equal(event.defaultPrevented, true, 'Cancellation must precede respondWith');
            assert.equal(dispatchReturned, false, 'The response must be registered synchronously');
            calls++;
            response = promise;
          } }
        });
        assert.equal(form.dispatchEvent(event), false);
        dispatchReturned = true;
        assert.equal(calls, 1);
        const guide = await response;
        assert.deepEqual(plain(guide), catalog.connectionGuides[provider]);
        assert.ok(Object.isFrozen(guide) && Object.isFrozen(guide.steps));
        assert.throws(() => { guide.title = 'Caller mutation'; }, { name: 'TypeError' });
        assert.ok(output.textContent.includes(guide.title));
        assert.ok(output.textContent.includes(guide.url));
        assert.equal(output.children.length, 0, 'Visible public data must be rendered as text');
      }
      assert.equal(p.window.document.body, p.body);
      assert.equal(p.window.document.querySelector('nav'), p.nav);
      assert.equal(p.nav.outerHTML, p.navMarkup);
      assert.equal(p.window.document.querySelector('main'), p.main);
    } finally { p.dom.window.close(); }
  }
});

test('declarative guide handler rejects a tampered option without reflecting input or damaging the page', async () => {
  const p = await page('unavailable', undefined, 'index.html');
  try {
    const form = p.window.document.getElementById('public-connection-help');
    const select = p.window.document.getElementById('public-provider');
    const output = p.window.document.getElementById('public-connection-result');
    const unsafe = 'https://untrusted.example/<img src=x onerror=alert(1)>';
    select.add(new p.window.Option('Tampered option', unsafe));
    select.value = unsafe;
    let response;
    const event = new p.window.SubmitEvent('submit', { bubbles: true, cancelable: true });
    Object.defineProperties(event, { agentInvoked: { value: true }, respondWith: { value(promise) { response = promise; } } });
    form.dispatchEvent(event);
    assert.equal(event.defaultPrevented, true);
    assert.equal((await response).status, 'invalid_provider');
    assert.ok(!output.textContent.includes(unsafe));
    assert.equal(output.children.length, 0);
    assert.equal(p.window.document.body, p.body);
    assert.equal(p.window.document.querySelector('nav'), p.nav);
  } finally { p.dom.window.close(); }
});
