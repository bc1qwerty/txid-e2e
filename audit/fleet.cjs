// Fleet audit: each site x (360, 1366) x (dark, light): axe, horizontal overflow, console errors, failed requests,
// small tap targets, plus headers and the 404 answer once per site.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(process.env.AXE_PATH || '/Users/seo/projects/learn.txid.uk/node_modules/axe-core/axe.min.js', 'utf8');
const OUT = __dirname + '/out';
fs.mkdirSync(OUT, { recursive: true });

const ALL = {
  home: ['https://txid.uk/'], www: ['https://www.txid.uk/'], apps: ['https://apps.txid.uk/'],
  community: ['https://community.txid.uk/'], company: ['https://company.txid.uk/'], dash: ['https://dash.txid.uk/'],
  dev: ['https://dev.txid.uk/'], ghs: ['https://ghs.txid.uk/'], hse: ['https://hse.txid.uk/'], id: ['https://id.txid.uk/'],
  learn: ['https://learn.txid.uk/'], lib: ['https://lib.txid.uk/'], lokl: ['https://lokl.txid.uk/'], map: ['https://map.txid.uk/'],
  my: ['https://my.txid.uk/'], news: ['https://news.txid.uk/'], real: ['https://real.txid.uk/'], relay: ['https://relay.txid.uk/'],
  shop: ['https://shop.txid.uk/'], sim: ['https://sim.txid.uk/'], status: ['https://status.txid.uk/'], tools: ['https://tools.txid.uk/'],
  tx: ['https://tx.txid.uk/'], txt: ['https://txt.txid.uk/'], weather: ['https://weather.txid.uk/'],
};
const extra = process.env.PAGES ? JSON.parse(fs.readFileSync(process.env.PAGES, 'utf8')) : {};
for (const [k, v] of Object.entries(extra)) ALL[k] = v;
const only = process.argv.slice(2);
const SITES = Object.entries(ALL).filter(([k]) => !only.length || only.includes(k));
const VIEWS = [{ n: 'm', width: 360, height: 740, mobile: true }, { n: 'd', width: 1366, height: 768, mobile: false }];
const THEMES = ['dark', 'light'];
const NOISE = /umami|cloudflareinsights|favicon|\/cdn-cgi\//;

