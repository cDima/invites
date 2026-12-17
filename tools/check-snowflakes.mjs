import puppeteer from 'puppeteer-core';
import http from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';

const repoRoot = resolve(new URL('..', import.meta.url).pathname);
const outDir = process.argv[2] || '/tmp/snowflakes-review';
await mkdir(outDir, { recursive: true });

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
  args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader'],
});

const errors = [];
const failedRequests = [];
const externalRequests = [];

try {
  // 1. Mobile check (390x844)
  const mob = await browser.newPage();
  await mob.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  mob.on('pageerror', (e) => errors.push(`mobile pageerror: ${e.message}`));
  mob.on('console', (m) => {
    if (m.type() === 'error') errors.push(`mobile console.error: ${m.text()}`);
  });
  mob.on('requestfailed', (req) => failedRequests.push(req.url()));
  mob.on('request', (req) => {
    const u = req.url();
    if (u.startsWith('http') && !u.startsWith(`http://127.0.0.1:${port}`)) externalRequests.push(u);
  });

  await mob.goto(base, { waitUntil: 'networkidle0' });
  await mob.evaluate(() => document.fonts.ready);
  await mob.screenshot({ path: join(outDir, 'welcome-mobile.png') });

  // Launch 3D mode -> starts frosted! Capture frosted glass with warm rubbed patch, then melt forever!
  await mob.click('#btn-3d');
  await mob.waitForFunction(() => window.__snowflakes?.state.ready === true, { timeout: 15000 });
  await mob.evaluate(() => {
    window.__snowflakes.setBloom(5.5);
    window.__snowflakes.meltAt(195, 420);
    window.__snowflakes.meltAt(235, 390);
  });
  await new Promise((r) => setTimeout(r, 320));
  await mob.screenshot({ path: join(outDir, 'frosted-mobile.png') });

  // Now melt forever and inspect the cozy Holiday Tree + Presents + Candles + 3D Photo Pile!
  await mob.evaluate(() => {
    window.__snowflakes.meltForever();
    window.__snowflakes.burstFireworksNow();
  });
  await new Promise((r) => setTimeout(r, 950));
  await mob.screenshot({ path: join(outDir, 'scene-mobile.png') });

  // Open photo sheet & step to next photo
  await mob.click('#btn-gallery');
  await new Promise((r) => setTimeout(r, 350));
  await mob.click('#sheet-next');
  await new Promise((r) => setTimeout(r, 350));
  await mob.screenshot({ path: join(outDir, 'photo-sheet-mobile.png') });
  await mob.click('#sheet-close');

  const mobState = await mob.evaluate(() => window.__snowflakes.state);

  // 2. Desktop check (1280x800)
  const desk = await browser.newPage();
  await desk.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });
  desk.on('pageerror', (e) => errors.push(`desktop pageerror: ${e.message}`));
  desk.on('console', (m) => {
    if (m.type() === 'error') errors.push(`desktop console.error: ${m.text()}`);
  });
  desk.on('requestfailed', (req) => failedRequests.push(req.url()));

  await desk.goto(base, { waitUntil: 'networkidle0' });
  await desk.evaluate(() => document.fonts.ready);
  await desk.screenshot({ path: join(outDir, 'welcome-desktop.png') });

  await desk.click('#btn-3d');
  await desk.waitForFunction(() => window.__snowflakes?.state.ready === true, { timeout: 15000 });
  await desk.evaluate(() => {
    window.__snowflakes.setBloom(5.5);
    window.__snowflakes.meltForever();
    window.__snowflakes.burstFireworksNow();
  });
  await new Promise((r) => setTimeout(r, 950));
  await desk.screenshot({ path: join(outDir, 'scene-desktop.png') });

  // Fly forward through the 3D photo pile + trigger fireworks
  await desk.evaluate(() => window.__snowflakes.stepPile(1));
  await desk.click('#btn-fireworks');
  await new Promise((r) => setTimeout(r, 750));
  await desk.screenshot({ path: join(outDir, 'flurry-desktop.png') });

  console.log('State:', JSON.stringify(mobState));
  console.log('Errors:', errors.length ? errors : 'none');
  console.log('Failed requests:', failedRequests.length ? failedRequests : 'none');
  console.log('External requests:', externalRequests.length ? externalRequests : 'none');
  console.log('Screenshots saved to:', outDir);

  if (errors.length || failedRequests.length || externalRequests.length) {
    process.exitCode = 1;
  }
} finally {
  await browser.close();
  server.close();
}
