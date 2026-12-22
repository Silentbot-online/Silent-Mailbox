# Keep public information public.

> The public website explains the project. Private mailbox information is outside its pages and discovery interfaces. The mail application is not publicly available.

Canonical page: [Privacy and access boundaries](https://mail.silentbot.online/privacy/).

## Scope of this page

This page describes the public information layer at https://mail.silentbot.online/. The mail application is not publicly available.

Before account and mailbox services are launched, their operational privacy terms, data-handling details, and support routes need to be published separately. This page does not present those future terms as already in effect.

## What these pages contain

The public pages contain project descriptions, current availability information, help, and agent-interface documentation. They contain no sign-in, mailbox-connection, or credential-submission forms.

This information layer includes no advertising or analytics scripts. Ordinary hosting infrastructure can still process web requests and maintain access logs; these pages do not specify that infrastructure’s retention schedule.

## Mailbox and account boundaries

Mailbox messages, drafts, attachments, account details, passwords, and provider tokens do not belong in public pages, search indexes, sitemaps, or agent discovery responses.

The public browser tools and MCP interface are limited to fixed project information and help. They do not access account sessions, a mailbox database, or provider mail APIs.

Private application access must be enforced by authentication and server configuration. Crawl directives do not provide that protection.

## Crawlers and content-use preferences

The site’s [robots.txt](https://mail.silentbot.online/robots.txt) publishes `search=yes, ai-train=no` and identifies private application paths as excluded from crawling. Its [sitemap](https://mail.silentbot.online/sitemap.xml) contains the public HTML pages only.

These signals express the site’s preferences. They do not guarantee how an external crawler or service will behave, and they do not make private content safe to publish.

## Handling credentials

Do not put passwords, provider tokens, mailbox exports, or recovery links into public forms, URLs, or agent-tool input. The public tools documented on this site have no need for that information.

Use your mail provider’s official service to manage an existing mailbox. See [account-access guidance](https://mail.silentbot.online/help/#account-access) for the current Silent MailBox status.

## Public resources

- [Home](https://mail.silentbot.online/)
- [About](https://mail.silentbot.online/about/)
- [Help](https://mail.silentbot.online/help/)
- [For agents](https://mail.silentbot.online/agents/)
- [Privacy](https://mail.silentbot.online/privacy/)
- [llms.txt](https://mail.silentbot.online/llms.txt)
- [Sitemap](https://mail.silentbot.online/sitemap.xml)
