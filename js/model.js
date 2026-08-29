/* model.js: what one day-and-night costs the brain's housekeeping.
 *
 * THIS IS THE LESSON. It is written first, before any scenery, and it runs on
 * its own in node. Every number the panel shows comes out of compute() below;
 * nothing here is a table of pre-baked results, so the panel moves because the
 * arithmetic moved.
 *
 * The book (Joseph Jebelli, "The Brain at Rest") has one thesis: the resting
 * brain is not idle — rest is when it does its essential maintenance, and modern
 * life keeps interrupting that. This model makes the maintenance quantitative.
 * A truck carries the brain's condition around one 24-hour ring; each lap is a
 * day. Three real homeostatic variables ride on it:
 *
 *   S  sleep pressure (the two-process model's Process S, ~adenosine).
 *      Rises while awake toward 1 with time constant TAU_WAKE, falls while
 *      asleep toward 0 with TAU_SLEEP. These two constants are the real,
 *      published ones (Borbely 1982; Daan/Beersma/Borbely 1984): 18.2 h and
 *      4.2 h. Caffeine BLOCKS the receptor that reads S — it hides the number,
 *      it does not lower it.
 *   W  metabolic waste (adenosine/amyloid-type byproducts the glymphatic system
 *      washes out). Accumulates with metabolic load while awake; is cleared
 *      slowly awake and ~2x faster asleep, fastest in slow-wave sleep. That
 *      roughly-doubling is the real Xie et al. 2013 finding.
 *   M  consolidation debt (labile memories acquired today, not yet filed).
 *      Grows with focused learning; is paid down a little by waking rest
 *      (quiet mind-wandering, the Default Mode Network) and a lot by slow-wave
 *      and REM sleep. Cut the night short and you lose REM first — it is
 *      concentrated in late sleep — so the debt is carried forward.
 *
 * Whatever is not cleared or filed tonight is carried into tomorrow: the truck
 * starts the next lap already loaded. That compounding is the whole point.
 *
 * The honest boundary, restated in the About modal and the README:
 *   Genuinely computed   S from the two-process model with its real time
 *                        constants; W from an accumulate/clear ODE with the
 *                        ~2x sleep clearance boost; M from acquisition minus
 *                        waking + SWS + REM consolidation; caffeine as receptor
 *                        blockade that masks S without lowering it; sleep
 *                        architecture (onset latency, SWS and REM fractions);
 *                        and multi-day carryover so a deficit compounds.
 *   Scaled down          one lumped brain, three variables in 0..1 standing in
 *                        for many neurochemical processes; a day compressed to a
 *                        ring of stations.
 *   Assumed / indicative the production and clearance coefficients and the
 *                        benefit sizes of exercise, downtime and a nap are
 *                        plausible directions and orders of magnitude, not
 *                        measured constants. The two-process time constants and
 *                        the ~2x clearance ratio are real; the rest is tuned so
 *                        a good day holds steady and a bad one compounds.
 */
