# Public information, clearly bounded.

> A small, documented interface to project information and help. Mailbox operations remain outside this public layer. The mail application is not publicly available.

Canonical page: [Public information for agents](https://mail.silentbot.online/agents/).

## Public information only

This site publishes project information, availability status, and help. Agent access is limited to the same public material.

**The mail application is not publicly available.** None of the public discovery files or agent interfaces authorizes a mailbox connection, reads email, changes account settings, or sends messages.

## Browser tool registration

Each public page loads the [public browser tool script](https://mail.silentbot.online/assets/agent-tools.js?v=20261213-2). In browsers that expose the experimental WebMCP interface, that script registers three imperative public-information tools when the page loads.

Registration is feature-detected. Browsers without the interface can use the ordinary HTML pages and discovery files. The site does not claim that every browser or assistant supports WebMCP.

WebMCP is an evolving browser API. Its availability is separate from access to the remote MCP endpoint described below. A Markdown representation does not execute the page’s browser script or establish native browser tool availability.

## Visible provider-help form

The homepage includes a [visible provider-help form](https://mail.silentbot.online/#connection-guide), annotated as the declarative browser tool `show_connection_guide`. It has a labeled provider selector and a normal submit button.

The only input is `provider`: overview, gmail, microsoft, yahoo, or imap. Ordinary submission sends a GET request to https://mail.silentbot.online/help/provider.php, which redirects to a fixed public help section. This fallback works without JavaScript or native WebMCP support.

The form includes `toolname`, `tooldescription`, and `toolautosubmit` attributes for supporting browsers. These annotations do not prove that the current browser or assistant provides native WebMCP. When the browser supplies a supported agent-invoked submit event, the page can return the same public guide to that agent.

This form is separate from the three imperative and remote MCP tools listed below. It performs public navigation only; it does not accept credentials or operate a mailbox.

## Remote MCP endpoint

The public-information MCP endpoint is https://mail.silentbot.online/mcp/. It is designed for JSON-RPC requests over HTTP POST. Opening that address with a browser GET is not a protocol test; GET receives **405 Method Not Allowed**.

Use the discovery cards below for the interface description. The endpoint has no mailbox credentials, account sessions, database access, or outbound mail operations.

Endpoint availability must be checked on the published host. The information pages alone do not prove that a remote protocol client has connected successfully.

## Public tool catalog

These three tools are available through the public remote MCP interface and imperative registration in supporting browsers.

| Tool | Input | Public result |
| --- | --- | --- |
| `site_info` | Empty object | Site identity, public purpose, and application availability. |
| `list_public_pages` | Optional `section`: all, about, help, agents, or privacy. | A bounded list of the public documentation pages. |
| `connection_help` | `provider`: overview, gmail, microsoft, yahoo, or imap. | Written connection guidance and a link to the relevant help section. |

Inputs select from these documented values. The tools do not accept arbitrary URLs, message content, login credentials, or recipient addresses.

## Discovery files

- [llms.txt](https://mail.silentbot.online/llms.txt) — concise public context and canonical page links.
- [sitemap.xml](https://mail.silentbot.online/sitemap.xml) — the public HTML page inventory.
- [robots.txt](https://mail.silentbot.online/robots.txt) — crawl paths and published content-use preferences.
- [AI catalog](https://mail.silentbot.online/.well-known/ai-catalog.json) — entry point to the public discovery metadata.
- [MCP server card](https://mail.silentbot.online/mcp/server-card) — experimental discovery metadata.
- [Compatibility server card](https://mail.silentbot.online/.well-known/mcp/server-card.json) — discovery metadata for clients using that path.

Discovery formats and browser interfaces may be experimental. A server card describes the interface; it is not authentication and grants no access to private data.

## Public and private boundaries

The public catalog contains only the homepage, About, Help, this agent guide, and Privacy. Mailbox data, private account routes, credentials, backups, and application source are outside that catalog.

[robots.txt](https://mail.silentbot.online/robots.txt) publishes `Content-Signal: search=yes, ai-train=no`. Those are content-use preferences, not an access-control system. Private information requires server-side protection, independently of a crawler’s behavior.

Read [Privacy and access boundaries](https://mail.silentbot.online/privacy/) for the scope of this public information layer.

## Public resources

- [Home](https://mail.silentbot.online/)
- [About](https://mail.silentbot.online/about/)
- [Help](https://mail.silentbot.online/help/)
- [For agents](https://mail.silentbot.online/agents/)
- [Privacy](https://mail.silentbot.online/privacy/)

## Human-click public tool demonstration

The HTML Agents page includes a browser demonstration for site information, listing public pages, and listed provider guidance. Each explicit click sends a same-origin JSON-RPC request to the public MCP endpoint and shows the returned public JSON or an error. It does not take credentials, connect a mailbox, or send email. The written documentation remains available without JavaScript.
