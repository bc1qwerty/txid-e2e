// Idle cost per site (2026-12-13): 6 s untouched after load, main-thread ms, style recalcs, layouts, and running infinite
// animations with the properties they animate (boxShadow/width/top… repaint every frame; transform/opacity do not).
// NODE_PATH=~/projects/txid-e2e/node_modules node perf/idle.cjs https://a.txid.uk/ https://b.txid.uk/
const { chromium } = require('playwright');
(async () => { const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  for (const url of process.argv.slice(2)) { const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const p = await ctx.newPage(); const cdp = await ctx.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); await cdp.send('Performance.enable');
    try { await p.goto(url, { timeout: 30000 }); await p.waitForTimeout(7000);
      const m = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
      const a = await m(); await p.waitForTimeout(6000); const z = await m();
      const anim = await p.evaluate(() => document.getAnimations().filter((a) => a.effect?.getTiming().iterations === Infinity && a.playState === 'running').map((a) => { const t = a.effect.target; const props = [...new Set(a.effect.getKeyframes().flatMap((k) => Object.keys(k)).filter((k) => !['offset', 'easing', 'composite', 'computedOffset'].includes(k)))]; const r = t.getBoundingClientRect(); return `${t.tagName.toLowerCase()}.${String(t.className).split(' ')[0]}:${a.animationName}[${props.join(',')}]${r.width && getComputedStyle(t).visibility !== 'hidden' ? '' : '(숨김)'}`; }));
      console.log(url.replace('https://', '').padEnd(24), `6초 ${Math.round((z.TaskDuration - a.TaskDuration) * 1000)}ms · 스타일 ${z.RecalcStyleCount - a.RecalcStyleCount} · 배치 ${z.LayoutCount - a.LayoutCount}`, [...new Set(anim)].join(' '));
    } catch (e) { console.log(url, 'ERR', e.message.slice(0, 60)); } await ctx.close(); }
  await b.close(); })();
