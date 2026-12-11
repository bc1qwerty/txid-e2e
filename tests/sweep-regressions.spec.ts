import { test, expect } from '../fixtures';

// Locks in the 2026-08-31 ~ 09-01 full-fleet sweep fixes so they cannot
// silently regress. Each test names the incident it guards against.
// Request-level where possible: fast, no hydration flakes.

test.describe('sweep regressions (2026-09)', () => {
  test('txid.uk sends old explorer paths to www.txid.uk preserving path+query', async ({ request }) => {
    // The explorer's address is www.txid.uk since 2026-12-09 (txid.uk is the front page). Before that this test
    // guarded the opposite hop (www -> apex, 2026-09-01); www now serves the explorer itself.
    const res = await request.get('https://txid.uk/mining?x=1', { maxRedirects: 0 });
    expect(res.status()).toBe(301);
    expect(res.headers()['location']).toBe('https://www.txid.uk/mining?x=1');
    expect((await request.get('https://www.txid.uk/mining?x=1', { maxRedirects: 0 })).status()).toBe(200);
  });

  test('tx.txid.uk has no ghost learn-links.js and links to /articles/', async ({ request }) => {
    // archive 56881a5: the script never existed in any repo's history (404 on
    // every load), and /blog/ links 301-hopped since learn moved to /articles/.
    for (const lang of ['en', 'ko', 'ja']) {
      const html = await (await request.get(`https://tx.txid.uk/${lang}/`)).text();
      expect(html).not.toContain('learn-links.js');
      expect(html).not.toMatch(/learn\.txid\.uk\/[a-z]+\/blog\//);
      expect(html).toContain(`learn.txid.uk/${lang}/articles/what-is-txid/`);
    }
  });

  test('dev.txid.uk actually serves its JetBrains Mono CSS', async ({ request }) => {
    // 지키려는 것: **폰트 CSS 링크가 있고 실제로 200 을 준다.**
    // archive 56881a5: 옛 gh/JetBrains/JetBrainsMono /web/css 경로가 upstream 에서
    // 삭제돼 모든 방문자가 404 를 받고 폴백 폰트를 보고 있었다. 그 재발을 막는 시험이다.
    //
    // ⚠ 2026-09-07 에 폰트를 **셀프호스팅**으로 옮기면서(jsdelivr → /fonts/…) 이 시험이
    //   깨졌다. 사이트는 의도대로 개선됐는데 시험이 옛 구현(jsdelivr URL)을 못 박고
    //   있었던 탓이다. **구현 방식이 아니라 결과를 본다**. 어디서 오든 링크가 있고
    //   200 이면 통과. 상대경로·절대경로 둘 다 받아들이고, 여러 개면 전부 확인한다.
    const origin = 'https://dev.txid.uk';
    const html = await (await request.get(`${origin}/en/`)).text();
    const hrefs = [...html.matchAll(/href="([^"]*jetbrains-mono[^"]*\.css)"/gi)].map((m) => m[1]);
    expect(hrefs.length, 'JetBrains Mono CSS link must be present').toBeGreaterThan(0);
    for (const href of hrefs) {
      const url = href.startsWith('http') ? href : new URL(href, origin).toString();
      expect((await request.get(url)).status(), `${url} must serve 200`).toBe(200);
    }
  });

  test('lokl.txid.uk unknown path returns a real 404 page (not empty body)', async ({ request }) => {
    // VPS Caddy handle_errors + lokl 918ceeb. Before: status 404 with a
    // 0-byte body (blank screen). Status must stay 404, no SPA soft-404.
    const res = await request.get('https://lokl.txid.uk/zzq-e2e-regression', { maxRedirects: 0 });
    expect(res.status()).toBe(404);
    const body = await res.text();
    expect(body).toContain('404');
    expect(body.length).toBeGreaterThan(100);
  });

  test('status.txid.uk serves /site/<slug>/ directly and lists no retired sites', async ({ request }) => {
    // status.txid.uk ced5569: card hrefs lacked trailing slash (301 hop) and
    // /api/sites leaked disabled rows, baking pages for retired unfog/chat/....
    const direct = await request.get('https://status.txid.uk/site/api/', { maxRedirects: 0 });
    expect(direct.status()).toBe(200);

    const sites = await (await request.get('https://status.txid.uk/api/sites')).json();
    const slugs = sites.map((s: { slug: string }) => s.slug);
    // map.txid.uk 은 2026-09-23 에 되살아나 status 에 다시 등록됐다. 목록에서 뺐다.
    for (const retired of ['unfog', 'chat', 'portfolio']) {
      expect(slugs).not.toContain(retired);
    }

    const notFound = await request.get('https://status.txid.uk/site/unfog/', { maxRedirects: 0 });
    expect(notFound.status()).toBe(404);
    expect(await notFound.text()).toContain('404');
  });

  // apex 만 보던 것을 전 호스트로. 헤더는 호스트마다 다른 곳(_headers, Caddy, 미들웨어)에서 나온다.
  const HEADER_HOSTS = [
    'https://txid.uk/', 'https://tools.txid.uk/en/', 'https://tx.txid.uk/en/', 'https://sim.txid.uk/en/',
    'https://dev.txid.uk/en/', 'https://apps.txid.uk/en/', 'https://id.txid.uk/en/', 'https://blog.txid.uk/',
    'https://learn.txid.uk/en/', 'https://news.txid.uk/', 'https://community.txid.uk/', 'https://lokl.txid.uk/',
    'https://status.txid.uk/', 'https://dash.txid.uk/', 'https://ghs.txid.uk/', 'https://txt.txid.uk/',
    'https://map.txid.uk/', 'https://lib.txid.uk/', 'https://shop.txid.uk/login',
  ];
  test('every site sends an enforcing CSP and HSTS', async ({ request }) => {
    const missing: string[] = [];
    for (const url of HEADER_HOSTS) {
      const h = (await request.get(url)).headers();
      if (!h['content-security-policy']) missing.push(`CSP ${url}`);
      if (!h['strict-transport-security']) missing.push(`HSTS ${url}`);
    }
    expect(missing).toEqual([]);
  });

  // canonical 이 다른 주소를 가리키거나 hreflang 이 빠지면 색인이 조용히 무너진다.
  const LOCALIZED = ['tools', 'apps', 'tx', 'sim', 'dev', 'id', 'learn'];
  test('localized sites declare canonical and hreflang alternates', async ({ request }) => {
    const bad: string[] = [];
    for (const site of LOCALIZED) {
      const url = `https://${site}.txid.uk/en/`;
      const html = await (await request.get(url)).text();
      const canon = html.match(/<link[^>]*rel="canonical"[^>]*href="([^"]*)"/)?.[1];
      if (canon !== url) bad.push(`${site}: canonical ${canon}`);
      for (const lang of ['en', 'ko', 'ja', 'x-default']) {
        if (!new RegExp(`hreflang="${lang}"`).test(html)) bad.push(`${site}: hreflang ${lang}`);
      }
    }
    for (const [url, want] of [['https://blog.txid.uk/', 'https://blog.txid.uk/'], ['https://news.txid.uk/', 'https://news.txid.uk']]) {
      const html = await (await request.get(url)).text();
      const canon = html.match(/<link[^>]*rel="canonical"[^>]*href="([^"]*)"/)?.[1];
      if (canon !== want) bad.push(`${url}: canonical ${canon}`);
    }
    expect(bad).toEqual([]);
  });

  test('matrix.txid.uk sends a CSP header', async ({ request }) => {
    // VPS Caddy hygiene fix: JSON-only host had no CSP at all.
    const res = await request.get('https://matrix.txid.uk/_matrix/client/versions');
    expect(res.status()).toBe(200);
    expect(res.headers()['content-security-policy']).toContain("default-src 'none'");
  });

  test('api.txid.uk CORS allows ghs.txid.uk origin', async ({ request }) => {
    // api a3b3993: ghs was missed in the regex→allowlist migration, so the
    // txid-auth widget's fetches from ghs were rejected (4 rejects logged).
    const res = await request.get('https://api.txid.uk/glossary', {
      headers: { Origin: 'https://ghs.txid.uk' },
    });
    expect(res.status()).toBe(200);
    expect(res.headers()['access-control-allow-origin']).toBe('https://ghs.txid.uk');
  });

  test('api.txid.uk root index advertises only real board routes', async ({ request }) => {
    // api a3b3993: the self-doc advertised slug-era comment/vote paths that 404ed.
    const body = await (await request.get('https://api.txid.uk/')).json();
    const board = body.endpoints?.board ?? {};
    const advertised = Object.values(board).join(' ');
    expect(advertised).not.toContain('/board/:slug/posts/:id/comments');
    expect(advertised).toContain('GET /board/posts/:id');
  });

  test('apex homepage leaks no internal work-note comments', async ({ request }) => {
    // txid-web 0c9e1c1: .astro HTML comments ship to prod; two internal memos
    // (favicon history, a11y audit note) were visible in the page source.
    const res = await request.get('https://txid.uk/');
    // 부정 단언뿐이면 오류 페이지도 통과한다.
    expect(res.status()).toBe(200);
    const html = await res.text();
    expect(html).toContain('<title');
    expect(html).not.toContain('a11y 전수');
    expect(html).not.toContain('파비콘 정본');
  });
});