(function (global) {
  'use strict';

  /* ---- real, published constants ---------------------------------------- */
  var TAU_WAKE  = 18.2;   // h: Process S rise time constant while awake
  var TAU_SLEEP = 4.2;    // h: Process S fall time constant while asleep
  var CLEAR_BASE = 0.10;  // 1/h: baseline waste clearance rate (awake)
  var PROD_BASE  = 0.10;  // 1/h: waste production per unit metabolic load

  /* clearance multipliers by state — sleep clears faster, SWS fastest (Xie) */
  var CLEAR = { wake: 1.0, evening: 1.0, onset: 1.2, light: 1.5, rem: 1.4, sws: 2.0 };

  /* memory: acquisition while working, consolidation while resting/asleep */
  var ACQ_WORK   = 0.055;  // debt added per hour of focused learning
  var CONS_WAKE  = 0.030;  // debt filed per hour of quiet waking rest (DMN)
  var CONS_SWS   = 0.140;  // debt filed per hour of slow-wave sleep
  var CONS_REM   = 0.100;  // debt filed per hour of REM

  var TWENTYFOUR = 24;

  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  /* exponential relaxation toward a target — the closed form of dx/dt =
     rate*(target - x) over h hours. Used for both S and W. */
  function relax(x, target, rate, h) {
    return target + (x - target) * Math.exp(-rate * h);
  }

  var LABEL = {
    wake: 'Waking', work: 'Deep Work', green: 'The Green', table: 'The Table',
    dip: 'Afternoon Dip', winddown: 'Wind-down', scroll: 'The Scroll',
    onset: 'Falling Asleep', sws: 'Deep Sleep', dream: 'REM', dawn: 'Before Dawn'
  };

  /* Station order for a calm night (wind-down) and for a night cut short by
     late screens, which loses its REM leg. Kept here so the panel can render
     the whole day in order even for stations the truck has not reached. */
  var DAY_ORDER      = ['wake', 'work', 'green', 'table', 'dip'];
  var NIGHT_GOOD     = ['winddown', 'onset', 'sws', 'dream', 'dawn'];
  var NIGHT_SCREENS  = ['scroll', 'onset', 'sws', 'dawn'];
  var SKIPPED_SCREENS = ['dream'];

  /* ---- sleep architecture ------------------------------------------------
     How the hours in bed split into onset, slow-wave, REM and light sleep.
     Real shape: deep sleep dominates early sleep, REM dominates late sleep, so
     a short night keeps most of its SWS but loses its REM. Caffeine and late
     screens lengthen onset and thin the deep fraction. */
  function architecture(p) {
    var inBed = p.sleepHours;
    var onset = 0.4 + (p.screens ? 0.7 : 0) + 0.20 * p.caffeine;   // sleep latency, h
    var eff = Math.max(0, inBed - onset);                          // hours actually asleep

    var deepFrac = clamp(0.24 + 0.10 * p.exercise - 0.06 * p.caffeine - (p.screens ? 0.06 : 0), 0.08, 0.34);
    var remFrac  = p.screens ? 0 : clamp(0.04 + 0.035 * (inBed - 4), 0.03, 0.26);

    var sws = eff * deepFrac;
    var rem = eff * remFrac;
    var light = Math.max(0, eff - sws - rem);
    return { onset: onset, eff: eff, sws: sws, rem: rem, light: light, deepFrac: deepFrac };
  }

  /* Build the day's stations with real hours. The waking stations scale to fill
     whatever the sleep slider leaves of the 24 h; the night stations come from
     the architecture above. */
  function schedule(p, arch) {
    var wakeHours = TWENTYFOUR - p.sleepHours;
    /* fixed short stations, then work/dip/evening share the remainder */
    var fixed = 0.5 + 1.0 + 1.0;                 // wake + green + table
    var rem = Math.max(3, wakeHours - fixed);
    var workH = rem * 0.45, dipH = rem * 0.25, eveH = rem * 0.30;

    var dt = p.downtime;
    var day = [
      { id: 'wake',  h: 0.5,   state: 'wake',    load: 0.40,                 acq: 0,     cons: 0 },
      { id: 'work',  h: workH, state: 'wake',    load: 1.00 - 0.25 * dt,     acq: ACQ_WORK, cons: 0 },
      { id: 'green', h: 1.0,   state: 'wake',    load: 0.40 - 0.10 * dt,     acq: 0,     cons: CONS_WAKE * (0.3 + 0.7 * dt) },
      { id: 'table', h: 1.0,   state: 'wake',    load: 0.50 - 0.10 * dt,     acq: 0,     cons: CONS_WAKE * 0.5 * (0.3 + 0.7 * dt) },
      { id: 'dip',   h: dipH,  state: 'wake',    load: 0.80 - 0.20 * dt,     acq: 0.02,  cons: 0 }
    ];

    var eveId = p.screens ? 'scroll' : 'winddown';
    var evening = { id: eveId, h: eveH, state: 'evening',
                    load: p.screens ? 0.85 : 0.45 - 0.10 * dt,
                    acq: p.screens ? 0.015 : 0,
                    cons: p.screens ? 0 : CONS_WAKE * 0.4 * (0.3 + 0.7 * dt) };

    var night = [
      { id: 'onset', h: arch.onset, state: 'onset', load: 0.20, acq: 0, cons: 0 },
      { id: 'sws',   h: arch.sws,   state: 'sws',   load: 0.15, acq: 0, cons: CONS_SWS },
    ];
    if (!p.screens) night.push({ id: 'dream', h: arch.rem, state: 'rem', load: 0.20, acq: 0, cons: CONS_REM });
    night.push({ id: 'dawn', h: arch.light, state: 'light', load: 0.15, acq: 0, cons: CONS_REM * 0.3 });

    return day.concat([evening]).concat(night);
  }

  /* p = {sleepHours, downtime, caffeine, exercise, screens, carry:{S,W,M}}
   * Simulates one whole day from the carried-in state and returns a snapshot
   * after every station, plus end-of-day totals. The truck reads these as it
   * goes; dragging a slider mid-day recomputes the stations not yet reached. */
  function compute(p) {
    var carry = p.carry || { S: 0.30, W: 0.20, M: 0.10 };
    var arch = architecture(p);
    var stations = schedule(p, arch);

    var S = clamp01(carry.S), W = clamp01(carry.W), M = clamp01(carry.M);
    var start = { S: S, W: W, M: M };
    var peakW = W;

    var exBoost = 0.8 * p.exercise;   // exercise deepens glymphatic clearance
    var phases = [];
    var tod = 7.0;                    // clock starts at 07:00

    for (var i = 0; i < stations.length; i++) {
      var st = stations[i];
      var h = Math.max(0, st.h);
      var asleep = (st.state === 'onset' || st.state === 'light' || st.state === 'rem' || st.state === 'sws');

      var S0 = S, W0 = W, M0 = M;

      /* Process S: rise toward 1 awake, fall toward 0 asleep. */
      if (asleep) S = relax(S, 0, 1 / TAU_SLEEP, h);
      else        S = relax(S, 1, 1 / TAU_WAKE, h);

      /* Waste: accumulate/clear ODE, closed form over the segment. */
      var clearMult = CLEAR[st.state] + (st.state === 'sws' ? exBoost : 0);
      var rate = CLEAR_BASE * clearMult;
      var target = Math.min(1.1, PROD_BASE * st.load / rate);
      W = clamp01(relax(W, target, rate, h));

      /* Memory debt: acquire minus consolidate. */
      M = clamp01(M + (st.acq - st.cons) * h);

      if (W > peakW) peakW = W;
      tod = (tod + h) % 24;

      var dW = W - W0, dM = M - M0;
      phases.push({
        id: st.id, label: LABEL[st.id], hours: h, state: st.state,
        asleep: asleep, tod: tod,
        S: S, W: W, M: M, dS: S - S0, dW: dW, dM: dM,
        load: st.load,
        note: stationNote(st, dW, dM, asleep)
      });
    }

    /* append the stations a short (screens) night skipped, as zero-effect rows,
       so the panel keeps the shape of a full night and shows what was lost */
    if (p.screens) {
      for (var k = 0; k < SKIPPED_SCREENS.length; k++) {
        var sid = SKIPPED_SCREENS[k];
        phases.push({
          id: sid, label: LABEL[sid], hours: 0, state: 'skipped', asleep: true,
          tod: tod, S: S, W: W, M: M, dS: 0, dW: 0, dM: 0, load: 0,
          note: 'lost: a night cut short by screens loses its REM first'
        });
      }
    }

    var end = { S: S, W: W, M: M };

    /* How clean the truck is by morning, as a fraction of the day's worst.
       Absolute, not a delta: a brain stuck at a high plateau reads as poorly
       cleared every morning, which is the honest picture of chronic deficit. */
    var wasteCleared = peakW > 0.02 ? clamp01((peakW - end.W) / peakW) : 1;
    /* Fraction of the debt on hand (carried in plus acquired today) that is
       gone by morning. Stays low when the debt is chronically high. */
    var acquired = 0;
    phases.forEach(function (ph) { if (ph.dM > 0) acquired += ph.dM; });
    var onHand = start.M + acquired;
    var filed = clamp01(onHand > 0.02 ? (onHand - end.M) / onHand : 1);

    /* morning alertness the next brain wakes to: low sleep pressure and low
       waste read as sharp. Caffeine can mask S during the day but is gone by
       morning, so it does not flatter this number. */
    var morningAlertness = clamp01(1 - 0.7 * end.S - 0.5 * end.W);
    /* daytime alertness at the dip, where caffeine masks the pressure */
    var dipPh = phaseById(phases, 'dip');
    var caffeineMask = 0.12 * p.caffeine;
    var dipAlertness = dipPh ? clamp01(1 - dipPh.S - 0.4 * dipPh.W + caffeineMask) : 0;

    /* is tomorrow's brain in the hole? healthy morning bands. */
    var deficit = { waste: end.W > 0.35, memory: end.M > 0.22, pressure: end.S > 0.45 };
    var rested = !deficit.waste && !deficit.memory && !deficit.pressure;

    return {
      phases: phases, start: start, end: end,
      arch: arch, peakW: peakW,
      wasteCleared: wasteCleared, memoriesFiled: filed,
      morningAlertness: morningAlertness, dipAlertness: dipAlertness,
      caffeineMask: caffeineMask,
      deficit: deficit, rested: rested,
      screens: !!p.screens,
      sleepHours: p.sleepHours, deepHours: arch.sws, remHours: arch.rem, onsetHours: arch.onset
    };
  }

  function stationNote(st, dW, dM, asleep) {
    if (st.state === 'sws') return 'slow-wave sleep: the glymphatic wash runs at full speed and declarative memories are filed';
    if (st.state === 'rem') return 'REM: emotional and procedural memories are consolidated';
    if (st.state === 'onset') return 'drifting off: sleep pressure starts to fall and clearance picks up';
    if (st.state === 'light') return 'light sleep before dawn: maintenance winds down as the night ends';
    if (st.id === 'green') return 'a restful break lets the Default Mode Network file a little of the day as you go';
    if (st.id === 'work') return 'focused learning loads memory to be filed later, and burns metabolic fuel';
    if (st.id === 'scroll') return 'late screens: bright light and stimulation delay sleep and thin the deep phase';
    if (st.id === 'winddown') return 'winding down: low light and no new input let sleep come quickly and deep';
    return asleep ? 'asleep' : 'awake';
  }

  function phaseById(phases, id) {
    for (var i = 0; i < phases.length; i++) if (phases[i].id === id) return phases[i];
    return null;
  }

  /* ---- what the truck carries ------------------------------------------- */

  /* waste barrels in the truck bed: one per ~tenth of W, capped */
  function barrelsFor(W) { return Math.max(0, Math.min(10, Math.round(W * 10))); }
  /* unfiled memory boxes: one per ~eighth of M, capped */
  function boxesFor(M) { return Math.max(0, Math.min(8, Math.round(M * 8))); }

  function fmtPct(x) { return Math.round(x * 100) + '%'; }
  function fmtH(h) {
    if (h <= 0) return '0 h';
    if (h >= 1) return (Math.round(h * 10) / 10) + ' h';
    return Math.round(h * 60) + ' min';
  }

  global.Rest = {
    compute: compute,
    label: LABEL,
    dayOrder: DAY_ORDER,
    nightGood: NIGHT_GOOD,
    nightScreens: NIGHT_SCREENS,
    skippedScreens: SKIPPED_SCREENS,
    barrelsFor: barrelsFor,
    boxesFor: boxesFor,
    fmtPct: fmtPct, fmtH: fmtH,
    TAU_WAKE: TAU_WAKE, TAU_SLEEP: TAU_SLEEP
  };
})(typeof window !== 'undefined' ? window : globalThis);
