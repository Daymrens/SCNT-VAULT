import { chromium } from 'playwright';
(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto('http://localhost:3000/inventory/login', { waitUntil: 'domcontentloaded', timeout: 10000 });
  await page.waitForTimeout(2000);
  await page.screenshot({ path: 'D:/PROJECTS/Projects/SCNT WEB/inventory-app/armada/screenshots/c-users-actdr/login-page.png', fullPage: true });
  console.log('Screenshot saved');
  await browser.close();
})();
