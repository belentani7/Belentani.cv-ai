import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('CV discovery metadata points to the live studio origin, not the retired Vercel alias', async () => {
  const files = ['package.json', 'src/app/layout.tsx', 'src/app/robots.ts', 'src/app/sitemap.ts', 'public/robots.txt', 'public/sitemap.xml'];
  for (const file of files) {
    const source = await readFile(new URL('../' + file, import.meta.url), 'utf8');
    assert.match(source, /https:\/\/belentanicv-ai\.vercel\.app/, file);
    assert.doesNotMatch(source, /belentani-cv-ai\.vercel\.app/, file);
  }
});