async function onePage(browser, name, url, view, theme) {
  const ctx = await browser.newContext({
    viewport: { width: view.width, height: view.height }, isMobile: view.mobile, hasTouch: view.mobile,
    deviceScaleFactor: 1, colorScheme: theme, locale: 'ko-KR', serviceWorkers: 'block',
  });
  await ctx.addInitScript((t) => {
    try {
      for (const k of ['theme', 'home-theme', 'real-theme', 'weather-theme', 'company-theme', 'hse-theme', 'map-theme', 'lokl-theme', 'shop-theme', 'dash-theme', 'color-theme', 'txid-theme']) localStorage.setItem(k, t);
    } catch {}
  }, theme);
  if (process.env.SIGNED) {
    // Signed-in look on the live site: only the session answer is faked, nothing is written anywhere.
    await ctx.route(/api\.txid\.uk\/auth\/me/, (rt) => {
      const o = rt.request().headers().origin || 'https://txid.uk';
      rt.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': o, 'access-control-allow-credentials': 'true' },
        body: JSON.stringify({ authenticated: true, id: 987654, session_created_at: 1797000000, pubkey: '02' + 'ab'.repeat(32), displayName: null, createdAt: 1790000000, selectedIcon: null, isAdmin: false, nostrPubkey: null, csrfToken: 'audit' }) });
    });
  }
  const page = await ctx.newPage();
  const r = { site: name, url, view: view.n, theme, console: [], failed: [] };
  page.on('console', (m) => { if (m.type() === 'error' && !NOISE.test(m.text())) r.console.push(m.text().slice(0, 240)); });
  page.on('pageerror', (e) => r.console.push('pageerror: ' + String(e.message).slice(0, 240)));
  page.on('response', (res) => { if (res.status() >= 400 && !NOISE.test(res.url())) r.failed.push(res.status() + ' ' + res.url().slice(0, 160)); });
  page.on('requestfailed', (q) => { if (!NOISE.test(q.url()) && !/ERR_ABORTED/.test(q.failure()?.errorText || '')) r.failed.push((q.failure()?.errorText || 'failed') + ' ' + q.url().slice(0, 160)); });
  try {
    const res = await page.goto(url, { waitUntil: 'load', timeout: 45000 });
    r.status = res && res.status();
    r.finalUrl = page.url();
    await page.waitForTimeout(2500);
    r.appliedTheme = await page.evaluate((t) => {
      const el = document.documentElement;
      const cur = el.dataset.theme || (el.classList.contains('dark') ? 'dark' : el.classList.contains('light') ? 'light' : '');
      if (cur && cur !== t) { el.dataset.theme = t; el.classList.toggle('dark', t === 'dark'); el.classList.toggle('light', t === 'light'); return 'forced'; }
      return cur || 'none';
    }, theme);
    if (r.appliedTheme === 'forced') await page.waitForTimeout(400);
    r.title = await page.title();
    r.lang = await page.evaluate(() => document.documentElement.lang);
    r.overflow = await page.evaluate(() => {
      const w = document.documentElement.clientWidth, sw = document.documentElement.scrollWidth;
      if (sw <= w + 1) return null;
      const bad = [];
      for (const el of document.querySelectorAll('body *')) {
        const b = el.getBoundingClientRect();
        if (b.width && b.right > w + 1 && getComputedStyle(el).position !== 'fixed') {
          let p = el.parentElement, clipped = false;
          while (p && p !== document.body) { const o = getComputedStyle(p).overflowX; if (o !== 'visible') { clipped = true; break; } p = p.parentElement; }
          if (!clipped) bad.push((el.tagName + '.' + String(el.className).slice(0, 40) + ' r=' + Math.round(b.right)));
          if (bad.length >= 4) break;
        }
      }
      return { scrollWidth: sw, width: w, bad };
    });
    r.small = await page.evaluate(() => {
      const out = [];
      for (const el of document.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea,[role=button],[tabindex]:not([tabindex="-1"])')) {
        const b = el.getBoundingClientRect();
        if (!b.width || !b.height) continue;
        const st = getComputedStyle(el);
        if (st.visibility === 'hidden' || st.display === 'none' || Number(st.opacity) === 0) continue;
        if (b.bottom < 0 || b.top > innerHeight * 3) continue;
        if (b.width < 24 || b.height < 24) {
          // inline links in running text are exempt (WCAG 2.5.8)
          if (el.tagName === 'A' && st.display === 'inline' && el.parentElement && el.parentElement.textContent.trim().length > el.textContent.trim().length + 8) continue;
          out.push(el.tagName + (el.id ? '#' + el.id : '') + '.' + String(el.className).slice(0, 30) + ' ' + Math.round(b.width) + 'x' + Math.round(b.height) + ' «' + (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 20) + '»');
        }
      }
      return out.slice(0, 12);
    });
    await page.evaluate(AXE);
    const ax = await page.evaluate(async () => {
      const res = await window.axe.run(document, { resultTypes: ['violations'] });
      return res.violations.map((v) => ({ id: v.id, impact: v.impact, n: v.nodes.length, ex: v.nodes.slice(0, 3).map((n) => n.target.join(' ') + ' :: ' + (n.any[0]?.message || n.failureSummary || '').slice(0, 140)) }));
    });
    r.axe = ax;
    if (process.env.SIGNED) {
      r.signedIn = await page.locator('#txid-user-btn').first().isVisible().catch(() => false);
      if (r.signedIn) {
        try {
          await page.locator('#txid-user-btn').first().click({ timeout: 3000 });
          await page.waitForTimeout(500);
          const res = await page.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.map((v) => ({ id: v.id, impact: v.impact, n: v.nodes.length, ex: v.nodes.slice(0, 2).map((x) => x.target.join(' ') + ' :: ' + (x.failureSummary || '').replace(/\s+/g, ' ').slice(0, 140)) })));
          const sw = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
          r.menu = { axe: res, over: sw[0] > sw[1] + 1 ? sw : null };
          await page.screenshot({ path: `${OUT}/signed-${name}-menu-${view.n}-${theme}.png`, fullPage: false });
          await page.keyboard.press('Escape');
        } catch (e) { r.menu = { error: String(e.message).slice(0, 120) }; }
      }
    }
    await page.screenshot({ path: `${OUT}/${name}-${view.n}-${theme}.png`, fullPage: false });
  } catch (e) { r.error = String(e.message).slice(0, 300); }
  await ctx.close();
  return r;
}

