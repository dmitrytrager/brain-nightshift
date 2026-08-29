# Nightshift

An isometric ring in which one full lap is **one day and night**, and the truck
is the state of your brain. Through the bright **day** it loads metabolic waste
into its barrels and unfiled memories into its boxes — **Deep Work** loads the
most, a break on **The Green** and a meal at **The Table** let the Default Mode
Network file a little as you go, and the **Afternoon Dip** is where caffeine
tempts you. At the evening the road forks: a calm **Wind-down** takes the full
night; **Late screens** takes the short way past **The Scroll**. Down in the cool
**night** the truck is emptied — **Deep Sleep** runs the wash and the archive,
**REM** files the rest — and whatever is left rides into the next day.

The truck *is* the brain's condition. The gauge on its flank is sleep pressure;
the barrels in its bed are metabolic waste; the boxes are unfiled memory. All
three are read straight out of the model, so the truck really does empty as the
night does its work — or arrive at dawn still loaded.

Four days run in a row. With good settings the gauges settle into a steady
rhythm; with bad ones the leftover waste and debt ride from each day into the
next, and you watch the deficit **compound**. That compounding is the whole
lesson.

Pure static site. No build step, no dependencies, no network calls. Inspired by
Joseph Jebelli's *The Brain at Rest*; the sleep science is standard textbook
material.

## Run it

Open `index.html` in a browser. That's it.

If you'd rather serve it:

```
python3 -m http.server 8000
# → http://localhost:8000
```

For serving, verifying and publishing to **GitHub Pages**, see
[`docs/DEPLOY.md`](docs/DEPLOY.md).

## Controls

| | |
|---|---|
| **Space** | play / pause (holds a reading stop indefinitely) |
| **S** | advance exactly one hour |
| **R** | reset and replay the slow tour |
| **F** | toggle camera follow |
| **L** | toggle labels |
| drag | pan · scroll: zoom · double-click: fit the whole day |
| **+ − ⤢** | zoom controls on the left edge; **⤢** shows the whole ring |
| click an hour | pin its write-up (click empty ground to resume) |

The sliders are the **practices the book proposes**, and every one feeds the real
model, so the panel moves because the arithmetic moved:

- **Speed** (0.4×–8×) — pacing only.
- **Sleep** (4–9 h in bed) — how long the night is.
- **Downtime** (0–100%) — how much real rest the day contains: breaks, nature,
  mono-tasking. Lowers the load work puts on, and lets the DMN file a little by day.
- **Caffeine** (0–4 cups) — blocks the receptor that reads sleep pressure, so it
  lifts daytime alertness *without lowering the pressure*; taken late it also
  lengthens sleep onset and thins deep sleep.
- **Exercise** (0–100%) — deepens the night's clearance.
- **Late screens** (toggle) — takes the short-night fork past The Scroll: later
  onset, thinner deep sleep, and no REM at all.

## Pacing

Built to be read, not raced. The first time the truck reaches an hour it stops
for 9–26 seconds, scaled to that hour's write-up, with a progress bar under the
panel text. The first day therefore takes roughly **four to five minutes**: that
is the guided tour.

After every hour has been explained there is nothing new to read, so the
remaining days run at a watchable pace. The HUD always says which mode you are
in. The Speed slider scales everything, reading stops included; **Reset** (⟲)
replays the slow tour, while **Run** keeps what you have already read.

## The day, hour by hour

| Hour | Practice / step |
|---|---|
| Waking | the truck starts the day carrying whatever last night left behind |
| Deep Work | focused learning loads memory; the brain burns hardest, so waste rises fastest |
| The Green | a real break — the Default Mode Network files a little as you rest |
| The Table | food and company; a pause and a dose of social connection |
| The Afternoon Dip | the circadian trough; caffeine *masks* the pressure without paying it |
| Wind-down | a calm, dark, screen-free hour → sleep comes fast and deep |
| The Scroll | the late-screens fork → onset delayed, deep sleep thinned, REM lost |
| Falling Asleep | sleep pressure starts to fall; the glymphatic channels begin to open |
| Deep Sleep | slow-wave sleep: the wash clears waste (≈2× waking) and memories are filed |
| REM | the Dream Studio: emotional and procedural consolidation — lost first on a short night |
| Before Dawn | the loop closes; leftover waste and debt carry into tomorrow |

## How much of it is real

**Genuinely computed, live, in the browser** (`js/model.js`, ~220 lines):

