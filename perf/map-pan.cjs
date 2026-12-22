// Map pan cost per overlay (2026-12-13, real.txid.uk): ten drags per case, long-task total, frames per second, requests.
// CASES='[["name",{"bnd":true,"at":"14.6/37.5795/126.973"}]]' NODE_PATH=~/projects/txid-e2e/node_modules node perf/map-pan.cjs
// Edit the URL for another site. Headless Chromium renders without the GPU (about 17 frames a second at best), so compare
// cases against the «없음» baseline rather than reading the numbers as absolute.
const { chromium } = require('playwright');
const CASES = (process.env.CASES ? JSON.parse(process.env.CASES) : null) || [['없음', {}], ['행정 경계', { bnd: true }], ['용도지역', { zone: true }], ['개발제한구역', { gb: true }], ['공사 현장', { site: true }], ['필지 경계', { cad: true }], ['전부', { bnd: true, zone: true, gb: true, site: true, cad: true }]];
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });   // the real GPU: without it WebGL runs in software and GL layers look 5x heavier than they are
  const out = [];
  for (const [name, ov] of CASES) {
    const ctx = await b.newContext({ viewport: { width: 1366, height: 860 } });
    await ctx.addInitScript((ov) => { try { localStorage.setItem('real-ov', JSON.stringify({ bnd: false, ...ov })); localStorage.setItem('real-sat', 'false'); if (ov.cad) localStorage.setItem('real-cad', 'true'); } catch {} }, ov);
    const p = await ctx.newPage(); let reqs = 0; p.on('request', () => reqs++);
    await p.goto('' + (process.env.BASE || 'http://127.0.0.1:4380/') + '#' + (ov.at || '14.60/37.57950/126.97300')); await p.waitForTimeout(6000);
    await p.evaluate(() => { window.__lt = 0; window.__frames = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt += e.duration; }).observe({ type: 'longtask', buffered: false });
      const tick = () => { window.__frames++; requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
    const r0 = reqs, t0 = Date.now();
    const box = await p.locator('#map').boundingBox(); const cx = box.x + box.width * 0.6, cy = box.y + box.height * 0.5;
    for (let i = 0; i < 10; i++) {
      await p.mouse.move(cx, cy); await p.mouse.down();
      for (let s = 1; s <= 12; s++) await p.mouse.move(cx + (i % 2 ? -1 : 1) * s * 18, cy + (i % 3 - 1) * s * 8);
      await p.mouse.up(); await p.waitForTimeout(350);
    }
    await p.waitForTimeout(1500);
    const sec = (Date.now() - t0) / 1000;
    const m = await p.evaluate(() => ({ lt: Math.round(window.__lt), fps: window.__frames }));
    out.push([name, `멈칫 합계 ${m.lt}ms`, `초당 ${Math.round(m.fps / sec)}장`, `요청 ${reqs - r0}개`]);
    await ctx.close();
  }
  for (const r of out) console.log(r.join(' · '));
  await b.close();
})();
