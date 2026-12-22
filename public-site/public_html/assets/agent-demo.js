'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const buttons = ['demo-site', 'demo-pages', 'demo-guide'].map($);
  const provider = $('demo-provider');
  const status = $('demo-status');
  const output = $('demo-output');
  if (buttons.some(button => !button) || !provider || !status || !output || typeof window.fetch !== 'function' || typeof window.AbortController !== 'function') return;
  const protocolVersion = '2025-11-25';
  const providers = new Set(['overview', 'gmail', 'microsoft', 'yahoo', 'imap']);
  const endpoint = '/mcp/';
  let busy = false;
  const selectable = () => buttons.forEach(button => { button.disabled = busy; });
  async function rpc(method, params, id, signal) {
    const body = { jsonrpc: '2.0', method, ...(params ? { params } : {}), ...(id === undefined ? {} : { id }) };
    const response = await window.fetch(endpoint, {
      method: 'POST', credentials: 'omit', redirect: 'error', cache: 'no-store', signal,
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'MCP-Protocol-Version': protocolVersion },
      body: JSON.stringify(body)
    });
    if (id === undefined) {
      if (response.status !== 202) throw new Error('Notification not accepted');
      return;
    }
    if (!response.ok || !/^application\/json(?:;|$)/i.test(response.headers.get('content-type') || '')) throw new Error('Unexpected HTTP response');
    const text = await response.text();
    if (text.length > 65536) throw new Error('Response limit exceeded');
    const data = JSON.parse(text);
    if (!data || data.jsonrpc !== '2.0' || data.id !== id || data.error || !data.result) throw new Error('Invalid JSON-RPC response');
    return data.result;
  }
  function valid(name, result, choice) {
    const data = result.structuredContent;
    if (result.isError !== false || !data || Array.isArray(data) || typeof data !== 'object') return false;
    if (name === 'site_info') return data.scope === 'public_information_only' && data.mailboxAccess === false;
    if (name === 'list_public_pages') return Array.isArray(data.pages) && data.pages.length <= 5 && data.count === data.pages.length;
    return data.provider === choice && data.status === 'guidance_only' && Array.isArray(data.steps);
  }
  async function run(name) {
    if (busy) return;
    const choice = provider.value;
    if (name === 'connection_help' && !providers.has(choice)) {
      status.textContent = 'Choose one of the listed public providers.';
      output.textContent = '';
      output.hidden = true;
      return;
    }
    const args = name === 'site_info' ? {} : name === 'list_public_pages' ? { section: 'all' } : { provider: choice };
    busy = true;
    selectable();
    status.textContent = 'Contacting the public server…';
    output.textContent = '';
    output.hidden = true;
    const controller = new window.AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 10000);
    try {
      const initial = await rpc('initialize', { protocolVersion, capabilities: {}, clientInfo: { name: 'Silent MailBox public demo', version: '1.0.0' } }, 1, controller.signal);
      if (initial.protocolVersion !== protocolVersion) throw new Error('Protocol version mismatch');
      await rpc('notifications/initialized', undefined, undefined, controller.signal);
      const result = await rpc('tools/call', { name, arguments: args }, 2, controller.signal);
      if (!valid(name, result, choice)) throw new Error('Invalid public tool result');
      output.textContent = JSON.stringify(result.structuredContent, null, 2);
      output.hidden = false;
      status.textContent = 'Public server responded successfully. No mailbox was accessed.';
    } catch {
      status.textContent = 'Public server unavailable or returned an unexpected response. No result was received; use the documentation or try again later.';
    } finally {
      window.clearTimeout(timeout);
      busy = false;
      selectable();
    }
  }
  buttons[0].addEventListener('click', () => run('site_info'));
  buttons[1].addEventListener('click', () => run('list_public_pages'));
  buttons[2].addEventListener('click', () => run('connection_help'));
  selectable();
  status.textContent = 'Choose a read-only request to check the real public server.';
})();
