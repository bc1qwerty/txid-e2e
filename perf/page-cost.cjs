// Page cost per site (2026-12-13): phone size, CPU 4x slower, real GPU. Load: main-thread time and the longest frame gap
// in the first 8 s, DOM size, bytes. Use: scroll down the page in steps and back, then main-thread time, frame gaps
// over 50/100 ms and the longest. Compare sites against each other; headless frame pacing is not a real phone.
// SITES='https://a.txid.uk/ https://b.txid.uk/' NODE_PATH=~/projects/txid-e2e/node_modules node perf/page-cost.cjs
const { chromium } = require('playwright');
const SITES = (process.env.SITES || '').split(/\s+/).filter(Boolean);
const GAP = `window.__gaps=[];window.__last=0;(function t(n){if(window.__last)window.__gaps.push(n-window.__last);window.__last=n;requestAnimationFrame(t)})(performance.now());
window.__jank=()=>{const g=window.__gaps.slice().sort((a,b)=>a-b);return{o50:g.filter(x=>x>50).length,o100:g.filter(x=>x>100).length,max:Math.round(g[g.length-1]||0)}};`;
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  for (const url of SITES) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140 Mobile Safari/537.36 perf-check' });
    await ctx.addInitScript(GAP);
    const p = await ctx.newPage(); let bytes = 0; const errs = [];
    p.on('response', (r) => { bytes += Number(r.headers()['content-length'] || 0); }); p.on('pageerror', (e) => errs.push(e.message));
    const cdp = await ctx.newCDPSession(p); await cdp.send('Performance.enable'); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const m = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
    try {
      await p.goto(url, { waitUntil: 'commit', timeout: 30000 }); await p.waitForTimeout(8000);
      const a = await m(); const load = await p.evaluate(() => window.__jank());
      await p.evaluate(() => { window.__gaps = []; });
      const H = await p.evaluate(() => Math.max(document.scrollingElement.scrollHeight, ...[...document.querySelectorAll('main,[class*=scroll],#panel-body,.list')].map((e) => e.scrollHeight)));
      await p.mouse.move(195, 500);
      for (let i = 0; i < 12; i++) { await p.mouse.wheel(0, 500); await p.waitForTimeout(120); }
      for (let i = 0; i < 12; i++) { await p.mouse.wheel(0, -500); await p.waitForTimeout(120); }
      await p.waitForTimeout(800);
      const z = await m(); const use = await p.evaluate(() => window.__jank());
      const dom = await p.evaluate(() => document.querySelectorAll('*').length);
      console.log([url.replace('https://', '').replace(/\/$/, ''), `불러오기 ${Math.round(a.TaskDuration * 1000)}ms(가장 긴 멈춤 ${load.max}ms)`,
        `스크롤 ${Math.round((z.TaskDuration - a.TaskDuration) * 1000)}ms · 끊김 50ms+ ${use.o50}번 100ms+ ${use.o100}번 · 최장 ${use.max}ms`,
        `DOM ${dom} · ${Math.round(bytes / 1024)}KB · 높이 ${H}${errs.length ? ' · 오류 ' + errs[0].slice(0, 50) : ''}`].join(' | '));
    } catch (e) { console.log(url, 'ERR', e.message.slice(0, 80)); }
    await ctx.close();
  }
  await b.close();
})();
