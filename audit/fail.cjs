const { chromium } = require('playwright');
require('fs').mkdirSync(__dirname + '/out', { recursive: true });
const sites = { home:'https://txid.uk/', www:'https://www.txid.uk/', apps:'https://apps.txid.uk/ko/', community:'https://community.txid.uk/', company:'https://company.txid.uk/', dev:'https://dev.txid.uk/ko/', ghs:'https://ghs.txid.uk/', hse:'https://hse.txid.uk/', id:'https://id.txid.uk/ko/', learn:'https://learn.txid.uk/ko/', lib:'https://lib.txid.uk/', lokl:'https://lokl.txid.uk/', map:'https://map.txid.uk/', my:'https://my.txid.uk/', news:'https://news.txid.uk/', real:'https://real.txid.uk/', relay:'https://relay.txid.uk/', sim:'https://sim.txid.uk/ko/', status:'https://status.txid.uk/', tools:'https://tools.txid.uk/ko/', tx:'https://tx.txid.uk/ko/', txt:'https://txt.txid.uk/', weather:'https://weather.txid.uk/', dash:'https://dash.txid.uk/' };
(async () => {
  const b = await chromium.launch();
  for (const [k, u] of Object.entries(sites)) {
    const host = new URL(u).host;
    // (a) every cross-origin API answers 500
    let ctx = await b.newContext({ viewport: { width: 360, height: 740 }, locale: 'ko-KR', serviceWorkers: 'block' });
    let p = await ctx.newPage(); const errs = [];
    p.on('pageerror', (e) => errs.push(String(e.message).slice(0, 120)));
    await ctx.route((url) => /(^|\.)api\.txid\.uk$|mempool|status\.txid\.uk\/api/.test(url.host + (url.host === host ? url.pathname : '')) || (url.host === host && /^\/(api|data)\//.test(url.pathname)), (r) => r.request().resourceType() === 'script' ? r.continue() : r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"x"}' }));
    let a = '';
    try { await p.goto(u, { waitUntil: 'load', timeout: 40000 }); await p.waitForTimeout(3500); a = (await p.evaluate(() => document.body.innerText)).replace(/\s+/g, ' '); await p.screenshot({ path: `${__dirname}/out/fail500-${k}.png` }); } catch (e) { a = 'ERR ' + e.message.slice(0, 80); }
    await ctx.close();
    // (b) JS off
    ctx = await b.newContext({ viewport: { width: 360, height: 740 }, locale: 'ko-KR', javaScriptEnabled: false, serviceWorkers: 'block' });
    p = await ctx.newPage(); let j = '';
    try { await p.goto(u, { waitUntil: 'load', timeout: 40000 }); j = (await p.evaluate(() => document.body.innerText)).replace(/\s+/g, ' '); } catch (e) { j = 'ERR ' + e.message.slice(0, 80); }
    await ctx.close();
    console.log(`## ${k}\n  500: len=${a.length} pageerr=${errs.length ? errs.slice(0, 2).join(' | ') : 0} «${a.slice(0, 260)}»\n  nojs: len=${j.length} «${j.slice(0, 160)}»`);
  }
  await b.close();
})();
