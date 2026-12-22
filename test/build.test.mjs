import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createPreviewServer } from '../scripts/serve.mjs';
test('build copies exact source assets and labels demo limitations', async () => {
  for (const file of ['index.html', 'app.js', 'styles.css']) {
    assert.deepEqual(await readFile(new URL('../dist/' + file, import.meta.url)), await readFile(new URL('../' + file, import.meta.url)));
  }
  const html = await readFile(new URL('../dist/index.html', import.meta.url), 'utf8');
  assert.match(html, /src="app\.js"/);
  assert.match(html, /href="styles\.css"/);
  assert.match(html, /Demo only · no mail connection/);
  assert.match(html, /Simulate sending/);
  execFileSync(process.execPath, ['--check', new URL('../dist/app.js', import.meta.url).pathname]);
});
test('preview serves page and assets with correct security headers; denies server files and mail API', async (t) => {
  const server = createPreviewServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port;
  for (const [path, type] of [['/', 'text/html'], ['/app.js', 'application/javascript'], ['/styles.css', 'text/css']]) {
    const response = await fetch(base + path);
    assert.equal(response.status, 200);
    assert.ok(response.headers.get('content-type').startsWith(type));
    assert.match(response.headers.get('content-security-policy'), /connect-src 'none'/);
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.ok((await response.text()).length > 0);
  }
  for (const path of ['/README.md', '/package.json', '/.git/config', '/api/mail', '/%2e%2e/package.json']) {
    assert.equal((await fetch(base + path)).status, 404);
  }
  assert.equal((await fetch(base + '/', { method: 'POST' })).status, 405);
  assert.equal(await (await fetch(base + '/', { method: 'HEAD' })).text(), '');
});
