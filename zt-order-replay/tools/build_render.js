// 用法：node build_render.js zt_YYYYMMDD.json [out.mp4] [--frames=30,300,900] [--html-only]
// 1) 把数据注入 template.html → zt_anim_YYYYMMDD.html
// 2) Playwright 逐帧调用 renderAt(t) 截 canvas → ffmpeg 合成 1920×1080 MP4
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path');

(async () => {
  const args = process.argv.slice(2);
  const dataPath = args.find(a => a.endsWith('.json'));
  const data = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
  const tpl = fs.readFileSync(path.join(__dirname, 'template.html'), 'utf8');
  const html = tpl.replace('/*__DATA__*/null', JSON.stringify(data)).replace(/<title>[^<]*<\/title>/, `<title>${data.date.slice(4,6)}.${data.date.slice(6)} 涨停顺序回放</title>`);
  const htmlPath = path.resolve(path.dirname(dataPath), `zt_anim_${data.date}.html`);
  fs.writeFileSync(htmlPath, html);
  console.log('html ->', htmlPath, (html.length / 1024).toFixed(0) + 'KB');
  if (args.includes('--html-only')) return;

  const out = args.find(a => a.endsWith('.mp4')) || path.resolve(path.dirname(dataPath), `zt_anim_${data.date}.mp4`);
  const only = (args.find(a => a.startsWith('--frames=')) || '').replace('--frames=', '');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 });
  page.on('pageerror', e => console.error('PAGE ERROR', e.message));
  await page.goto('file://' + htmlPath + '?capture&dpr=2');
  await page.waitForFunction(() => window.__ready === true);
  const { LOOP, FPS } = await page.evaluate(() => ({ LOOP: window.LOOP, FPS: window.FPS }));
  console.log('duration', LOOP.toFixed(1) + 's');
  const grab = async t => Buffer.from(await page.evaluate(t => { window.renderAt(t); return document.getElementById('c').toDataURL('image/png').split(',')[1]; }, t), 'base64');

  if (only) { for (const f of only.split(',').map(Number)) fs.writeFileSync(`frame_${String(f).padStart(5, '0')}.png`, await grab(f / FPS)); await browser.close(); return; }

  const N = Math.round(LOOP * FPS);
  const ff = spawn('ffmpeg', ['-y', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  for (let i = 0; i < N; i++) { const b = await grab(i / FPS); if (!ff.stdin.write(b)) await new Promise(r => ff.stdin.once('drain', r)); if (i % 300 === 0) console.log(`frame ${i}/${N}`); }
  ff.stdin.end(); await new Promise(r => ff.on('close', r)); await browser.close(); console.log('mp4 ->', out);
})();
