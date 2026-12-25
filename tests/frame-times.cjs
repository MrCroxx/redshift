// Measure an exported offline match, never a synthetic render loop.
// Example: START=300 SPEED=4 SLOW=4 node tests/frame-times.cjs path/to/replay.html
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const { pathToFileURL } = require('node:url');
const { resolve } = require('node:path');
const { START, SPEED, SLOW, MATCH, CHROMIUM, CHROMIUM_ANGLE, WARM, MS, MODES } = process.env;

async function run(file) {
  const browser = await chromium.launch({
    executablePath: CHROMIUM,
    args: ['--enable-unsafe-swiftshader', ...(CHROMIUM_ANGLE ? ['--use-angle=' + CHROMIUM_ANGLE] : [])],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 2,
      offline: true,
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    if (+SLOW > 1)
      await (
        await page.context().newCDPSession(page)
      ).send('Emulation.setCPUThrottlingRate', { rate: +SLOW });
    await page.addInitScript(() => {
      const schedule = window.requestAnimationFrame.bind(window);
      let calls = 0;
      const proto = WebGL2RenderingContext.prototype;
      for (const key of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
        const draw = proto[key];
        proto[key] = function (...a) {
          calls++;
          return draw.apply(this, a);
        };
      }
      window.samples = [];
      window.requestAnimationFrame = (cb) =>
        schedule((t) => {
          const start = performance.now();
          cb(t);
          if (calls) samples.push({ time: t, cpu: performance.now() - start, calls });
          calls = 0;
        });
    });
    const opened = performance.now();
    await page.goto(pathToFileURL(resolve(file)).href + '#match=' + (MATCH || 1));
    await page.waitForSelector('#loading[hidden]', { state: 'attached', timeout: 90000 });
    console.log('Load time (ms)', Math.round(performance.now() - opened));
    const seek = (tick) =>
      page.evaluate((t) => {
        const el = document.querySelector('#progress'),
          a = performance.now();
        el.value = t;
        el.dispatchEvent(new Event('input'));
        el.dispatchEvent(new Event('change'));
        return Math.round(performance.now() - a);
      }, tick);
    const start =
      START != null
        ? Number(START)
        : await page.evaluate(() => {
            const record = JSON.parse(document.getElementById('record').textContent);
            const match = record.matches?.[document.querySelector('#matches').selectedIndex] ?? record;
            return Math.max(1, (match.combat?.tick ?? 600) - 25);
          });
    for (const mode of (MODES || 'auto,wide,close').split(',')) {
      if (!['auto', 'wide', 'close'].includes(mode)) throw Error('Invalid camera mode: ' + mode);
      await seek(start);
      await page.evaluate(
        ([mode, speed]) => {
          for (let n = 0; n < 5 && document.querySelector('#speed').textContent !== speed + '×'; n++)
            document.querySelector('#speed').click();
          document.getElementById(mode).click();
          document.getElementById('pause').click();
        },
        [mode, SPEED || 1],
      );
      await page.waitForTimeout(Number(WARM ?? 950));
      await page.evaluate(() => {
        samples.length = 0;
      });
      await page.waitForTimeout(Number(MS ?? 8400));
      const frames = await page.evaluate(() => samples);
      if (frames.length < 3) throw Error('No frames captured. Check START or the replay path.');
      const times = frames.slice(1).map((f, i) => f.time - frames[i].time);
      const at = (list, p) => +list.toSorted((a, b) => a - b)[Math.floor((list.length - 1) * p)].toFixed(1);
      console.log({
        mode,
        start,
        fps: +((1000 * times.length) / (frames.at(-1).time - frames[0].time)).toFixed(1),
        p95ms: at(times, 0.95),
        maxMs: at(times, 1),
        cpu95ms: at(
          frames.map((f) => f.cpu),
          0.95,
        ),
        longFrames: times.filter((t) => t > 50.1).length,
        drawCalls: at(
          frames.map((f) => f.calls),
          0.5,
        ),
      });
    }
    const end = await page.locator('#progress').evaluate((el) => +el.max);
    const times = [];
    for (const f of [0.85, 0.19, 0.71, 0.24, 0.91, 0.5]) times.push(await seek(Math.round(f * end)));
    console.log('Six seek times (ms)', times);
    if (errors.length) throw Error(errors.join('\n'));
  } finally {
    await browser.close();
  }
}
run(process.argv[2]).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
