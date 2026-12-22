'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require(process.env.SM_AGENT_JSDOM || 'jsdom');
const root = path.join(__dirname, '../public_html');
const source = fs.readFileSync(path.join(root, 'assets/agent-demo.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'agents/index.html'), 'utf8');
const protocolVersion = '2025-11-25';
function page(handler) {
  const dom = new JSDOM(html, { url: 'https://mail.silentbot.online/agents/', runScripts: 'outside-only' });
  const win = dom.window, calls = [];
  win.AbortController = AbortController;
  win.fetch = async (url, opts) => {
    const request = JSON.parse(opts.body);
    calls.push({ url, opts, request });
    return handler(request, opts);
  };
  win.eval(source);
  const byId = id => win.document.getElementById(id);
  const click = async id => {
    byId(id).click();
    for (let i = 0; byId(id).disabled && i < 200; i++) await new Promise(r => setTimeout(r, 10));
    assert.equal(byId(id).disabled, false);
  };
  return { dom, calls, byId, click };
}
function stubResponse(request) {
  if (request.id === undefined) return new Response(null, { status: 202 });
  const { method, id, params } = request;
  let result;
  if (method === 'initialize') result = { protocolVersion };
  else if (params.name === 'site_info') result = { isError: false, structuredContent: { scope: 'public_information_only', mailboxAccess: false, title: '<img src=x onerror=alert(1)>' } };
  else if (params.name === 'list_public_pages') result = { isError: false, structuredContent: { pages: [], count: 0 } };
  else result = { isError: false, structuredContent: { provider: params.arguments.provider, status: 'guidance_only', steps: ['Public test guidance'] } };
  return Response.json({ jsonrpc: '2.0', id, result });
}
test('loads without network, executes finite read-only requests on clicks and escapes output', async t => {
  const p = page(stubResponse);
  t.after(() => p.dom.window.close());
  assert.equal(p.calls.length, 0);
  await p.click('demo-site');
  assert.equal(p.calls.length, 3);
  assert.deepEqual(p.calls.map(x => x.request.method), ['initialize','notifications/initialized','tools/call']);
  assert.deepEqual(p.calls[2].request.params, { name: 'site_info', arguments: {} });
  assert.equal(p.byId('demo-output').hidden, false);
  assert.match(p.byId('demo-output').textContent, /<img/);
  assert.equal(p.byId('demo-output').querySelector('img'), null);
  await p.click('demo-pages');
  assert.deepEqual(p.calls[5].request.params, { name: 'list_public_pages', arguments: { section: 'all' } });
  p.byId('demo-provider').value = 'gmail';
  await p.click('demo-guide');
  assert.deepEqual(p.calls[8].request.params, { name: 'connection_help', arguments: { provider: 'gmail' } });
  assert.match(p.byId('demo-output').textContent, /guidance_only/);
  for (const call of p.calls) {
    assert.equal(call.url, '/mcp/');
    assert.equal(call.opts.credentials, 'omit');
    assert.equal(call.opts.redirect, 'error');
    assert.equal(call.opts.method, 'POST');
  }
});
test('server failures and tampered provider show errors instead of invented output', async t => {
  const p = page(() => { throw new Error('Synthetic network failure'); });
  t.after(() => p.dom.window.close());
  p.byId('demo-provider').value = 'not-allowed';
  await p.click('demo-guide');
  assert.equal(p.calls.length, 0);
  assert.match(p.byId('demo-status').textContent, /listed public providers/);
  await p.click('demo-site');
  assert.equal(p.calls.length, 1);
  assert.match(p.byId('demo-status').textContent, /No result was received/);
  assert.equal(p.byId('demo-output').hidden, true);
  assert.equal(p.byId('demo-output').textContent, '');
});
test('rejects unexpected private-scope tool result and restores controls', async t => {
  const p = page(req => req.method === 'tools/call' ? Response.json({ jsonrpc: '2.0', id: req.id, result: { isError: false, structuredContent: { mailboxAccess: true } } }) : stubResponse(req));
  t.after(() => p.dom.window.close());
  await p.click('demo-site');
  assert.match(p.byId('demo-status').textContent, /No result was received/);
  assert.equal(p.byId('demo-output').hidden, true);
});
test('real loopback PHP MCP replies through browser click workflow', { skip: !process.env.SM_AGENT_DEMO_LOOPBACK }, async t => {
  const base = new URL(process.env.SM_AGENT_DEMO_LOOPBACK);
  assert.equal(base.hostname, '127.0.0.1');
  assert.equal(base.protocol, 'http:');
  const p = page((req, opts) => fetch(new URL('/mcp/', base), { ...opts, headers: { ...opts.headers, Origin: 'https://mail.silentbot.online' } }));
  t.after(() => p.dom.window.close());
  for (const [id, marker] of [['demo-site','public_information_only'],['demo-pages','Privacy'],['demo-guide','guidance_only']]) {
    await p.click(id);
    assert.match(p.byId('demo-status').textContent, /responded successfully/);
    assert.ok(p.byId('demo-output').textContent.includes(marker));
  }
  assert.equal(p.calls.length, 9);
});
