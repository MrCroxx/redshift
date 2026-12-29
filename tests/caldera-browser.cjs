const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const { verifyRigs } = require('./rig-browser.cjs');
const { execFileSync } = require('node:child_process');
const assert = require('node:assert/strict');
const { mkdtempSync, rmSync } = require('node:fs');
const { join, resolve } = require('node:path');
const { tmpdir } = require('node:os');
const { pathToFileURL } = require('node:url');
const root = resolve(__dirname, '..');
async function check(dir) {
  const log = JSON.parse(
    execFileSync(process.execPath, [join(root, 'arena.mjs'), '--ffa', 'airwing', 'foundry', 'rush'], {
      cwd: dir,
      encoding: 'utf8',
      env: { ...process.env, FACTIONS: 'human,shell,array', REPLAY: 'Caldera', REPLAY_CUE: 'opening' },
    }),
  );
  const file = join(dir, log.output);
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    args: [
      '--enable-unsafe-swiftshader',
      ...(process.env.CHROMIUM_ANGLE ? ['--use-angle=' + process.env.CHROMIUM_ANGLE] : []),
    ],
  });
  try {
    // Exercise all three new interceptors and bombers on the same map
    // as the rebuild. Both files are full, independent simulations.
    const flight = JSON.parse(
      execFileSync(
        process.execPath,
        [join(root, 'arena.mjs'), '--ffa', 'airwing', 'survey', 'vanguard'],
        {
          cwd: dir,
          encoding: 'utf8',
          env: { ...process.env, FACTIONS: 'array,human,shell', REPLAY: 'Air', REPLAY_CUE: 'airbattle' },
        },
      ),
    );
    assert(flight.airbattle?.tick > 0);
    await verifyRigs(browser, file, join(dir, flight.output));
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, offline: true });
    page.setDefaultTimeout(12000);
    const issues = [];
    page.on('pageerror', (e) => issues.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') issues.push(m.text().slice(0, 230));
    });
    page.on('request', (r) => {
      if (/^https?:/.test(r.url())) issues.push(r.url().slice(0, 100));
    });
    const $ = (q) => page.locator(q),
      click = async (q) => {
        await $(q).click();
        await page.evaluate(
          () =>
            new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
        );
        assert.deepEqual(issues, []);
      },
      pause = async () => {
        if ((await $('#pause').textContent()) !== '▶') await click('#pause');
      };
    const seek = async (t) => {
      await $('#progress').evaluate((el, t) => {
        el.value = t;
        for (const name of ['input', 'change']) el.dispatchEvent(new Event(name));
      }, t);
      await page.waitForFunction((t) => +document.getElementById('progress').value === t, t);
    };
    async function assertField() {
      // A misplaced camera can leave a flat, empty field under a healthy
      // HUD. Check the compositor output while the decision is paused.
      await page.waitForTimeout(750);
      const shot = await page.screenshot({
        type: 'jpeg',
        quality: 88,
        clip: { x: 515, y: 285, width: 540, height: 330 },
      });
      const { data: pixels } = require('jpeg-js').decode(shot);
      const levels = new Set();
      for (let i = 0; i < pixels.length; i += 4) levels.add(pixels[i + 1]);
      assert(levels.size > 28, 'decision camera must show the battlefield');
    }
    // A hash jump runs earlier than an in-game click, before a camera
    // pose is available from the renderer.
    await page.goto(pathToFileURL(file).href + '#decision');
    await page.waitForSelector('#loading[hidden]', { state: 'attached' });
    assert.equal(+(await $('#progress').inputValue()), log.decision.tick);
    assert(await $('#free.on').isVisible());
    await assertField();
    await page.goto('about:blank');
    await page.goto(pathToFileURL(file).href);
    await page.waitForSelector('#loading[hidden]', { state: 'attached' });
    await pause();
    assert.equal(await $('.score').count(), 3);
    assert.equal(await $('#eyes [data-team]').count(), 4);
    // The filmstrip must preserve the cue time when two markers share a
    // few pixels. The alternative, keyboard-operable list uses the very
    // same actions, and neither surface retains intel from another POV.
    assert(await $('#rails').isHidden());
    assert(await $('#feed').isHidden());
    assert.match(await page.title(), /UTC\+8/);
    assert.equal(await $('#pause').getAttribute('aria-label'), '继续');
    await click('#chapters-open');
    const ids = await $('#chapter-list button').evaluateAll((nodes) =>
      nodes.map((n) => n.dataset.chapter),
    );
    const times = ids.map((k) => log[k === 'moments' ? 'combat' : k].tick);
    assert.deepEqual(
      times,
      times.toSorted((a, b) => a - b),
    );
    assert(ids.includes('crossfire') && ids.includes('expansion') && ids.includes('decision'));
    for (const k of ['cross', 'transfer', 'ridge', 'tremor', 'sound']) {
      if (log[k]) assert.equal(ids.filter((id) => id === k).length, 1);
    }
    await page.keyboard.press('ArrowDown');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.chapter), ids[0]);
    await page.keyboard.press('Escape');
    assert(await $('#chapter-list').isHidden());
    await click('#chapters-open');
    for (const k of ['construction', 'growth', 'unfold', 'dispatch', 'brood', 'linkup']) {
      assert(ids.includes(k));
      await click('[data-chapter="' + k + '"]');
      await pause();
      const mark = log[k];
      assert(Number(await $('#progress').inputValue()) <= mark.tick);
      await seek(Math.floor((mark.tick + mark.end) / 2));
      assert.equal(await $('#clock small').textContent(), await $('#' + k).textContent());
      await assertField();
      await click('#chapters-open');
    }
    await click('[data-chapter="decision"]');
    const { team: commander, tick: commit } = log.decision;
    const report = '#rail' + commander + ' .assessment';
    assert.equal(Number(await $('#progress').inputValue()), commit);
    assert.equal(await $('#pause').getAttribute('aria-label'), '继续');
    assert.equal(await $('#eyes .on').getAttribute('data-team'), String(commander));
    assert(await $(report).isVisible());
    assert.match(await $(report).textContent(), /迎战|重整/);
    assert.equal(await $('.assessment').count(), 1);
    assert(await $('#free.on').isVisible());
    await assertField();
    // Rush commanders may commit their scout to the column.
    await click(report + ' [data-plan="goal"]');
    assert.equal(Number(await $('#progress').inputValue()), commit);
    await click('#eyes [data-team="' + ((commander + 1) % 3) + '"]');
    assert.equal(await $(report).count(), 0);
    assert.equal(await $('#decision').isVisible(), false);
    await page.keyboard.press('x');
    await click('[data-panel=""]');
    await click('#auto');
    await click('#chapters-open');
    await click('[data-chapter="crossfire"]');
    await pause();
    assert(await $('#chapter-list').isHidden());
    assert(Math.abs(log.crossfire.tick - Number(await $('#progress').inputValue())) <= 18);
    await click('#guide-open');
    const frozen = await $('#progress').inputValue();
    for (const [f, phase] of [
      ['human', '铰接装配'],
      ['shell', '自行生长'],
      ['array', '翻起支架'],
    ]) {
      await click('#races [data-race="' + f + '"]');
      await click('#catalog [data-kind="lab"]');
      if (await $('#site-study').isHidden()) await click('#turntable-build');
      for (const value of [1000, 425]) {
        await $('#site-progress').evaluate((input, v) => {
          input.value = v;
          input.dispatchEvent(new Event('input'));
        }, value);
        await page.waitForFunction(
          (s) => document.getElementById('site-phase').textContent === s,
          value === 1000 ? '建成' : phase,
        );
        assert.equal(await $('#site-play').textContent(), '继续');
      }
      await click('#site-play');
      await page.waitForFunction(() => +document.querySelector('#site-progress').value > 425);
      await click('#catalog [data-kind="truck"]');
      assert(await $('#turntable-build').isHidden());
      assert(await $('#site-study').isHidden());
      assert(await $('#turntable-line').isHidden());
      await click('#catalog [data-kind="factory"]');
      await click('#turntable-line');
      for (const value of [1000, 750, 0, 1000]) {
        await $('#site-progress').evaluate((input, v) => {
          input.value = v;
          input.dispatchEvent(new Event('input'));
        }, value);
        await page.waitForFunction(
          (v) => document.getElementById('site-ratio').textContent === v / 10 + '%',
          value,
        );
        if (value === 1000) assert.equal(await $('#site-phase').textContent(), '交付');
        if (value === 750)
          assert.equal(
            await $('#site-phase').textContent(),
            { human: '压合装甲', shell: '鹦鹉螺出腔', array: '吊装机体' }[f],
          );
      }
      assert.equal(await $('#site-play').textContent(), '重播');
      await click('#site-play');
      await page.waitForFunction(() => +document.getElementById('site-progress').value < 500);
      await click('#turntable-line');
      assert(await $('#site-study').isHidden());
    }
    await click('#guide-exit');
    assert.equal(await $('#progress').inputValue(), frozen);
    console.log(
      'Chapter order, shortcuts and interactive construction without advancing the match passed',
    );
    for (const key of ['crossfire', 'expansion', 'rebuild']) {
      await click('#' + key);
      await pause();
      const dt = log[key].tick - Number(await $('#progress').inputValue());
      assert(dt >= 0 && dt <= 26);
      assert.equal(await $('#clock small').textContent(), await $('#' + key).textContent());
    }
    // A destruction in the lead-in must not steal a user-selected camera.
    await click('#pause');
    await page.waitForFunction(
      (t) => +document.querySelector('#progress').value >= t,
      log.rebuild.tick + 2,
    );
    await pause();
    assert.equal(await $('#clock small').textContent(), '基地重建');
    await click('#auto');
    assert.equal(await $('#clock small').textContent(), 'REPLAY');
    await seek(log.expansion.tick + 10);
    await page.keyboard.press('1');
    if (await $('#rails').isHidden()) await page.keyboard.press('1');
    await click('#rail-switch [data-side="' + log.expansion.team + '"]');
    await click('.job[data-unit="' + log.expansion.id + '"]');
    assert.match(await $('#choice').textContent(), /建造|施工/);
    await page.keyboard.press('Escape');
    await seek(log.crossfire.tick);
    for (const team of [0, 1, 2]) {
      await click('#eyes [data-team="' + team + '"]');
      assert.equal(await $('.score .veiled:not([hidden])').count(), 2);
      assert(await $('#crossfire').isHidden());
      assert(await $('#expansion').isHidden());
      for (const key of ['rebuild', 'construction', 'growth', 'unfold', 'dispatch', 'brood', 'linkup']) {
        assert(await $('#' + key).isHidden());
      }
      assert.equal(await $('#clock small').textContent(), 'REPLAY');
      assert(await $('#chapters').isHidden());
      assert.equal(await $('#chapter-list').textContent(), '');
      assert.equal(await $('#cuts [data-label]').count(), 0);
      assert.equal(await $('#cuts [aria-label]').count(), 0);
      assert.equal(await $('#eyes [aria-pressed=true]').getAttribute('data-team'), String(team));
      assert.equal(await $('#feed').textContent(), '');
      await page.keyboard.press('b');
      assert.equal(await $('#summary .summary').count(), 1);
      assert.equal(await $('#chronicle .incident').count(), 0);
      await page.keyboard.press('Escape');
    }
    await page.keyboard.press('x');
    await page.keyboard.press('b');
    assert.equal(await $('#summary .summary').count(), 3);
    assert((await $('#chronicle .incident').count()) > 0);
    await page.keyboard.press('Escape');
    await seek(log.tick);
    assert.equal(log.result, 1);
    // A unique controller keeps its scoreboard name. The four opening
    // mirrors also exercise colour + faction for duplicate names.
    assert.equal(log.names[log.result], 'Foundry');
    assert.equal(await $('#result span').textContent(), 'Foundry 获胜');
    assert.equal(await $('#end-stats tbody tr').count(), 3);
    await click('#eyes [data-team="2"]');
    assert.equal(await $('#end-stats tbody tr').count(), 1);
    await page.keyboard.press('x');
    // Include near-final four-digit resource stocks and an eliminated
    // faction. Check real pointer targets, not merely their CSS visibility.
    await seek(log.tick - 92);
    await click('#auto');
    if (await $('#rails').isVisible()) await click('[data-panel=""]');
    for (const [width, height] of [
      [1920, 1080],
      [1541, 930],
      [1440, 900],
      [1341, 820],
      [1281, 800],
      [1024, 720],
      [926, 640],
      [844, 390],
      [701, 365],
      [640, 360],
      [390, 844],
      [320, 540],
    ]) {
      await page.setViewportSize({ width, height });
      const status = await page.evaluate(async () => {
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        const controls = document.querySelectorAll(
          '#tools button,#progress,#controls nav button,#map,#eyes button,#boards button,.score button,#cuts button',
        );
        const misses = [];
        for (const el of controls) {
          const r = el.getBoundingClientRect();
          if (!r.width || !r.height) continue;
          const x = r.left + r.width / 2,
            y = r.top + r.height / 2;
          if (
            r.left < 0 ||
            r.right > innerWidth ||
            r.top < 0 ||
            r.bottom > innerHeight ||
            !el.contains(document.elementFromPoint(x, y))
          )
            misses.push(el.id || el.className || el.innerText);
        }
        const strip = document.getElementById('cuts').getBoundingClientRect();
        const cue = document.getElementById('crossfire').getBoundingClientRect();
        return { misses, x: (cue.left + cue.width / 2 - strip.left) / strip.width };
      });
      assert.deepEqual(status.misses, [], width + ' px has a clipped or occluded control');
      assert(
        Math.abs(status.x - log.crossfire.tick / log.tick) < 0.0001,
        width + ' px has a displaced cue at ' + status.x,
      );
    }
    await click('#chapters-open');
    await click('[data-chapter="expansion"]');
    await pause();
    assert(Math.abs(log.expansion.tick - Number(await $('#progress').inputValue())) <= 28);
    await page.setViewportSize({ width: 1440, height: 900 });
    await seek(0);
    await page.waitForFunction(() => !document.querySelector('.score.eliminated'));
    assert.equal(await $('.score.eliminated').count(), 0);
    assert.deepEqual(issues, []);
    console.log('Three observers, expansion, crossfire, rewind and final result passed');
    await page.goto(pathToFileURL(join(root, 'codex.html')).href);
    await page.waitForSelector('.item');
    assert.equal(await $('#name').textContent(), '军工厂');
    assert(await $('#scrub').isVisible());
    let count = 0,
      lines = 0,
      sites = 0;
    const inspect = async () => {
      await page.evaluate(
        () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
      );
      assert.deepEqual(issues, []);
    };
    for (const f of ['human', 'shell', 'array']) {
      await click('nav [data-faction="' + f + '"]');
      const ids = await $('.item').evaluateAll((nodes) => nodes.map((n) => n.dataset.entry));
      for (const id of ids) {
        await click('.item[data-entry="' + id + '"]');
        assert.equal(await $('.item[aria-pressed=true]').getAttribute('data-entry'), id);
        assert((await $('#name').textContent()).length >= 2);
        assert((await $('#facts dt').count()) >= 4);
        assert((await $('#projects [data-tech]').count()) > 0);
        assert.equal(await $('#all-projects').textContent(), '全部 16');
        await click('[data-mode=action]');
        await inspect();
        count++;
        const production = await $('[data-mode=action]').textContent();
        if (['出兵', '起飞'].includes(production)) {
          lines++;
          await page.setViewportSize({ width: 390, height: 844 });
          for (const v of [910, 1000, 355, 350, 0, 1000]) {
            await $('#time').evaluate((e, v) => {
              e.value = v;
              e.dispatchEvent(new Event('input'));
            }, v);
            await inspect();
            assert.equal(await $('#percent').textContent(), Math.floor(v / 10) + '%');
            if (v === 1000)
              assert.equal(await $('#phase').textContent(), production === '起飞' ? '升空' : '交付');
          }
          await click('#pause');
          await page.waitForFunction(() => +document.getElementById('time').value < 500);
          await click('[data-mode=idle]');
          assert(await $('#scrub').isHidden());
          await page.setViewportSize({ width: 1440, height: 900 });
        }
        if (await $('[data-mode=build]').isVisible()) {
          await click('[data-mode=build]');
          sites++;
          for (const v of [430, 1000, 150]) {
            await $('#time').evaluate((e, v) => {
              e.value = v;
              e.dispatchEvent(new Event('input'));
            }, v);
            await inspect();
            assert.equal(await $('#percent').textContent(), v / 10 + '%');
          }
        }
      }
    }
    assert.equal(count, 92);
    assert.equal(sites, 39);
    assert.equal(lines, 6);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.keyboard.press('/');
    await page.keyboard.type('bulwark');
    await page.keyboard.press('Enter');
    assert.equal(await $('#name').textContent(), '锤头贝');
    await click('#all-projects');
    assert.equal(await $('#projects [data-tech]').count(), 16);
    await click('[data-tech=sorting]');
    assert.match(await $('#experiment').textContent(), /45 秒.*2 秒/);
    await click('[data-tech=mastery]');
    assert.match(await $('#experiment').textContent(), /65 秒.*攻城螺/);
    assert.match(await $('#lab').textContent(), /蜕壳巢/);
    await click('[data-tech=specialty]');
    assert.match(await $('#experiment').textContent(), /70 秒/);
    assert((await $('#facts dd.up').count()) >= 1);
    await click('#source button');
    assert.equal(await $('#name').textContent(), '孵化巢');
    await inspect();
    console.log('Offline codex, 92 entries, 39 sites and six reversible production lines passed');
  } finally {
    await browser.close();
  }
}
const dir = mkdtempSync(join(tmpdir(), 'redshift-caldera-'));
check(dir)
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => rmSync(dir, { recursive: true, force: true }));
