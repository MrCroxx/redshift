const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');

// Use the same offline browser and error listeners as the full series.
module.exports = async function openings(page, dir) {
  const { output, matches } = JSON.parse(
    execFileSync(process.execPath, [join(__dirname, '../arena.mjs'), '--openings'], {
      cwd: dir,
      encoding: 'utf8',
      env: {
        ...process.env,
        FACTIONS: 'shell,shell',
        BATTLEFIELD: 'basin',
        REPLAY: 'Openings',
        REPLAY_CUE: 'incursion',
      },
    }),
  );
  assert.match(output, /Openings-\d{8}-\d{6}-\d{3}/);
  const file = pathToFileURL(join(dir, output)).href;
  const $ = (q) => page.locator(q);
  async function loaded(n) {
    await page.waitForFunction(
      (i) =>
        !window.previousMatch &&
        document.querySelector('#loading')?.hidden &&
        document.querySelector('#matches').value === String(i),
      n,
    );
  }
  const active = $('#matches option:checked');
  const switchTo = async (n) => {
    await page.evaluate(() => (window.previousMatch = true));
    await page.selectOption('#matches', String(n));
    await loaded(n);
  };
  const chapter = async (k) => {
    await page.click('#chapters-open');
    await page.click('[data-chapter="' + k + '"]');
  };
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(file);
  await loaded(1);
  assert.equal(await $('#matches option').count(), 4);
  assert.match(await active.textContent(), /快攻 \/ 抢矿/);
  const [first, second, third, fourth] = matches;
  assert.deepEqual(first.setup, second.setup);
  assert.deepEqual(second.setup, third.setup);
  assert.deepEqual(third.setup, fourth.setup);
  assert.equal(first.result, 0);
  assert.equal(second.result, 1);
  assert(Math.abs(Number(await $('#progress').inputValue()) - first.incursion.tick) < 25);
  await chapter('mobilize');
  await page.waitForFunction(() => document.querySelector('#rail0')?.textContent.includes('赶工'));
  await page.click('#eyes [data-team="1"]');
  assert(!/快攻/.test(await $('#matches').textContent()));
  assert(!/快攻/.test(await $('#matches').getAttribute('title')));
  assert(!/赶工/.test(await $('#rail0').textContent()));
  for (const id of ['mobilize', 'incursion', 'research', 'advanced']) {
    assert(await $('#' + id).isHidden());
  }
  await page.click('#eyes [data-team="-1"]');
  assert.match(await active.textContent(), /快攻/);
  await switchTo(2);
  assert.match(await active.textContent(), /快攻 \/ 固守/);
  assert(Math.abs(Number(await $('#progress').inputValue()) - second.incursion.tick) < 25);
  await chapter('research');
  assert.equal(Number(await $('#progress').inputValue()), second.research.tick);
  assert.equal(await $('#pause').getAttribute('aria-label'), '继续');
  assert.equal(await $('[data-panel="economy"]').getAttribute('aria-pressed'), 'true');
  assert.match(await $('#rail0').textContent(), /赶工精材−6/);
  assert.match(await $('#rail1').textContent(), /完成研究1/);
  assert(await $('#rail1 .unlocked').isVisible());
  assert(await $('#advanced').isHidden());
  await switchTo(3);
  assert.match(await active.textContent(), /抢矿 \/ 固守/);
  assert(await $('#mobilize').isHidden());
  assert(third.advanced);
  await chapter('advanced');
  assert(Math.abs(Number(await $('#progress').inputValue()) - third.advanced.tick) < 25);
  await switchTo(4);
  assert.match(await active.textContent(), /抢矿 \/ 抢矿/);
  await chapter('advanced');
  assert(Math.abs(Number(await $('#progress').inputValue()) - fourth.advanced.tick) < 25);
  await $('#progress').evaluate((el) => {
    el.value = el.max;
    el.dispatchEvent(new Event('input'));
    el.dispatchEvent(new Event('change'));
  });
  await $('#result').waitFor({ state: 'visible' });
  assert.match(await $('#result span').textContent(), /蓝方 · 寄居种 获胜/);
  await page.goto('about:blank');
  await page.goto(file + '#research');
  await loaded(matches.findIndex((m) => m.research) + 1);
  assert.equal(Number(await $('#progress').inputValue()), matches.find((m) => m.research).research.tick);
  console.log(
    'Same-map openings, private spending, live industry, first research and fielded technology passed',
  );
};
