import puppeteer from 'puppeteer-core';
import { mkdir, writeFile } from 'node:fs/promises';
import http from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';

const repoRoot = resolve(new URL('..', import.meta.url).pathname);
const outRoot = resolve(repoRoot, 'snowflakes/assets');
await mkdir(outRoot, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.mind': 'application/octet-stream',
};

const server = http.createServer((req, res) => {
  const cleanPath = decodeURIComponent((req.url || '/').split('?')[0]);
  let filePath = join(repoRoot, cleanPath);
  if (existsSync(filePath) && statSync(filePath).isDirectory()) {
    filePath = join(filePath, 'index.html');
  }
  if (!existsSync(filePath)) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  res.writeHead(200, { 'Content-Type': MIME[extname(filePath)] || 'application/octet-stream' });
  createReadStream(filePath).pipe(res);
});

await new Promise((r) => server.listen(0, '127.0.0.1', r));
const { port } = server.address();
const base = `http://127.0.0.1:${port}/snowflakes/`;

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist'],
});

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 900, height: 1150, deviceScaleFactor: 2 });
  await page.goto(`${base}print.html`, { waitUntil: 'networkidle0' });
  await page.evaluate(() => document.fonts.ready);

  const artworkEl = await page.$('#artwork');
  await artworkEl.screenshot({ path: join(outRoot, 'card-target.png') });

  const cardEl = await page.$('#card');
  await cardEl.screenshot({ path: join(outRoot, 'card-proof.png') });

  await page.pdf({
    path: join(outRoot, 'card-5x7.pdf'),
    preferCSSPageSize: true,
    printBackground: true,
  });

  page.on('console', (msg) => {
    if (msg.text().startsWith('TARGET')) console.log(msg.text());
  });

  const base64Target = await page.evaluate(async () => {
    const { Compiler } = await import('./vendor/mindar/mindar-image.prod.js');
    const img = new Image();
    img.src = 'assets/card-target.png';
    await img.decode();
    const compiler = new Compiler();
    let last = 0;
    await compiler.compileImageTargets([img], (p) => {
      if (p - last >= 20 || p >= 99) {
        last = p;
        console.log('TARGET compile ' + Math.round(p) + '%');
      }
    });
    const bytes = new Uint8Array(await compiler.exportData());
    let str = '';
    for (let i = 0; i < bytes.length; i += 16384) {
      str += String.fromCharCode(...bytes.subarray(i, i + 16384));
    }
    return btoa(str);
  });

  const buf = Buffer.from(base64Target, 'base64');
  await writeFile(join(outRoot, 'targets.mind'), buf);
  console.log(`Compiled targets.mind (${(buf.length / 1024).toFixed(1)} KB), card-proof.png, and card-5x7.pdf`);
} finally {
  await browser.close();
  server.close();
}
