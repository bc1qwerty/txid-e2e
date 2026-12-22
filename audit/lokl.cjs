const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(process.env.AXE_PATH || '/Users/seo/projects/learn.txid.uk/node_modules/axe-core/axe.min.js', 'utf8');
fs.mkdirSync(__dirname + '/out', { recursive: true });
const OUT = __dirname + '/out/lokl.jsonl';
(async () => {
  const b = await chromium.launch();
  for (const view of [{ n: 'm', width: 360, height: 740 }, { n: 'd', width: 1366, height: 820 }]) for (const theme of ['dark', 'light']) {
    const ctx = await b.newContext({ viewport: view, colorScheme: theme, locale: 'ko-KR', serviceWorkers: 'block' });
    await ctx.addInitScript((t) => { try { localStorage.setItem('lokl-theme', t); localStorage.setItem('theme', t); } catch {} }, theme);
    const page = await ctx.newPage(); const cons = [];
    page.on('console', (m) => { if (m.type() === 'error') cons.push(m.text().slice(0, 160)); });
    page.on('pageerror', (e) => cons.push('pageerror ' + String(e.message).slice(0, 160)));
    const check = async (label) => {
      await page.waitForTimeout(1200);
      const overflow = await page.evaluate(() => { const w = document.documentElement.clientWidth, sw = document.documentElement.scrollWidth; return sw > w + 1 ? { sw, w, bad: [] } : null; });
      await page.evaluate(AXE);
      const axe = await page.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.map((v) => ({ id: v.id, impact: v.impact, n: v.nodes.length, ex: v.nodes.slice(0, 2).map((x) => `${x.target.join(' ')} :: ${(x.failureSummary || '').replace(/\s+/g, ' ').slice(0, 170)}`) })));
      const th = await page.evaluate(() => document.documentElement.dataset.theme + '/' + getComputedStyle(document.body).backgroundColor);
      await page.screenshot({ path: `${__dirname}/out/lokl-${label.replace(/[^a-z0-9가-힣]+/gi, '_').slice(0, 30)}-${view.n}-${theme}.png` });
      fs.appendFileSync(OUT, JSON.stringify({ site: 'lokl', label, view: view.n, theme, th, signedIn: true, overflow, axe, console: cons.splice(0), failed: [] }) + '\n');
    };
    try {
      await page.goto('https://lokl.txid.uk/', { waitUntil: 'load' });
      await page.getByRole('button', { name: /Start fresh|새로 시작/ }).click();
      await check('앱 첫 화면');
      const names = await page.evaluate(() => [...document.querySelectorAll('button')].filter((x) => x.offsetParent).map((x) => (x.getAttribute('aria-label') || x.title || x.textContent || '').trim().slice(0, 30)));
      fs.appendFileSync(OUT, JSON.stringify({ site: 'lokl', label: `단추 목록 ${view.n}`, note: names.join(' | ') }) + '\n');
      for (const re of [/new note|새 노트|new file/i, /search|검색/i, /graph|그래프/i, /settings|설정/i, /sync|동기화/i, /command|명령/i]) {
        const btn = page.getByRole('button', { name: re }).first();
        if (!await btn.isVisible().catch(() => false)) continue;
        try { await btn.click({ timeout: 2500 }); await check('열림 ' + re.source.slice(0, 14)); await page.keyboard.press('Escape'); } catch (e) { fs.appendFileSync(OUT, JSON.stringify({ site: 'lokl', label: re.source, view: view.n, theme, error: String(e.message).split('\n')[0] }) + '\n'); }
      }
    } catch (e) { fs.appendFileSync(OUT, JSON.stringify({ site: 'lokl', label: '전체', view: view.n, theme, error: String(e.message).split('\n')[0].slice(0, 200) }) + '\n'); }
    await ctx.close();
  }
  await b.close();
})();
