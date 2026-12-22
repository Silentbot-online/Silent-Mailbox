/* Public discovery tools only. No network, mailbox, account, or storage access. */
(() => {
  'use strict';
  const CATALOG = /* BEGIN PUBLIC CATALOG */
{"version":"1.0.0","protocolVersion":"2025-11-25","serverInfo":{"name":"silent-mailbox-public-discovery","version":"1.0.0"},"origin":"https://mail.silentbot.online","siteInfo":{"name":"Silent MailBox","description":"Public site information and mailbox setup guidance.","url":"https://mail.silentbot.online/","agentLayerVersion":"1.0.0","scope":"public_information_only","mailboxAccess":false,"mailClientStatus":"not_available_on_this_public_layer","documentationUrl":"https://mail.silentbot.online/agents/"},"pages":[{"section":"home","title":"Silent MailBox","url":"https://mail.silentbot.online/","description":"Public overview and current availability."},{"section":"about","title":"About Silent MailBox","url":"https://mail.silentbot.online/about/","description":"Product purpose and one-mailbox-per-user model."},{"section":"help","title":"Help and connection guidance","url":"https://mail.silentbot.online/help/","description":"Provider setup information and account-access boundaries."},{"section":"agents","title":"Public agent tools","url":"https://mail.silentbot.online/agents/","description":"Browser tools, the public MCP endpoint, and discovery metadata."},{"section":"privacy","title":"Privacy and public/private boundaries","url":"https://mail.silentbot.online/privacy/","description":"What this public site and its agent tools can access."}],"connectionGuides":{"overview":{"provider":"overview","title":"Before connecting a mailbox","url":"https://mail.silentbot.online/help/#before-connecting","status":"guidance_only","steps":["The public information site cannot connect, read, or send from a mailbox.","Use only a mailbox you own and a separately configured mail-client deployment.","Check the provider consent screen and the application callback URL before authorizing access.","Keep mailbox passwords, app passwords, recovery codes, and OAuth tokens out of public forms and agent-tool arguments."]},"gmail":{"provider":"gmail","title":"Gmail connection guidance","url":"https://mail.silentbot.online/help/#gmail","status":"guidance_only","steps":["A separately deployed mail client needs an owner-configured Google OAuth application and exact HTTPS callback URL.","Start authorization from that authenticated mail client and review Google's account and permission screens.","This public tool does not initiate OAuth, receive a Google password, or access Gmail."]},"microsoft":{"provider":"microsoft","title":"Microsoft mail connection guidance","url":"https://mail.silentbot.online/help/#microsoft","status":"guidance_only","steps":["A separately deployed mail client needs a configured Microsoft application, permitted account type, and exact HTTPS callback URL.","Start authorization from the authenticated mail client and review the Microsoft permission screen.","This public tool does not initiate OAuth or access Outlook, Hotmail, or a Microsoft 365 mailbox."]},"yahoo":{"provider":"yahoo","title":"Yahoo Mail connection guidance","url":"https://mail.silentbot.online/help/#yahoo","status":"guidance_only","steps":["Yahoo mail access requires the appropriate application configuration and provider approval.","Confirm that the separately deployed mail client is enabled for your mailbox before starting provider authorization.","This public tool does not accept credentials or initiate a Yahoo connection."]},"imap":{"provider":"imap","title":"IMAP and SMTP connection guidance","url":"https://mail.silentbot.online/help/#imap","status":"guidance_only","steps":["Use only an administrator-approved provider preset in a separately deployed, authenticated mail client.","Confirm the provider's TLS or mandatory STARTTLS settings and whether it requires an app password.","Do not submit a server address, password, or message to this public tool; it cannot test credentials or connect to a mail server."]}},"tools":[{"name":"site_info","title":"Public site information","description":"Return public Silent MailBox information and the limits of this public layer.","inputSchema":{"type":"object","properties":{},"additionalProperties":false},"outputSchema":{"type":"object","required":["name","url","scope","mailboxAccess"],"properties":{"name":{"type":"string"},"url":{"type":"string"},"scope":{"const":"public_information_only"},"mailboxAccess":{"const":false}}},"annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":false}},{"name":"list_public_pages","title":"List public pages","description":"List the fixed public page catalog, optionally selecting one public section.","inputSchema":{"type":"object","properties":{"section":{"type":"string","enum":["all","about","help","agents","privacy"]}},"additionalProperties":false},"outputSchema":{"type":"object","required":["pages","count"],"properties":{"pages":{"type":"array","items":{"type":"object","required":["section","title","url","description"],"properties":{"section":{"type":"string"},"title":{"type":"string"},"url":{"type":"string"},"description":{"type":"string"}},"additionalProperties":false}},"count":{"type":"integer","minimum":0,"maximum":5}},"additionalProperties":false},"annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":false}},{"name":"connection_help","title":"Mailbox connection guidance","description":"Explain setup requirements for a named provider. This never connects a mailbox.","inputSchema":{"type":"object","properties":{"provider":{"type":"string","enum":["overview","gmail","microsoft","yahoo","imap"]}},"required":["provider"],"additionalProperties":false},"outputSchema":{"type":"object","required":["provider","title","url","status","steps"],"properties":{"provider":{"type":"string"},"title":{"type":"string"},"url":{"type":"string"},"status":{"const":"guidance_only"},"steps":{"type":"array","items":{"type":"string"}}},"additionalProperties":false},"annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":false}}]}
/* END PUBLIC CATALOG */;
  const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
  const clone = value => JSON.parse(JSON.stringify(value));
  const names = ['site_info', 'list_public_pages', 'connection_help'];
  const browserAnnotations = Object.freeze({ readOnlyHint: true, untrustedContentHint: false, consequentialHint: false });

  function checkedArguments(name, input) {
    const args = input === undefined ? {} : input;
    if (!args || typeof args !== 'object' || Array.isArray(args)) throw new TypeError('Tool arguments must be an object.');
    const allowed = name === 'site_info' ? [] : name === 'list_public_pages' ? ['section'] : ['provider'];
    const keys = Reflect.ownKeys(args);
    if (keys.some(key => typeof key !== 'string' || !allowed.includes(key) || Object.getOwnPropertyDescriptor(args, key).get || Object.getOwnPropertyDescriptor(args, key).set)) {
      throw new TypeError('Only the documented public arguments are accepted.');
    }
    if (name === 'list_public_pages' && own(args, 'section') && !['all', 'about', 'help', 'agents', 'privacy'].includes(args.section)) {
      throw new TypeError('Choose a supported public page section.');
    }
    if (name === 'connection_help' && (!own(args, 'provider') || !['overview', 'gmail', 'microsoft', 'yahoo', 'imap'].includes(args.provider))) {
      throw new TypeError('Choose a supported provider for public guidance.');
    }
    return args;
  }

  function result(name, input) {
    const args = checkedArguments(name, input);
    if (name === 'site_info') return clone(CATALOG.siteInfo);
    if (name === 'list_public_pages') {
      const section = own(args, 'section') ? args.section : 'all';
      const pages = CATALOG.pages.filter(page => section === 'all' || page.section === section);
      return { pages: clone(pages), count: pages.length };
    }
    return clone(CATALOG.connectionGuides[args.provider]);
  }

  function report(status, registered) {
    if (document.documentElement) document.documentElement.dataset.webmcpStatus = status;
    const message = status === 'registered'
      ? 'Three imperative public browser tools are available in this browser.'
      : status === 'unavailable'
        ? 'This browser does not expose the imperative WebMCP tool API. Public pages and the MCP endpoint remain available.'
        : 'Browser tool registration did not complete. Public pages and the MCP endpoint remain available.';
    document.querySelectorAll('[data-webmcp-status-message]').forEach(element => {
      if (element !== document.documentElement && element !== document.body) element.textContent = message;
    });
    document.dispatchEvent(new CustomEvent('silentmailbox:agenttools', {
      detail: { status, tools: registered.slice(), version: CATALOG.version }
    }));
  }

  function wirePublicGuideForm() {
    const form = document.getElementById('public-connection-help');
    const select = document.getElementById('public-provider');
    const output = document.getElementById('public-connection-result');
    if (!form || !select || !output || select.form !== form) return;
    form.addEventListener('submit', event => {
      // Ordinary submits and browsers without this experimental event follow
      // the real GET action. Only a supported agent invocation is intercepted.
      if (event.agentInvoked !== true || typeof event.respondWith !== 'function') return;
      event.preventDefault();
      let guide;
      if (own(CATALOG.connectionGuides, select.value)) {
        guide = clone(CATALOG.connectionGuides[select.value]);
        Object.freeze(guide.steps);
        Object.freeze(guide);
        output.textContent = guide.title + ': ' + guide.steps.join(' ') + ' Read more: ' + guide.url;
      } else {
        guide = Object.freeze({ status: 'invalid_provider', message: 'Choose one of the documented public provider guides.' });
        output.textContent = guide.message;
      }
      // The response is registered synchronously, after cancellation, as the
      // browser contract requires. No request, credential or storage access.
      event.respondWith(Promise.resolve(guide));
    });
  }

  async function register() {
    let context;
    try {
      if (document.modelContext && typeof document.modelContext.registerTool === 'function') context = document.modelContext;
      else if (typeof navigator !== 'undefined' && navigator.modelContext && typeof navigator.modelContext.registerTool === 'function') context = navigator.modelContext;
    } catch { report('unavailable', []); return; }
    if (!context) { report('unavailable', []); return; }
    const registration = Promise.allSettled(CATALOG.tools.map(async definition => {
        await context.registerTool({
          name: definition.name,
          title: definition.title,
          description: definition.description,
          inputSchema: clone(definition.inputSchema),
          outputSchema: clone(definition.outputSchema),
          annotations: { ...browserAnnotations },
          execute: async (input, executionContext = {}) => {
            if (executionContext.signal && executionContext.signal.aborted) throw new DOMException('Tool execution was cancelled.', 'AbortError');
            return result(definition.name, input);
          }
        });
        return definition.name;
    }));
    if (typeof context.waitForToolsUntil === 'function') {
      try { context.waitForToolsUntil(registration); } catch { /* Optional browser readiness integration. */ }
    }
    const outcomes = await registration;
    const registered = outcomes.filter(outcome => outcome.status === 'fulfilled').map(outcome => outcome.value);
    report(registered.length === names.length ? 'registered' : registered.length ? 'partial' : 'failed', registered);
  }

  if (document.documentElement && document.documentElement.dataset.silentMailboxToolsInitialized === 'true') return;
  if (document.documentElement) document.documentElement.dataset.silentMailboxToolsInitialized = 'true';
  wirePublicGuideForm();
  register();
})();
