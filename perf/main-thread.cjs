// Main-thread time per layer during the same zoom/pan sequence (CDP Performance.getMetrics), phone size, CPU 4x slower.
// SITE=map for map.txid.uk's own cases, or CASES='[["name","url",{real-ov}]]' SITE=x for another site.
// Main-thread work during the same zoom/pan sequence, from Chrome's own counters (CDP Performance.getMetrics):
// TaskDuration (all main-thread work), ScriptDuration, Layout+RecalcStyle. Phone size, CPU slowed 4x.
const { chromium } = require('playwright');
const SITE = process.env.SITE || 'map';
const CASES = SITE === 'map'
  ? [['한국 바탕', 'https://map.txid.uk/#37.6600,126.9800,13.00,SW'], ['+이름·길', 'https://map.txid.uk/#37.6600,126.9800,13.00,SWN'], ['+등산로', 'https://map.txid.uk/#37.6600,126.9800,13.00,SWT'], ['+공원', 'https://map.txid.uk/#37.6600,126.9800,13.00,SWP'], ['+유산구역', 'https://map.txid.uk/#37.6600,126.9800,13.00,SWC'], ['+볼거리', 'https://map.txid.uk/#37.6600,126.9800,13.00,SWH'], ['+둘레길', 'https://map.txid.uk/#37.6600,126.9800,13.00,SWR'], ['+명산100', 'https://map.txid.uk/#37.6600,126.9800,13.00,SWB'], ['한국+전부', 'https://map.txid.uk/#37.6600,126.9800,13.00,SWNTPCHRB'], ['위성+세계 지명', 'https://map.txid.uk/#37.6600,126.9800,13.00,SVE']]
  : JSON.parse(process.env.CASES);
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }); const out = [];
  for (const [name, url, ov] of CASES) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 14) perf-check' });
    if (ov) await ctx.addInitScript((ov) => { try { localStorage.setItem('real-ov', JSON.stringify({ bnd: false, ...ov })); localStorage.setItem('real-sat', 'false'); if (ov.cad) localStorage.setItem('real-cad', 'true'); } catch {} }, ov);
    const p = await ctx.newPage(); const cdp = await ctx.newCDPSession(p);
    await cdp.send('Performance.enable'); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await p.goto(url); await p.waitForTimeout(12000);
    const m = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
    const a = await m();
    const zin = SITE === 'map' ? '#zoom-ctl button:first-child' : '.maplibregl-ctrl-zoom-in, #zoom-in, [aria-label="확대"]';
    const zout = SITE === 'map' ? '#zoom-ctl button:nth-child(2)' : '.maplibregl-ctrl-zoom-out, #zoom-out, [aria-label="축소"]';
    for (let i = 0; i < 2; i++) { await p.evaluate((s) => document.querySelector(s)?.click(), zout); await p.waitForTimeout(1200); }
    for (let i = 0; i < 2; i++) { await p.evaluate((s) => document.querySelector(s)?.click(), zin); await p.waitForTimeout(1200); }
    for (let i = 0; i < 6; i++) { await p.mouse.move(195, 420); await p.mouse.down(); for (let s = 1; s <= 8; s++) await p.mouse.move(195 + (i % 2 ? -1 : 1) * s * 14, 420 + (i % 3 - 1) * s * 6); await p.mouse.up(); await p.waitForTimeout(600); }
    await p.waitForTimeout(1500);
    const z = await m(), d = (k) => (z[k] - a[k]) * 1000;
    out.push(`${name} · 주 스레드 ${Math.round(d('TaskDuration'))}ms · 스크립트 ${Math.round(d('ScriptDuration'))}ms · 배치·스타일 ${Math.round(d('LayoutDuration') + d('RecalcStyleDuration'))}ms · DOM ${await p.evaluate(() => document.querySelectorAll('*').length)}`);
    await ctx.close();
  }
  console.log(out.join('\n')); await b.close();
})();
