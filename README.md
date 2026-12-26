# Silent Mailbox

[Official Silent MailBox website](https://mail.silentbot.online/)

This repository is a **static, local demonstration** of a mailbox interface. The official site provides public product information; this repository is not its verified deployed source and does not represent an operational public mailbox, a mail server, or a production release.

The demo includes folder selection, search, stars, message reading, theme switching and simulated composition. All sample addresses are fictional; simulated sending changes only the current page's in-memory data. Reloading resets the demo. Never enter real mail, credentials or personal details.

## Local workflow

Requires Node.js 20+ (CI targets Node 22 and 24).

```bash
npm ci --ignore-scripts
npm run build
npm test
npm start
```

Open http://127.0.0.1:3000 in a browser. The preview serves only the three generated assets in `dist/` and denies undeclared routes and methods. No registry dependencies or credentials are needed.

## Deployment boundary

The generated output is a demo static preview, not a live mail application. Only display the demo on a separately approved staging/preview domain; do not replace the existing official website with it. Use HTTPS and equivalent security headers to the local preview when hosting a static preview. The CI workflow checks build and HTTP behavior; it does not deploy.

## Real mailbox roadmap (not implemented)

A production mailbox requires a separately verified server-side API with authenticated sessions, per-user mailbox authorization, encrypted credentials or OAuth tokens, CSRF protection, rate limiting, audit logging, mail-provider consent, backup and restore. Gmail, Outlook, Yahoo, AOL, webmail and SMTP connections are not available in this starter. No credentials should ever appear in frontend assets or Git history.

## Release checklist

- [x] Restore static source entry points and deterministic build commands.
- [x] Provide automated static build and local HTTP checks.
- [ ] Verify CI run and review the patch.
- [ ] Validate separate staging target and responsive/keyboard behavior.
- [ ] Implement and verify actual backend and authenticated mail flows separately.
- [ ] Verify production source identity, backup, restore and deployment approval.
