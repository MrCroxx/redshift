// Exercise the shipped, self-contained viewer with the network disabled.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { mkdtempSync, rmSync, readFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

async function test(dir) {
  const root = path.join(__dirname, '..');
  const { output } = JSON.parse(
    execFileSync(process.execPath, [path.join(root, 'arena.mjs'), '--series'], {
      cwd: dir,
      encoding: 'utf8',
      env: { ...process.env, REPLAY: 'spectator', REPLAY_CUE: 'combat' },
    }),
  );
  const url = pathToFileURL(path.resolve(dir, output)).href;
  const html = readFileSync(path.resolve(dir, output), 'utf8');
  const { matches } = JSON.parse(html.match(/id="record">([^<]+)/)[1]);
  const { engine } = await import('../engine.js');
  const { playback } = await import('../web/playback.js');
  const log = matches[0],
    wasm = Buffer.from(html.match(/id="core">([^<]+)/)[1], 'base64');
  const tape = playback(engine(wasm, log.setup), log);
  tape.reset();
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    args: [
      '--enable-unsafe-swiftshader',
      ...(process.env.CHROMIUM_ANGLE ? ['--use-angle=' + process.env.CHROMIUM_ANGLE] : []),
    ],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 800 },
      offline: true,
      hasTouch: true,
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 250));
    });
    page.on('request', (r) => {
      if (/^https?:/.test(r.url())) errors.push('external request');
    });
    page.setDefaultTimeout(12500);
    const $ = (s) => page.locator(s);
    const text = (s) => $(s).textContent();
    const click = async (s) => {
      await $(s).click();
      await draw();
    };
    const key = async (code) => {
      await page.keyboard.press(code);
      await draw();
    };
    const draw = () =>
      page.evaluate(
        () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
      );
    const map = async () => {
      await draw();
      return $('#map').evaluate((c) => c.toDataURL());
    };
    const tick = async () => Number(await $('#progress').inputValue());
    const pause = async () => {
      if ((await text('#pause')) !== '▶') await click('#pause');
      await draw();
    };
    const seek = async (t) => {
      await $('#progress').evaluate((el, t) => {
        el.value = t;
        el.dispatchEvent(new Event('input'));
        el.dispatchEvent(new Event('change'));
      }, t);
      await draw();
      assert.equal(await tick(), t);
    };
    const check = async (t, pov = -1) => {
      tape.seek(t);
      for (const s of tape.stats(pov).teams) {
        const selector = s.team ? '#right ' : '#left ';
        if (s.hidden) {
          assert(await $(selector + '.veiled').isVisible());
          assert.match(await text(selector + '.veiled'), new RegExp('目视 ' + s.units.length + '$'));
          assert.equal((await text(selector + '.counters')).replace(/\D/g, ''), '');
          assert.equal(await $('#rail' + s.team + ' [data-unit]').count(), 0);
          continue;
        }
        for (const field of ['materials', 'precision', 'army', 'lost', 'workers']) {
          assert.equal(
            await text(selector + '.number-' + field),
            field === 'workers' ? s.miners + '/' + s.workers : String(s[field]),
          );
        }
      }
    };
    const open = async (file) => {
      await page.goto(file);
      await page.waitForSelector('#loading[hidden]', { state: 'attached' });
      await pause();
    };
    await open(url + '#match=1&cue=start');
    const startWork = log.construction.tick + 2;
    await seek(startWork);
    assert(await $('#rails').isHidden());
    await click('[data-panel="jobs"]');
    await check(startWork);
    assert.equal(
      await $('.job').count(),
      tape.stats().teams.reduce((n, t) => n + t.jobs.length, 0),
    );
    assert.equal(await $(`.job[data-unit="${log.construction.id}"] .eta`).textContent(), '11.8s');
    assert.equal(
      await $(`.job[data-unit="${log.construction.id}"] .meter i`).evaluate((el) => el.style.width),
      '2%',
    );
    assert.match(
      await $('.job .portrait')
        .first()
        .evaluate((e) => getComputedStyle(e).backgroundImage.slice(0, 23)),
      /data:image\/webp/,
    );
    await click('.job[data-unit="9"]');
    assert.match(await text('#choice'), /军工厂.*#9/s);
    await click('#inspect-art');
    assert.equal(await text('#model-title'), '军工厂');
    await key('Escape');
    await key('r');
    assert.equal(await $('#solo').getAttribute('aria-pressed'), 'true');
    await key('r');
    await key('f');
    await page.waitForSelector('#follow.on');
    await key('Escape');
    assert(await $('#choice').isHidden());
    await key('Escape');
    assert(await $('#auto.on').isVisible());
    // Click the same ore bed (83,14) from the fixed overview in both
    // perspectives. Only the real-time observer has its remaining amount.
    await click('#wide');
    for (const pov of [-1, 0]) {
      if (pov === 0) await key('z');
      await page.mouse.click(1029, 212);
      await draw();
      assert.match(await text('#choice'), /天然矿脉/);
      assert.equal(await text('#choice .numbers'), pov === -1 ? '240 / 240' : '? / 240');
    }
    await key('x');
    await click('#auto');
    // A manual camera must move when the simulation is paused. Moving
    // across the map, spinning and zooming cannot consume a single tick.
    await seek(312);
    await check(312);
    const start = await map();
    const drag = async (x, y, x2, y2, button = 'left') => {
      await page.mouse.move(x, y);
      await page.mouse.down({ button });
      await page.mouse.move(x2, y2, { steps: 6 });
      await page.mouse.up({ button });
    };
    await drag(510, 451, 678, 401);
    const moved = await map();
    assert(start !== moved);
    assert(await $('#free.on').isVisible());
    await key('5');
    await drag(610, 452, 761, 389, 'right');
    const rotated = await map();
    assert(moved !== rotated);
    await page.mouse.wheel(0, -290);
    assert(rotated !== (await map()));
    const box = await $('#map').boundingBox();
    await drag(box.x + 12, box.y + 21, box.x + box.width - 18, box.y + 40);
    assert((await map()) !== moved);
    await key('5');
    assert(moved === (await map()), 'saved camera restores the exact footprint');
    await page.keyboard.down('d');
    await draw();
    await page.keyboard.up('d');
    assert(moved !== (await map()));
    assert.equal(await tick(), 312);
    await key('h');
    assert(await $('header').isHidden());
    await key('h');
    assert(await $('header').isVisible());
    await key('v');
    assert.equal(await $('#bars').getAttribute('aria-label'), '全部血条');
    await click('#auto');
    await key('2');
    assert.match(await text('#rail0'), /编制占用/);
    // Exercise cycling while at least two completed guards are in service.
    await seek(970);
    await click('#rail0 [data-cycle="guard"]');
    assert.equal((await text('#choice b')).trim(), '步枪兵');
    const first = await text('#choice .traits .row:first-child small');
    await click('#rail0 [data-cycle="guard"]');
    assert.notEqual(await text('#choice .traits .row:first-child small'), first);
    await seek(815);
    await click('#rail0 [data-cycle="flak"]');
    assert.match(await text('#choice .talents'), /轮射.*防空/);
    assert.match(await text('#choice .parameters'), /装甲.*伤害.*射程/);
    assert.match(await text('#unit-live'), /就绪|装填/);
    await click('#skill-info');
    assert.equal(await $('#skill-info').getAttribute('aria-expanded'), 'true');
    assert(await $('#unit-skills').isVisible());
    await click('#air-zone');
    assert.equal(await $('#air-zone').getAttribute('aria-pressed'), 'true');
    assert.match(await text('#toast'), /对空 8\.5 格/);
    await click('#fire-zone');
    assert.equal(await $('#air-zone').getAttribute('aria-pressed'), 'false');
    assert.equal(await $('#fire-zone').getAttribute('aria-pressed'), 'true');
    await key('r');
    assert.equal(await $('#fire-zone').getAttribute('aria-pressed'), 'false');
    assert.equal(await $('#solo').getAttribute('aria-pressed'), 'true');
    await click('#rail0 [data-cycle="tank"]');
    assert.equal(await $('#solo').getAttribute('aria-pressed'), 'false');
    assert.equal((await text('#choice b')).trim(), '野牛坦克');
    await page.waitForTimeout(760);
    await click('#deselect');
    await page.mouse.dblclick(640, 400);
    await page.waitForSelector('#follow.on');
    await click('#pause');
    await page.waitForFunction(() => +document.querySelector('#progress').value > 820);
    await pause();
    assert.match(await text('#choice'), /野牛坦克/);
    console.log(
      'Queue progress, portraits, unit cycling, hit testing, paused camera, pins and following passed',
    );

    await click('#auto');
    await seek(1110);
    await key('3');
    await check(1110);
    const scrub = await $('#progress').boundingBox();
    const loss = tape.history().events.find((e) => e.type === 'lost');
    await page.mouse.move(
      scrub.x + 5 + ((scrub.width - 10) * loss.tick) / log.tick,
      scrub.y + scrub.height / 2,
    );
    assert.match(await text('#peek'), /损失/);
    const s = tape.stats().teams[0];
    assert.match(await text('#rail0'), new RegExp(s.lossCost + ' / ' + s.lossFine));
    await key('5');
    const originalView = await map();
    await $('#rail0 [data-loss]').first().click();
    await page.waitForSelector('#backmark');
    assert((await tick()) < 1110);
    await seek(1117);
    assert(await $('#backmark').isVisible());
    await click('#backmark');
    assert.equal(await tick(), 1110);
    assert(originalView === (await map()), 'return restores the original manual camera');
    await $('#backmark').evaluate((b) => b.click());
    assert.equal(await tick(), 1110);
    await key('4');
    assert.match(await text('#rail0'), new RegExp('入库\\+' + s.ore));
    await click('#report-open');
    assert.equal(await $('#summary .summary').count(), 2);
    await click('[data-metric="lossCost"]');
    assert.equal(await $('#readout b').first().textContent(), String(s.lossCost));
    await $('#event-tabs button').filter({ hasText: '采集' }).click();
    assert.equal(
      await $('#chronicle button').count(),
      tape.history().events.filter((e) => e.type === 'delivery' || e.type === 'salvaged').length,
    );
    await key('Escape');
    await key('b');
    await $('#graph-range').evaluate((el) => {
      el.value = 30;
      el.dispatchEvent(new Event('input'));
    });
    await click('#graph-seek');
    assert.equal(await tick(), 300);
    await check(300);
    await click('#backmark');
    await key('z');
    // Find an observed enemy from this tape, independent of path timing.
    // Leave seven ticks between the decision and the displayed frame.
    let contact = 0;
    for (let t = 607; t < Math.min(log.tick, 2600); t += 10) {
      tape.seek(t);
      if (tape.stats(0).teams[1].units.length) {
        contact = t;
        break;
      }
    }
    assert(contact > 0);
    await seek(contact);
    await check(contact, 0);
    const enemy = $('#rail1 [data-cycle]').first();
    assert(await enemy.isVisible());
    await enemy.click();
    await draw();
    assert(await $('#solo').isHidden());
    assert.match(await text('#choice'), /仅目视/);
    assert(await $('#fire-zone').isHidden());
    assert(await $('#air-zone').isHidden());
    assert.doesNotMatch(await text('#choice .more-info'), /待产|货舱|装填中/);
    await key('f');
    await seek(80);
    assert(await $('#choice').isHidden());
    assert(!(await $('#follow.on').count()));
    await seek(1117);
    assert.equal(await $('#feed button').count(), 0);
    assert.equal(await $('#pins [aria-pressed=true]').count(), 0);
    for (const selector of ['#pulse-track', '#choice', '#backmark', '#moments', '#damage', '#tactics'])
      assert(await $(selector).isHidden());
    await key('b');
    assert.equal(await $('#summary .summary').count(), 1);
    assert.equal(await $('#readout span').count(), 1);
    assert.equal(await $('#chronicle button').count(), 0);
    assert(await $('#incidents').isHidden());
    await key('Escape');
    await key('c');
    await draw();
    await check(1117, 1);
    await key('x');
    await draw();
    await check(1117);
    assert.equal(await $('#pins [aria-pressed=true]').count(), 1);
    await key('1');
    await seek(25);
    assert.equal(await $('#feed .incident').count(), 0);
    assert.equal(await $('#left .number-lost').textContent(), '0');
    console.log(
      'Report series, event rewind, return, both restricted views and hidden enemy bookkeeping passed',
    );

    for (const [width, height] of [
      [1440, 900],
      [1120, 700],
      [925, 560],
      [840, 548],
      [710, 415],
      [640, 380],
      [390, 844],
      [320, 540],
    ]) {
      await page.setViewportSize({ width, height });
      await draw();
      const blocked = await page.evaluate(() => {
        const list = [
          '#pause',
          '#free',
          '#wide',
          '#matches',
          '#guide-open',
          '#report-open',
          '#eyes button',
          '#boards button',
          '#progress',
          '#map',
        ];
        return [...document.querySelectorAll(list.join(','))]
          .filter((el) => {
            const b = el.getBoundingClientRect();
            return (
              !b.width ||
              b.left < 0 ||
              b.right > innerWidth ||
              b.bottom > innerHeight ||
              !el.contains(document.elementFromPoint(b.left + b.width * 0.5, b.top + b.height * 0.5))
            );
          })
          .map((el) => el.id || el.innerText);
      });
      assert.deepEqual(blocked, [], width + ' px has blocked controls: ' + blocked.join(','));
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await $('[data-panel="jobs"]').tap();
    await $('#rail-switch [data-side="1"]').tap();
    await $('#rail1 .job').first().tap();
    await draw();
    assert(await $('#choice').isVisible());
    assert(await $('#rails').isHidden());
    await $('#report-open').tap();
    assert(await $('#graph-seek').isVisible());
    await $('#report-close').tap();
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(pathToFileURL(path.join(root, 'index.html')).href);
    await click('#pause');
    await page.waitForFunction(() => Number(document.querySelector('#progress').value) > 12);
    await pause();
    const head = await tick();
    await key('Shift+ArrowLeft');
    assert.equal(await tick(), head - 10);
    assert.equal(await $('#progress').getAttribute('max'), String(head));
    await key('Shift+ArrowRight');
    assert.equal(await tick(), head);
    await click('#pause');
    await key('b');
    const frozen = await tick();
    await page.waitForTimeout(350);
    assert.equal(await tick(), frozen);
    await key('Escape');
    await page.waitForFunction((t) => +document.querySelector('#progress').value > t, frozen);
    assert.deepEqual(errors, []);
    console.log('Small-screen controls, touch selection, live rewind and report suspension passed');
  } finally {
    await browser.close();
  }
}

const dir = mkdtempSync(path.join(tmpdir(), 'redshift-spectator-'));
test(dir)
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => rmSync(dir, { recursive: true, force: true }));
