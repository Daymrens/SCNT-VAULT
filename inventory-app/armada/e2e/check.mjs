import { chromium } from 'playwright';
const BASE = 'http://localhost:3000/inventory';
const ROUTES = ['/', '/login', '/inventory', '/suppliers', '/customers', '/resellers', '/sales', '/purchase-orders', '/testers', '/reports', '/pos'];
(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const results = [];
  for (const route of ROUTES) {
    const page = await context.newPage();
    const ce = [], pe = [], ne = [];
    page.on('console', msg => { if (msg.type() === 'error') ce.push(msg.text()); });
    page.on('pageerror', err => { pe.push(err.message); });
    page.on('requestfailed', req => { ne.push(req.url() + ' - ' + (req.failure()?.errorText || 'unknown')); });
    try {
      const resp = await page.goto(BASE + route, { waitUntil: 'domcontentloaded', timeout: 10000 });
      await page.waitForTimeout(3000);
      results.push({ route, status: resp?.status(), finalUrl: page.url(), ce, pe, ne });
    } catch (e) {
      results.push({ route, error: e.message, ce, pe, ne });
    }
    await page.close();
  }
  console.log(JSON.stringify(results, null, 2));
  await browser.close();
})();
