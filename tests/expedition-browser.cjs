// Optional offline WebGL check. Uses the same browser installation as smoke.cjs.
const { verifyRigs } = require('./rig-browser.cjs');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { execFileSync } = require('node:child_process');

async function check(dir) {
  const root = path.join(__dirname, '..');
  const { output, matches } = JSON.parse(
    execFileSync(process.execPath, [path.join(root, 'arena.mjs'), '--series'], {
      cwd: dir,
      env: { ...process.env, REPLAY: 'fronts', REPLAY_CUE: 'combat' },
      encoding: 'utf8',
    }),
  );
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    args: [
      '--enable-unsafe-swiftshader',
      ...(process.env.CHROMIUM_ANGLE ? ['--use-angle=' + process.env.CHROMIUM_ANGLE] : []),
    ],
  });
  try {
    await verifyRigs(browser, path.join(dir, output));
    const page = await browser.newPage({ viewport: { width: 1200, height: 760 }, offline: true });
    page.setDefaultTimeout(13000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 350));
    });
    page.on('request', (r) => {
      if (/^https?:/.test(r.url())) errors.push('Unexpected network request ' + r.url().slice(0, 90));
    });
    const locator = (s) => page.locator(s);
    const paused = async () => {
      if ((await locator('#pause').textContent()) !== '▶') await page.click('#pause');
      await page.waitForFunction(() => document.querySelector('#pause').textContent === '▶');
    };
    const seek = async (t) => {
      await locator('#progress').evaluate((el, t) => {
        el.value = t;
        el.dispatchEvent(new Event('input'));
        el.dispatchEvent(new Event('change'));
      }, t);
      await page.evaluate(
        () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
      );
      assert.equal(await locator('#progress').inputValue(), String(t));
    };
    const layer = async (id) => {
      await page.click('#layers-toggle');
      await page.click('#' + id);
    };
    const team = (id) => page.click('#eyes [data-team="' + id + '"]');
    const file = pathToFileURL(path.resolve(dir, output)).href;
    await page.goto(file);
    await page.waitForSelector('#loading[hidden]', { state: 'attached' });
    assert.equal(await locator('#matches option').count(), 6);
    await page.click('#guide-open');
    const stamp = await locator('#progress').inputValue();
    const { catalogText } = await import('../lexicon.js');
    let total = 0;
    for (const race of ['human', 'shell', 'array']) {
      await page.click('[data-race="' + race + '"]');
      for (const item of await locator('#catalog button').all()) {
        const k = await item.getAttribute('data-kind');
        await item.click();
        assert.equal(await locator('#model-title').textContent(), await item.textContent());
        assert.ok((await locator('#model-code').textContent()).endsWith(catalogText[race][k][2]));
        assert.ok((await locator('#model-stats dt').count()) >= 4);
        // Check the actual WebGL drawing buffer. A model can have a perfectly
        // valid transform yet wind up outside the next guide camera's frustum.
        const ratio = await locator('#specimen').evaluate(
          (canvas) =>
            new Promise((resolve) => {
              requestAnimationFrame(() =>
                requestAnimationFrame(() => {
                  const gl = canvas.getContext('webgl2');
                  const { width: w, height: h } = canvas;
                  const pixels = new Uint8Array(w * h * 4);
                  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
                  let opaque = 0;
                  for (let i = 3; i < pixels.length; i += 4) if (pixels[i] > 240) opaque++;
                  resolve(opaque / (w * h));
                }),
              );
            }),
        );
        assert(ratio > 0.006 && ratio < 0.8, race + ' ' + k + ' opaque area ' + ratio);
        total++;
      }
    }
    assert.equal(total, 92);
    assert.equal(await locator('#progress').inputValue(), stamp);
    await page.mouse.move(340, 275);
    await page.mouse.down();
    await page.mouse.move(488, 383);
    await page.mouse.up();
    await page.click('#turntable-reset');
    await page.keyboard.press('Escape');
    await page.waitForFunction((t) => document.querySelector('#progress').value !== t, stamp);
    await paused();
    assert.deepEqual(errors, []);
    console.log('92 high detail specimens, rotation, playback suspension and resume passed');

    for (const [i, log] of matches.entries()) {
      if (i) {
        // Wait for a new document, not just the select element's optimistic value.
        await page.evaluate(() => (window.lastMatch = true));
        await page.selectOption('#matches', String(i + 1));
        await page.waitForFunction(
          (n) =>
            !window.lastMatch &&
            document.querySelector('#loading')?.hidden &&
            document.querySelector('#matches').value === n,
          String(i + 1),
        );
      }
      await paused();
      assert.equal(await locator('#progress').getAttribute('max'), String(log.tick));
      await seek(log.combat.tick);
      await page.click('#close');
      assert.equal(await locator('#moments').isVisible(), true);
      await page.click('#wide');
      await layer('relief');
      assert.match(await locator('#layer-note').textContent(), /高地/);
      await page.mouse.click(575, 360);
      // The probe paints a bright pin. It must disappear on a second click.
      const checkPin = (expected) =>
        page.waitForFunction((expected) => {
          const c = document.querySelector('#analysis');
          const a = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
          for (let i = 0; i < a.length; i += 4)
            if (a[i] === 255 && a[i + 1] === 243 && a[i + 2] === 202 && a[i + 3] === 255) return expected;
          return !expected;
        }, expected);
      await checkPin(true);
      await page.mouse.click(575, 360);
      await checkPin(false);
      await layer('reception');
      assert.equal(await locator('#signal-sample option').count(), 6);
      await page.mouse.click(575, 360);
      await checkPin(true);
      for (const sample of ['quiet', 'foot', 'cutting', 'siege', 'mimic', 'heavy']) {
        await page.selectOption('#signal-sample', sample);
        await checkPin(true);
      }
      await layer('plain');
      for (const k of ['sound', 'tremor', 'cross', 'transfer', 'ridge']) {
        if (!log[k]) continue;
        const mark = log[k];
        await team(-1);
        await layer(k);
        const full = ['cross', 'transfer', 'ridge'].includes(k);
        await seek(mark.shot ?? mark.exit ?? mark.tick);
        assert.equal(await locator('#eyes .on').getAttribute('data-team'), String(full ? -1 : mark.team));
        assert.equal(await locator('#speed').textContent(), k === 'transfer' ? '1×' : '0.5×');
        assert.equal(await locator('#analysis').isVisible(), true);
        assert.match(
          await locator('#subject').textContent(),
          {
            sound: /空气声/,
            tremor: /地振/,
            cross: /交叉观测.*(脉冲机甲|磁轨炮|瞭望塔|攻城轨炮|共振炮|日蚀炮舰)/,
            transfer: /已离壳/,
            ridge: /高地目视|友军提供目视/,
          }[k],
        );
        if (!full) {
          assert.equal(await locator('#intel').isVisible(), true);
          assert.equal(await locator('#cross').getAttribute('hidden'), '');
          assert.equal(await locator('#ridge').getAttribute('hidden'), '');
          assert.equal(await locator('#orders').isVisible(), false);
        } else if (k === 'ridge') {
          const note = await locator('#layer-note').textContent();
          assert.match(note, mark.high ? /去掉高地/ : /射手无法目视/);
          assert.equal(note.includes('岩壁挡住'), mark.blocked);
        } else if (k === 'transfer') {
          await seek(mark.end);
          assert.match(await locator('#subject').textContent(), /号完成接管/);
        } else if (mark.extended) {
          assert(
            (await locator('#subject').textContent()).includes(
              mark.distance + ' 格 / 常规 ' + mark.range,
            ),
          );
        }
        await team(full ? 0 : 1 - mark.team);
        assert.equal(await locator('#subject').isVisible(), false);
        assert.equal(await locator('#analysis').isVisible(), false);
        assert.equal(await locator('#' + k).getAttribute('hidden'), '');
        await team(-1);
      }
      await seek(log.tick);
      await page.waitForSelector('#result:not([hidden])');
      assert.equal(
        await locator('#result span').textContent(),
        log.result === log.names.length ? '平局' : log.names[log.result] + ' 获胜',
      );
      await page.click('#pause');
      await page.waitForSelector('#result[hidden]', { state: 'attached' });
      assert.ok(Number(await locator('#progress').inputValue()) < log.tick);
      assert.deepEqual(errors, []);
      console.log('Game', i + 1, 'sight lines, marks, team restrictions, outcome and shaders passed');
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('about:blank');
    const crossIndex = matches.findIndex((m) => m.cross);
    assert(crossIndex >= 0);
    await page.goto(file + '#cross');
    await page.waitForSelector('#loading[hidden]', { state: 'attached' });
    assert.equal(await locator('#matches').inputValue(), String(crossIndex + 1));
    assert.equal(await locator('#subject').isVisible(), true);
    await page.click('#guide-open');
    await page.click('[data-race="shell"]');
    await page.click('[data-kind="warden"]');
    assert.match(await locator('#model-copy').textContent(), /伤势/);
    await page.click('#guide-exit');
    await page.goto(pathToFileURL(path.join(root, 'index.html')).href);
    await page.waitForSelector('#loading[hidden]', { state: 'attached' });
    assert.equal(await locator('#matches option').count(), 20);
    await page.waitForFunction(() => document.querySelector('time').textContent !== '00:00');
    assert.deepEqual(errors, []);
    console.log('Deep link, narrow guide and live map selector passed');
    await require('./openings-browser.cjs')(page, dir);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}

const dir = mkdtempSync(path.join(tmpdir(), 'expedition-browser-'));
check(dir)
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => rmSync(dir, { recursive: true, force: true }));
