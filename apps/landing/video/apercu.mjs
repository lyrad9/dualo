// Aperçu léger 1280 × 720 à 30 i/s. usage : node apercu.mjs <android|iphone>
import { createRequire } from 'node:module'; import { spawnSync } from 'node:child_process'; import { writeFileSync, mkdirSync, existsSync } from 'node:fs'; import { pathToFileURL } from 'node:url'; import { resolve } from 'node:path';
const { chromium } = createRequire('D:/Code/motion-kit-repos/aimotion-pro/skill/scripts/render.mjs')('playwright');
const v = process.argv[2], N = (v === 'iphone' ? 32 : 26) * 30, d = `tmp/ap-${v}-${Date.now()}`, n = (f) => `${d}/${String(f).padStart(4, '0')}.jpg`; mkdirSync(d, { recursive: true }); process.env.TMP = process.env.TEMP = resolve('tmp'); const t0 = Date.now();
for (let a = 0; a < N; a += 130) for (let essai = 1; ; essai++) {
  let b; try {
    b = await chromium.launch({ args: ['--allow-file-access-from-files', '--disable-gpu', '--renderer-process-limit=1'] }); const p = await b.newPage(); p.setDefaultTimeout(60000);
    await p.goto(pathToFileURL(resolve(v + '-apercu.html')).href + '?paused'); await p.waitForFunction(() => window.__motionReady === true);
    for (let f = a; f < Math.min(N, a + 130); f++) { if (existsSync(n(f))) continue; const s = await Promise.race([p.evaluate((x) => { window.__motion.seek(x); const k = (window.__k ??= Object.assign(document.createElement('canvas'), { width: 1280, height: 720 })), g = k.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(document.getElementById('stage'), 0, 0, 1280, 720); return k.toDataURL('image/jpeg', 0.94).slice(23); }, f), new Promise((_, r) => setTimeout(() => r(new Error('figé')), 60000))]); writeFileSync(n(f), Buffer.from(s, 'base64')); }
    await b.close(); break;
  } catch (e) { console.log(v, a, 'essai', essai, String(e.message).slice(0, 100)); await b?.close().catch(() => {}); if (essai > 4) process.exit(1); }
}
const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-framerate', '30', '-i', `${d}/%04d.jpg`, '-c:v', 'libx264', '-threads', '1', '-preset', 'medium', '-crf', '21', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', `renders/${v}-apercu.mp4`], { stdio: 'inherit' });
console.log(v, r.status ? 'ECHEC' : 'ok', N, 'images en', Math.round((Date.now() - t0) / 1000), 's');
