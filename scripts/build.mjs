import { mkdir, readFile, writeFile } from 'node:fs/promises';
const root = new URL('../', import.meta.url);
const dist = new URL('dist/', root);
await mkdir(dist, { recursive: true });
for (const file of ['index.html', 'app.js', 'styles.css']) {
  await writeFile(new URL(file, dist), await readFile(new URL(file, root)));
}
console.log('Static build complete: dist/index.html, dist/app.js, dist/styles.css');
