# Silent Mailbox

An accessible, responsive mailbox dashboard built with plain HTML, CSS and JavaScript. It is a static, no-dependency starter designed for Hostinger shared hosting.

## Local workflow

Requires Node.js 20+.

```bash
npm test
npm run build
npm start
```

The deployable output is `dist/`. It contains no credentials and no server-side mailbox connection.

## Production deployment

1. Run `npm test && npm run build`.
2. Upload the contents of `dist/` (not the `dist` directory itself) to the target Hostinger website's `public_html`.
3. Confirm the target domain serves the `Silent Mailbox` title over HTTPS.
4. Retain the provided `.htaccess` headers when the target uses Apache/LiteSpeed.

### Connecting real mail

The current release is a safe UI shell with local demo data. Do not put IMAP, SMTP, or Hostinger Mail passwords in frontend JavaScript. A real mailbox requires a server-side API with authenticated sessions, encrypted credential storage, CSRF protection, rate limiting, audit logs, and a mail-provider integration. Add those only after choosing the provider and data-retention policy.

## Security baseline

- No secrets committed or served to the browser
- HTML-escape message data before reader rendering
- Content/security headers for Apache/LiteSpeed hosting
- CI tests and deterministic static build

## Release checklist

- [ ] Verify the target Hostinger domain and current content owner
- [ ] Build and deploy `dist/`
- [ ] Confirm HTTPS redirect and real page content
- [ ] Test keyboard navigation, search, folder switching, compose dialog, and responsive layout
- [ ] Configure server-side mail integration before handling real email
