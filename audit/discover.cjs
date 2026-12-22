const { chromium } = require('playwright');
const fs = require('fs');
const sites = { home:'https://txid.uk/', www:'https://www.txid.uk/', apps:'https://apps.txid.uk/', community:'https://community.txid.uk/', company:'https://company.txid.uk/', dash:'https://dash.txid.uk/', dev:'https://dev.txid.uk/', ghs:'https://ghs.txid.uk/', hse:'https://hse.txid.uk/', id:'https://id.txid.uk/', learn:'https://learn.txid.uk/', lib:'https://lib.txid.uk/', lokl:'https://lokl.txid.uk/', map:'https://map.txid.uk/', my:'https://my.txid.uk/', news:'https://news.txid.uk/', real:'https://real.txid.uk/', relay:'https://relay.txid.uk/', shop:'https://shop.txid.uk/', sim:'https://sim.txid.uk/', status:'https://status.txid.uk/', tools:'https://tools.txid.uk/', tx:'https://tx.txid.uk/', txt:'https://txt.txid.uk/', weather:'https://weather.txid.uk/' };
(async () => {
  const b = await chromium.launch(); const out = {};
  for (const [k, u] of Object.entries(sites)) {
    const p = await b.newPage({ viewport: { width: 1366, height: 768 }, locale: 'ko-KR' });
    try {
      await p.goto(u, { waitUntil: 'load', timeout: 40000 }); await p.waitForTimeout(2000);
      const hrefs = await p.evaluate(() => [...document.querySelectorAll('a[href]')].map((a) => a.href).filter((h) => h.startsWith(location.origin)));
      const seen = new Map();
      for (const h of hrefs) { const x = new URL(h); if (x.pathname === '/' && !x.hash) continue; if (/\.(xml|json|txt|pdf|png|jpg|epub|zip)$/.test(x.pathname)) continue; const key = x.pathname.split('/').slice(0, 3).join('/').replace(/\d+/g, 'N') + (x.hash ? '#' + x.hash.split('/')[0].slice(0, 12) : ''); if (!seen.has(key)) seen.set(key, x.origin + x.pathname + x.search + x.hash); }
      out[k] = [...seen.values()].slice(0, 9);
    } catch (e) { out[k] = ['ERR ' + e.message.slice(0, 80)]; }
    await p.close();
  }
  await b.close(); fs.writeFileSync(__dirname + '/pages.json', JSON.stringify(out, null, 1));
  for (const [k, v] of Object.entries(out)) console.log(k, v.length, v.map((x) => x.replace(/^https:\/\/[^/]+/, '')).join('  '));
})();