- **Sleep pressure** follows the **two-process model of sleep regulation**: it
  rises toward 1 while awake with time constant `18.2 h` and falls toward 0 while
  asleep with `4.2 h` — the real published constants (Borbély 1982; Daan,
  Beersma & Borbély 1984).
- **Metabolic waste** follows an accumulate-and-clear equation,
  `dW/dt = prod·load − clear·W`, solved in closed form per segment. Clearance
  runs about **twice as fast in sleep**, fastest in slow-wave sleep — the real
  glymphatic finding (Xie et al. 2013), deepened further by exercise.
- **Memory debt** is acquired by focused work and paid down a little by waking
  rest (the DMN) and a lot by slow-wave and REM sleep. Because REM is
  concentrated late in the night, a short night loses REM first.
- **Caffeine** blocks the receptor that reads sleep pressure, so it lifts daytime
  alertness while lowering none of the pressure — the debt is hidden, not paid.
- **Sleep architecture** (onset latency, deep-sleep and REM fractions) and
  **multi-day carryover** fall out of the same arithmetic, which is why a deficit
  compounds lap after lap.

The reaction of every gauge, the *waste cleared* and *memories filed* percentages,
the morning alertness and the sustainable/deficit verdict on the panel all come
out of that model. Nothing is a lookup table.

**Scaled down:** one lumped brain rather than regions; three variables in the
0–1 range standing in for many neurochemical processes; a day compressed into a
ring of a dozen stations.

**Assumed / indicative:** the production and clearance coefficients, and the size
of the benefits from downtime, exercise and a nap, are plausible directions and
orders of magnitude — tuned (see the constants at the top of `js/model.js`, each
commented) so that a good day holds steady and a bad one compounds, not measured
against a person. The two-process time constants and the roughly-doubled sleep
clearance are real; the numbers built on them are indicative.

**Scenery** (`js/world.js`, `js/render.js`): the buildings, trees and lamps. The
sun, the coffee cup, the bed and moon, the wash basin and the dream projector are
mnemonics for what each hour *is*, not anatomy. Treat the ring as an illustration
and the gauges as the lesson.

## Layout

```
index.html          markup, controls, the About modal with the fidelity ledger
css/styles.css      light, print-like UI
js/iso.js           isometric projection, solid primitives, route helpers  [engine]
js/model.js         the rest model: sleep pressure, waste, consolidation    [the lesson]
js/world.js         the day-ring routes, hours, landmarks, props, narration
js/sim.js           the state machine that drives one day around the ring   [engine]
js/render.js        canvas 2D painter's-algorithm renderer
js/ui.js            panels, narration, controls
js/main.js          camera, input, frame loop                               [engine]
docs/               the ADR, the task breakdown, and DEPLOY.md
```

`World.routes` holds the three polylines (`day`, `night`, `screens`) and
`World.stations` maps distances along them to hour ids. `Sim` fires an hour's
handler when the truck arrives, which advances the model and updates the three
carried gauges. The one fork in the whole ring lives in `Sim.advanceRoute()`: the
evening chooses the calm night or the short screens night, so the reader *sees*
the cost of screens as a shorter road that skips the Dream Studio.

The carried state `Sim.state.carry` is the only thing that survives from one lap
to the next — that is the compounding, and it is deliberate.

One layout rule is worth knowing before moving anything: in this projection a
building at `(mx, my)` hides the road point at `(mx, by)` when half its
footprint, `(w + d) / 2`, exceeds its setback `my − by`. That is why the wash
works and the tall landmarks stand back from the road.

## Verifying a change

```
# One file at a time: `node --check js/*.js` only checks the first one.
for f in js/*.js; do node --check "$f" || echo "FAIL $f"; done

# The model runs headless under node with no DOM — the fastest way to check the
# science. e.g. simulate several days and watch a bad regime compound:
node -e 'require("./js/model.js"); let c={S:.3,W:.2,M:.1};
  for(let d=0;d<5;d++){const r=Rest.compute({sleepHours:5,downtime:.15,caffeine:3,exercise:.1,screens:true,carry:c});
  console.log("day",d+1,"W",r.end.W.toFixed(2),"M",r.end.M.toFixed(2),"rested",r.rested); c=r.end;}'

# Then serve it and run the smoke test, which drives BOTH evening forks.
python3 -m http.server 8000 &
node scripts/smoke.mjs http://127.0.0.1:8000/
```

The smoke test fails on any console error, drives one full day down each fork
(so every station fires), and writes a screenshot. Look at the screenshot:
occlusion and label collisions do not raise errors. It needs Playwright
(`npm i -D playwright && npx playwright install chromium`); without it, just open
`index.html` and watch a full day.
