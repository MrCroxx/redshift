// Optional real browser check. Use PLAYWRIGHT and CHROMIUM to point to local installs.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const { mkdtempSync, readFileSync, rmSync } = require('node:fs');
const { execFileSync } = require('node:child_process');
const { tmpdir } = require('node:os');

(async () => {
  const root = path.join(__dirname, '..');
  // Keep the live and recorded classic openings independent of local exports.
  const dir = mkdtempSync(path.join(tmpdir(), 'redshift-smoke-'));
  process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
  const { output: replay } = JSON.parse(
    execFileSync(process.execPath, [path.join(root, 'arena.mjs')], {
      cwd: dir,
      env: {
        ...process.env,
        FACTIONS: 'classic',
        REPLAY: path.join(dir, 'classic'),
        REPLAY_CUE: 'combat',
      },
      encoding: 'utf8',
    }),
  );
  const html = readFileSync(replay, 'utf8');
  const match = JSON.parse(html.match(/id="record">([^<]+)/)[1]);
  assert([0, 1].includes(match.result));
  const sec = Math.floor(match.tick / 10);
  const endTime = [Math.floor(sec / 60), sec % 60].map((n) => String(n).padStart(2, '0')).join(':');
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    args: [
      '--enable-unsafe-swiftshader',
      ...(process.env.CHROMIUM_ANGLE ? ['--use-angle=' + process.env.CHROMIUM_ANGLE] : []),
    ],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 840, height: 548 }, offline: true });
    page.setDefaultTimeout(20000);
    const errors = [];
    page.on('request', (r) => {
      if (/^https?:/.test(r.url())) errors.push('Unexpected remote request ' + r.url().slice(0, 120));
    });
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    for (const file of ['index.html', replay]) {
      await page.goto(
        pathToFileURL(path.resolve(root, file)).href + (file === 'index.html' ? '#classic' : ''),
      );
      await page.waitForFunction(() => document.querySelector('time').textContent !== '00:00');
      await page.click('#mining');
      await page.waitForFunction(() => document.querySelector('#subject').textContent.includes('切削'));
      await page.waitForFunction(() =>
        document.querySelector('#subject').textContent.includes('满载返程'),
      );
      await page.waitForFunction(() => document.querySelector('#subject').textContent.includes('已交付'));
      await page.click('#again');
      if (file === 'index.html') {
        assert.equal(await page.locator('#tactics').isVisible(), false);
        await page.click('#moments');
        assert.equal(await page.locator('#review button:disabled').count(), 3);
        await page.click('#speed');
        await page.click('#speed');
        await page.waitForSelector('#review [data-report=scan]:enabled', { timeout: 46000 });
        await page.click('#pause');
        let previous = 0;
        for (const [report, pattern] of [
          ['sight', /目视 1.*步枪兵/],
          ['trace', /移动回波.*未知动静/],
          ['scan', /主动扫描.*(?:步兵.*车辆|车辆.*步兵)/],
        ]) {
          await page.click('[data-report="' + report + '"]');
          await page.waitForFunction(
            (p) => new RegExp(p).test(document.querySelector('#brief').textContent),
            pattern.source,
          );
          const current = Number(await page.locator('#progress').inputValue());
          assert(current > previous);
          previous = current;
          assert.equal(await page.locator('#intel').isVisible(), true);
        }
        await page.click('[data-report="scan"]');
        await page.click('[data-team="1"]');
        await page.waitForFunction(() => document.querySelector('#brief').textContent.includes('扫描源'));
        await page.click('[data-team="-1"]');
        await page.waitForSelector('#intel[hidden]', { state: 'attached' });
        await page.click('#again');
      }
      if (file === replay) {
        await page.click('#moments');
        assert.equal(await page.locator('#eyes .on').getAttribute('data-team'), '-1');
        const stamp = await page.locator('time').textContent();
        const [m, s] = stamp.split(':').map(Number);
        assert(m * 60 + s >= Math.floor(match.combat.tick / 10) - 1);
        assert.equal(await page.locator('#progress').getAttribute('max'), String(match.tick));
        assert.equal(await page.locator('#repair').isVisible(), !!match.repair);
        assert.equal(await page.locator('#mining').isVisible(), !!match.mining);
        assert.equal(await page.locator('#tactics').isVisible(), true);
        await page.click('#tactics');
        assert.equal(await page.locator('#speed').textContent(), '0.5×');
        const seek = (tick) =>
          page.locator('#progress').evaluate((input, t) => {
            input.value = t;
            input.dispatchEvent(new Event('input'));
            input.dispatchEvent(new Event('change'));
          }, tick);
        await seek(match.tactics.tick);
        await page.waitForSelector('#orders:not([hidden])');
        const { retreat, helper } = match.tactics;
        const label = await page.locator('#subject').textContent();
        assert(label.includes(retreat.id + ' 号后撤') && label.includes(helper.id + ' 号让位'));
        await page.keyboard.press('ArrowLeft');
        assert.doesNotMatch(await page.locator('#subject').textContent(), /让位/);
        await page.click('[data-team="1"]');
        for (const selector of ['#orders', '#tactics', '#subject'])
          assert.equal(await page.locator(selector).isVisible(), false);
        assert.equal(await page.locator('#speed').textContent(), '1×');
        await page.click('[data-team="-1"]');
        assert.equal(await page.locator('#orders').isVisible(), false);
        await page.click('#tactics');
        await seek(match.tactics.end + 10);
        assert.equal(await page.locator('#orders').isVisible(), false);
        assert.equal(await page.locator('#speed').textContent(), '1×');
        await page.click('#damage');
        assert.equal(await page.locator('#speed').textContent(), '0.5×');
        await page.click('#pause');
        await seek(match.damage.tick);
        assert.match(await page.locator('#subject').textContent(), /失能/);
        await page.keyboard.press('ArrowLeft');
        assert.match(await page.locator('#subject').textContent(), /交火/);
        await page.keyboard.press('ArrowRight');
        assert.equal(await page.locator('#progress').inputValue(), String(match.damage.tick));
        await page.keyboard.press('Shift+ArrowRight');
        assert.equal(await page.locator('#progress').inputValue(), String(match.damage.tick + 10));
        assert.equal(await page.locator('#pause').textContent(), '▶');
        await page.click('[data-team="0"]');
        assert.equal(await page.locator('#damage').isVisible(), false);
        assert.equal(await page.locator('#mining').isVisible(), false);
        assert.equal(await page.locator('#subject').isVisible(), false);
        assert.equal(await page.locator('#speed').textContent(), '1×');
        await page.click('[data-team="-1"]');
        assert.equal(await page.locator('#damage').isVisible(), true);
        assert.equal(await page.locator('#progress').inputValue(), String(match.damage.tick + 10));
        await page.click('#again');
        await page.click('#auto');
      }
      assert(await page.evaluate(() => !!document.querySelector('#field').getContext('webgl2')));
      await page.click('#pause');
      const clock = await page.locator('time').textContent();
      await page.click('#wide');
      assert(await page.locator('#wide.on').count());
      await page.click('#close');
      assert(await page.locator('#close.on').count());
      await page.click('#auto');
      assert.equal(await page.locator('time').textContent(), clock);
      // The user-selected speed survives a rewind. Do not accidentally
      // drop from 4x to 0.5x when testing the second half of the live game.
      for (let n = 0; n < 5 && (await page.locator('#speed').textContent()) !== '4×'; n++)
        await page.click('#speed');
      assert.equal(await page.locator('#speed').textContent(), '4×');
      await page.click('#pause');
      await page.waitForSelector('#result:not([hidden])', { timeout: 100000 });
      assert.equal(await page.locator('#result span').textContent(), match.names[match.result] + ' 获胜');
      assert.equal(await page.locator('time').textContent(), endTime);
      await page.click('#again');
      await page.waitForSelector('#result[hidden]', { state: 'attached' });
      assert.deepEqual(errors, []);
      console.log(file, 'auto-start, pause, cameras, winner and restart passed');
    }
    await page.goto(pathToFileURL(path.join(__dirname, '..', 'showroom.html')).href);
    for (const [i, label] of [
      '登陆场',
      '指挥中心',
      '野牛坦克',
      '军工厂',
      '战术俯视',
      '步枪兵',
      '无人机',
      '工程车',
    ].entries()) {
      await page.click('[data-view="' + i + '"]');
      assert.ok((await page.locator('#label').textContent()).includes(label));
      assert.match(await page.locator('#count').textContent(), /[0-9]+ TRI$/);
    }
    await page.click('#wire');
    assert.equal(await page.locator('#wire').getAttribute('aria-pressed'), 'true');
    await page.click('#wire');
    await page.click('#reset');
    assert.deepEqual(errors, []);
    console.log('showroom.html asset views, wireframe and reset passed');
    await page.goto(pathToFileURL(path.join(__dirname, '..', 'gothic.html')).href);
    await page.click('#fire');
    await page.waitForTimeout(1600);
    const gothicCount = await page.locator('#count').textContent();
    for (let i = 0; i < 5; i++) {
      await page.click('[data-view="' + i + '"]');
      assert.equal(await page.locator('[data-view="' + i + '"]').getAttribute('aria-pressed'), 'true');
    }
    await page.click('#swap');
    assert.notEqual(await page.locator('#count').textContent(), gothicCount);
    await page.click('#swap');
    assert.equal(await page.locator('#count').textContent(), gothicCount);
    await page.click('#wire');
    assert.equal(await page.locator('#wire').getAttribute('aria-pressed'), 'true');
    assert.deepEqual(errors, []);
    console.log('gothic.html comparison, cameras and wireframe passed');
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
