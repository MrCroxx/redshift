const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const { execFileSync } = require('node:child_process');
const { readFileSync, mkdtempSync, rmSync } = require('node:fs');
const { join, resolve } = require('node:path');
const { tmpdir } = require('node:os');
const { pathToFileURL } = require('node:url');

const root = resolve(__dirname, '..');
async function run(dir) {
  const env = { ...process.env, REPLAY: 'Recon', REPLAY_CUE: 'response' };
  delete env.FACTIONS;
  delete env.BATTLEFIELD;
  const { output } = JSON.parse(
    execFileSync(process.execPath, [join(root, 'arena.mjs'), '--recon'], {
      cwd: dir,
      env,
      encoding: 'utf8',
    }),
  );
  assert.match(output, /^Recon-\d{8}-\d{6}-\d{3}\.html$/);
  const path = join(dir, output);
  const { matches } = JSON.parse(readFileSync(path, 'utf8').match(/id="record">([^<]+)/)[1]);
  assert.equal(matches.length, 6);
  assert.deepEqual(matches[0].setup, matches[1].setup);
  assert(matches[0].response.tick < matches[1].response.tick);
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    args: [
      '--enable-unsafe-swiftshader',
      ...(process.env.CHROMIUM_ANGLE ? ['--use-angle=' + process.env.CHROMIUM_ANGLE] : []),
    ],
  });
  try {
    const page = await browser.newPage({ offline: true, viewport: { width: 1440, height: 900 } });
    const issues = [];
    page.setDefaultTimeout(15000);
    page.on('pageerror', (e) => issues.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') issues.push(m.text().slice(0, 180));
    });
    page.on('request', (r) => {
      if (/^https?:/.test(r.url())) issues.push(r.url().slice(0, 150));
    });
    const $ = (s) => page.locator(s),
      click = (s) => $(s).click(),
      text = (s) => $(s).textContent();
    const tick = async () => Number(await $('#progress').inputValue());
    const ready = async (index) =>
      page.waitForFunction(
        (i) =>
          document.querySelector('#loading')?.hidden &&
          document.querySelector('#matches')?.value === String(i + 1),
        index,
      );
    const go = async (i, chapter) => {
      const url = pathToFileURL(path).href + (chapter ? '#match=' + (i + 1) + '&cue=' + chapter : '');
      // A same-file hash change reloads the viewer asynchronously.
      if (page.url().startsWith('file:')) await page.goto('about:blank');
      await page.goto(url);
      await ready(i);
    };
    const defending = ['高射炮台', '高射炮台', '袭扰分矿', '翼巢', '压制研发区', '尖刺塔'];
    const signals = ['频谱截收', null, '飞行尾流', null, '视差回波', '地层作业'];
    for (const [i, m] of matches.entries()) {
      await go(i, i ? 'response' : null);
      const team = m.response.team;
      assert.equal(await tick(), m.response.tick);
      assert.equal(await $('#eyes .on').getAttribute('data-team'), String(team));
      assert.equal(await $('#pause').getAttribute('aria-label'), '继续');
      assert.equal(await $('.assessment').count(), 1);
      assert.equal(await text('[data-reference=receipt] b'), defending[i]);
      assert.equal(await $('#rail' + (1 - team) + ' .briefing').count(), 0);
      assert.equal(await $('#chapter-list [data-chapter=airbattle]').count(), 0);
      if (i === 0) {
        assert.equal(await text('[data-reference=receipt] span'), '已派工');
        assert.equal(await text('[data-reference=evidence] b'), '起降平台');
        assert.doesNotMatch(await text('#matches option:checked'), /空袭/);
        await click('[data-plan=scout]');
        assert.equal(await tick(), m.response.tick);
        await click('[data-reference=receipt]');
        await click('[data-reference=evidence]');
        assert.equal(await tick(), m.discovery.tick);
        assert.equal(await $('[data-reference=receipt]').count(), 0);
        assert.match(await text('.briefing'), /布置防空/);
        await click('#backmark');
        assert.equal(await tick(), m.response.tick);
        await click('#eyes [data-team="1"]');
        assert.equal(await $('#rail0 .briefing').count(), 0);
        assert.equal(await $('#backmark').isVisible(), false);
        await click('#eyes [data-team="-1"]');
        assert.match(await text('#matches option:checked'), /空袭/);
        await click('#chapters-open');
        for (const key of ['discovery', 'response', 'signature', 'airbattle'])
          assert.equal(await $('#chapter-list [data-chapter=' + key + ']').count(), 1);
        await click('[data-chapter=airbattle]');
        assert(Math.abs((await tick()) - m.airbattle.tick) < 35);
      }
      if (signals[i]) {
        await go(i, 'signature');
        assert.equal(await tick(), m.signature.tick);
        const reports = await $('.observation small').allTextContents();
        const row = reports.find((r) => r.includes(signals[i]));
        assert(row && row.startsWith('归属未知'), String(i) + ' ' + reports.join());
        assert.equal(await $('#rail' + (1 - team) + ' .observation').count(), 0);
        await click('.observation:has-text("' + signals[i] + '")');
        assert.equal(await tick(), m.signature.tick);
      }
      assert.deepEqual(issues, []);
    }
    console.log(
      'Six offline scouting matches, perspective changes, air combat, all four classified signals and evidence rewinds passed',
    );

    await page.goto(pathToFileURL(join(root, 'codex.html')).href + '#human/condor/payload');
    await page.waitForSelector('#shelf .item');
    assert.equal(await text('#name'), '信天翁轰炸机');
    assert.match(await text('#experiment'), /解锁信天翁轰炸机/);
    await page.setViewportSize({ width: 390, height: 844 });
    async function visibleItem() {
      await page.waitForFunction(() => {
        const item = document.querySelector('#shelf [aria-pressed=true]');
        if (!item) return false;
        const { left, right } = item.getBoundingClientRect();
        return (
          left >= document.querySelector('.query').getBoundingClientRect().right - 1 &&
          right <= innerWidth + 1
        );
      });
    }
    await visibleItem();
    await click('[data-category=research]');
    assert.equal(await $('#shelf [data-project]').count(), 16);
    await visibleItem();
    for (const [f, label, tech] of [
      ['shell', '酸囊水母', '腐蚀液囊'],
      ['array', '日蚀炮舰', '聚束透镜'],
      ['human', '信天翁轰炸机', '滑翔炸弹'],
    ]) {
      await click('[data-faction=' + f + ']');
      assert.equal(
        await text('#shelf [aria-pressed=true]'),
        tech + (await text('#shelf [aria-pressed=true] .serial')),
      );
      assert((await text('#experiment')).includes('解锁' + label));
      assert.equal(await text('#name'), label);
      await visibleItem();
    }
    await click('#shelf [data-project=avionics]');
    assert.match(await text('#basis'), /高速巡航/);
    assert((await $('#facts dd.up').count()) > 0);
    await click('[data-category=air]');
    assert.equal(await $('#shelf .item').count(), 5);
    await click('[data-faction=shell]');
    assert.equal(await $('#shelf .item').count(), 4);
    await page.keyboard.press('/');
    await $('#find').fill('勘探巢');
    await page.keyboard.press('Enter');
    assert.equal(await text('#name'), '勘探巢');
    assert.match(await text('#profile'), /采掘/);
    await $('#find').fill('轰炸机');
    assert.equal(await $('#shelf [data-entry]').count(), 3);
    assert.equal(await $('#shelf [data-project=payload]').count(), 3);
    for (const [term, label] of [
      ['野牛', '野牛坦克'],
      ['电磁坦克', '野牛坦克'],
      ['阵列 截击机', '剃刀翼'],
      ['寄居种 轰炸机', '酸囊水母'],
      ['滑翔炸弹', '信天翁轰炸机'],
    ]) {
      await $('#find').fill(term);
      await page.keyboard.press('Enter');
      assert.equal(await text('#name'), label);
      await visibleItem();
    }
    assert.deepEqual(issues, []);
    console.log('Catalogue mobile shelf, cross-faction unlocks, filters, search and flight stats passed');
  } finally {
    await browser.close();
  }
}
const dir = mkdtempSync(join(tmpdir(), 'redshift-scouting-'));
run(dir)
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => rmSync(dir, { recursive: true, force: true }));
