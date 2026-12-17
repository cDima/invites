import { mkdir, writeFile } from 'node:fs/promises';
import QRCode from './node_modules/qrcode/lib/index.js';

const url = process.argv[2] || 'https://cdima.github.io/invites/snowflakes/';
const assetsDir = new URL('../snowflakes/assets/', import.meta.url);
await mkdir(assetsDir, { recursive: true });

const svg = await QRCode.toString(url, {
  type: 'svg',
  errorCorrectionLevel: 'M',
  margin: 2,
  color: { dark: '#0b192c', light: '#f6f2e8' }
});
await writeFile(new URL('qr.svg', assetsDir), svg);

await QRCode.toFile(new URL('qr.png', assetsDir).pathname, url, {
  width: 1024,
  errorCorrectionLevel: 'M',
  margin: 2,
  color: { dark: '#0b192c', light: '#f6f2e8' }
});

console.log(`Generated QR for ${url}`);
