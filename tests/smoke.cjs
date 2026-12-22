// Optional real browser check. Use PLAYWRIGHT and CHROMIUM to point to local installs.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    args: ['--enable-unsafe-swiftshader'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 840, height: 548 } });
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    for (const file of ['index.html', 'match.html']) {
      await page.goto(pathToFileURL(path.join(__dirname, '..', file)).href);
      await page.waitForFunction(() => document.querySelector('time').textContent !== '00:00');
      assert.equal(await page.locator('button').count(), 7);
      assert(await page.evaluate(() => !!document.querySelector('#field').getContext('webgl2')));
      await page.click('#pause');
      const clock = await page.locator('time').textContent();
      await page.click('#wide');
      assert(await page.locator('#wide.on').count());
      await page.click('#auto');
      assert.equal(await page.locator('time').textContent(), clock);
      await page.click('#speed');
      await page.click('#speed');
      await page.click('#pause');
      await page.waitForSelector('#result:not([hidden])', { timeout: 100000 });
      assert.equal(await page.locator('#result span').textContent(), 'Foundry 获胜');
      assert.equal(await page.locator('time').textContent(), '01:27');
      await page.click('#again');
      await page.waitForSelector('#result[hidden]', { state: 'attached' });
      assert.deepEqual(errors, []);
      console.log(file, 'auto-start, pause, cameras, winner and restart passed');
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
