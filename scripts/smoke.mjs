/* smoke.mjs — headless check for Nightshift.
 *
 *   node scripts/smoke.mjs <url> [--out shot.png] [--steps 80]
 *
 * A canvas app fails silently: one thrown error and you get an empty frame on a
 * page that still looks fine. This loads the page and fails on any console error
 * or page error, then drives one full day-and-night down BOTH forks — a calm
 * night (wind-down) and a short night (late screens) — because the evening fork
 * is mutually exclusive, so no single run visits every station. It checks that
 * every station fired across the two runs and writes a screenshot.
 *
 * LOOK AT THE SCREENSHOT. Occlusion, label collisions and plates landing on
 * empty ground do not raise errors.
 *
 * Requires playwright:  npm i -D playwright && npx playwright install chromium
 * Exits 1 on any failure, so it can gate a commit.
 */
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

let chromium;
try {
  const req = createRequire(pathToFileURL(process.cwd() + '/'));
  chromium = req('playwright').chromium;
} catch {
  try {
    ({ chromium } = await import('playwright'));
  } catch {
    console.error('playwright not found. From your project directory, run:');
    console.error('  npm i -D playwright && npx playwright install chromium');
    console.error('Or skip this check and open index.html in a browser instead.');
    process.exit(2);
  }
}

const args = process.argv.slice(2);
const url = args.find((a) => !a.startsWith('--'));
const flag = (name, dflt) => {
  const i = args.indexOf('--' + name);
  return i >= 0 && args[i + 1] ? args[i + 1] : dflt;
};
if (!url) {
  console.error('usage: node scripts/smoke.mjs <url> [--out shot.png] [--steps 80]');
  process.exit(2);
}

const out = flag('out', 'smoke.png');
const maxSteps = Number(flag('steps', 80));

const fail = [];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') fail.push(`${m.type()}: ${m.text()}`);
});
page.on('pageerror', (e) => fail.push(`pageerror: ${e.message}`));
page.on('requestfailed', (r) => fail.push(`requestfailed: ${r.url()}`));

await page.goto(url, { waitUntil: 'load' });
await page.waitForTimeout(1000);

const globals = await page.evaluate(() =>
  ['Iso', 'World', 'Sim', 'Renderer', 'UI', 'Rest'].filter((k) => !window[k])
);
if (globals.length) fail.push(`missing globals: ${globals.join(', ')}`);

const seen = new Set();

async function runFork(screens) {
  await page.evaluate((sc) => {
    const box = document.getElementById('screens');
    box.checked = sc;
    box.dispatchEvent(new Event('change'));
    window.Sim.replayTour();
    window.Sim.run();
    window.Sim.state.speed = 8;
  }, screens);

  let finished = false;
  for (let i = 0; i < maxSteps; i++) {
    await page.evaluate(() => { window.Sim.state.speed = 8; window.Sim.step(); });
    await page.waitForTimeout(360);
    const st = await page.evaluate(() => ({ station: window.Sim.state.station, finished: window.Sim.state.finished }));
    if (st.station && st.station !== 'done') seen.add(st.station);
    if (st.finished) { finished = true; break; }
  }
  if (!finished) fail.push(`run (screens=${screens}) did not finish within ${maxSteps} steps`);
}

if (!globals.length) {
  await runFork(false);   // calm night — visits wind-down and REM
  await runFork(true);    // short night — visits the Scroll, skips REM

  const expected = await page.evaluate(() =>
    [...new Set(Object.values(window.World.stations).flat().map((s) => s.id))]
  );
  const missed = expected.filter((id) => !seen.has(id));
  if (missed.length) fail.push(`stations never fired: ${missed.join(', ')}`);
}

await page.screenshot({ path: out });
await browser.close();

console.log(`stations visited (${seen.size}): ${[...seen].join(' → ') || '—'}`);
console.log(`screenshot: ${out}`);

if (fail.length) {
  console.error(`\nFAIL (${fail.length}):`);
  for (const f of fail) console.error('  ' + f);
  process.exit(1);
}
console.log('\nPASS — no console or page errors, every station fired. Now look at the screenshot.');
