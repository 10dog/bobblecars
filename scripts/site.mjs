// Copies only the files players need into dist/, so notes and server code stay out of the website.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
rmSync('dist', { recursive: true, force: true });
mkdirSync('dist/proper-car-footy', { recursive: true });
for (const f of ['index.html', 'privacy.html', 'style.css', 'manifest.webmanifest', 'sw.js', 'icons', 'src']) cpSync(f, `dist/proper-car-footy/${f}`, { recursive: true });
// Stamp each build into sw.js so installed PWAs detect new deploys and show the in-app reload banner.
import { BUILD } from '../src/version.js';
const swPath = 'dist/proper-car-footy/sw.js';
writeFileSync(swPath, readFileSync(swPath, 'utf8').replace('__BUILD__', `${BUILD}-${Date.now().toString(36)}`));
