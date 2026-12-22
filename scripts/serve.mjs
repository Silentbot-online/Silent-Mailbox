import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
const assets = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['index.html', 'text/html; charset=utf-8']],
  ['/app.js', ['app.js', 'application/javascript; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
]);
const headers = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; connect-src 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};
export function createPreviewServer() {
  return createServer(async (req, res) => {
    if (!['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(405, { ...headers, Allow: 'GET, HEAD' }); return res.end();
    }
    const asset = assets.get(req.url?.split('?')[0]);
    if (!asset) { res.writeHead(404, headers); return res.end('Not found'); }
    try {
      const bytes = await readFile(new URL('../dist/' + asset[0], import.meta.url));
      res.writeHead(200, { ...headers, 'Content-Type': asset[1], 'Content-Length': bytes.length });
      return res.end(req.method === 'HEAD' ? undefined : bytes);
    } catch {
      res.writeHead(503, headers); return res.end('Run npm run build first');
    }
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createPreviewServer().listen(Number(process.env.PORT || 3000), '127.0.0.1', () => console.log('Demo preview listening on loopback'));
}