async function meta(name, url) {
  const m = { site: name };
  try {
    const res = await fetch(url, { redirect: 'follow' });
    const h = (k) => res.headers.get(k);
    m.status = res.status;
    m.headers = {};
    for (const k of ['content-security-policy', 'strict-transport-security', 'x-content-type-options', 'referrer-policy', 'x-frame-options', 'cross-origin-opener-policy', 'permissions-policy', 'cache-control']) m.headers[k] = h(k) ? h(k).slice(0, 2000) : null;
    const u = new URL(url);
    const nf = await fetch(u.origin + '/zz-audit-not-here-' + Date.now(), { redirect: 'manual' });
    m.notFound = nf.status;
    for (const p of ['/robots.txt', '/sitemap.xml', '/manifest.webmanifest', '/manifest.json', '/.well-known/security.txt', '/.env', '/.git/config']) {
      const x = await fetch(u.origin + p, { redirect: 'manual' });
      const body = (await x.text()).slice(0, 80).replace(/\s+/g, ' ');
      m[p] = x.status + (p.startsWith('/.e') || p.startsWith('/.g') ? ' ' + body.slice(0, 30) : '');
    }
    const http = await fetch(url.replace('https://', 'http://'), { redirect: 'manual' }).catch((e) => ({ status: 'ERR' }));
    m.http = http.status + ' ' + (http.headers?.get('location') || '');
  } catch (e) { m.error = String(e.message); }
  return m;
}

(async () => {
  const browser = await chromium.launch();
  const results = [], metas = [];
  const jobs = [];
  for (const [name, urls] of SITES) {
    if (!process.env.NO_META) jobs.push(async () => metas.push(await meta(name, urls[0])));
    for (const url of urls) for (const v of VIEWS) for (const t of THEMES) jobs.push(async () => results.push(await onePage(browser, name, url, v, t)));
  }
  let i = 0;
  await Promise.all(Array.from({ length: 3 }, async () => { while (i < jobs.length) { const j = jobs[i++]; await j(); } }));
  await browser.close();
  const tag = process.env.TAG || 'run';
  fs.writeFileSync(`${OUT}/${tag}.json`, JSON.stringify({ results, metas }, null, 1));
  // summary
  const by = {};
  for (const r of results) {
    const k = r.site + ' ' + r.url.replace(/^https:\/\/[^/]+/, '');
    by[k] = by[k] || [];
    const tagv = r.view + '/' + r.theme[0];
    if (r.error) by[k].push(`${tagv} ERROR ${r.error}`);
    if (r.status >= 400) by[k].push(`${tagv} status ${r.status}`);
    for (const a of r.axe || []) by[k].push(`${tagv} axe ${a.id}(${a.impact},${a.n}) ${a.ex[0]}`);
    if (r.overflow) by[k].push(`${tagv} overflow ${r.overflow.scrollWidth}>${r.overflow.width} ${r.overflow.bad.join(' | ')}`);
    for (const c of [...new Set(r.console)].slice(0, 4)) by[k].push(`${tagv} console ${c}`);
    for (const c of [...new Set(r.failed)].slice(0, 4)) by[k].push(`${tagv} net ${c}`);
    if (r.small && r.small.length) by[k].push(`${tagv} small(${r.small.length}) ${r.small.slice(0, 5).join(' | ')}`);
    if (!r.lang) by[k].push(`${tagv} no lang`);
  }
  for (const [k, v] of Object.entries(by).sort()) { console.log('## ' + k + (v.length ? '' : '  OK')); for (const l of v) console.log('  ' + l); }
  console.log('\n# META');
  for (const m of metas.sort((a, b) => a.site.localeCompare(b.site))) {
    const miss = Object.entries(m.headers || {}).filter(([k, v]) => !v && k !== 'cache-control' && k !== 'x-frame-options').map(([k]) => k);
    console.log(`${m.site}: ${m.status} 404→${m.notFound} http→${m.http} robots ${m['/robots.txt']} sitemap ${m['/sitemap.xml']} manifest ${m['/manifest.webmanifest']}/${m['/manifest.json']} sec.txt ${m['/.well-known/security.txt']} .env ${m['/.env']} .git ${m['/.git/config']}${miss.length ? ' MISSING: ' + miss.join(',') : ''}${m.error ? ' ERR ' + m.error : ''}`);
  }
})();
