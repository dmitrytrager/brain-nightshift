/* sim.js: the state machine that drives one truck around one day-and-night.
 *
 * This is the pacing engine, copied nearly verbatim from the isometric-explainer
 * template. Three ideas do all the work:
 *
 *   1. The truck moves along a route by distance, and a station (an hour of the
 *      day) fires when it passes one. Stations own the model steps.
 *   2. The FIRST time the truck reaches a station, it stops for as long as that
 *      station's write-up takes to read. Every later visit gets a short beat.
 *   3. What the reader has already read (`tour`) lives outside the run state,
 *      so a reset replays the journey but not the reading.
 *
 * The one piece of state that persists across laps on purpose is `carry`: the
 * brain's condition at dawn. A short night leaves the truck loaded, and the
 * next lap starts from there. That is the compounding the whole thing teaches.
 */
(function (global) {
  'use strict';

  var Rest = global.Rest;
  var World = global.World;
  var Iso = global.Iso;

  var BASE_SPEED = 6;        // grid units / second at 1x

  /* Which districts the reader has already had explained. Survives a reset. */
  var tour = { seen: Object.create(null), done: false };

  /* the brain's condition on the first morning, before any day has run */
  var MORNING = { S: 0.30, W: 0.20, M: 0.12 };

  var state = {
    running: false,
    paused: true,
    finished: false,

    station: null,
    stationT: 0,
    stepMode: false,
    speed: 1,

    /* ---- model inputs, wired to the controls in ui.js ---- */
    sleepHours: 6.5,        // hours in bed
    downtime: 0.5,          // 0..1, how much real rest the day contains
    caffeine: 1,            // cups, blocks the sleep-pressure receptor
    exercise: 0.4,          // 0..1, deepens the night's clearance
    screens: false,         // late-night screens: takes the short-night fork
    maxRuns: 4,             // days to run in a row

    /* ---- the truck's carried condition (the three gauges) ---- */
    carry: { S: MORNING.S, W: MORNING.W, M: MORNING.M },
    gS: MORNING.S,          // sleep pressure on the gauge right now
    gW: MORNING.W,          // metabolic waste in the barrels
    gM: MORNING.M,          // unfiled memories in the boxes

    /* ---- per-night yard visuals ---- */
    drained: 0,             // barrels emptied at the wash tonight
    filed: 0,               // boxes filed at the archive tonight

    /* ---- model output ---- */
    plan: null,             // the whole day-and-night for the current settings
    charged: null,          // station id -> gauge snapshot when it fired
    lowNightThisTrip: false,
    runs: 0,
    lastEnd: null,          // the condition the last completed day left behind

    /* ---- pacing ---- */
    reading: false,
    dwellLeft: 0,
    dwellTotal: 0,
    fastForward: false,
    tourDone: false
  };

  var truck = {
    routeName: 'day',
    dist: 0,
    dwell: 0,
    stationIdx: 0
  };

  var listeners = [];
  function emit(name, payload) {
    for (var i = 0; i < listeners.length; i++) listeners[i](name, payload);
  }

  /* ---- the model ---------------------------------------------------------- */

  /* Recomputed whenever it is needed rather than cached, so dragging a control
     mid-day changes the stations not yet reached. Stations already fired keep
     the snapshot they were charged. */
  function planNow() {
    return Rest.compute({
      sleepHours: state.sleepHours,
      downtime: state.downtime,
      caffeine: state.caffeine,
      exercise: state.exercise,
      screens: state.screens,
      carry: state.carry
    });
  }

  function phaseOf(plan, id) {
    for (var i = 0; i < plan.phases.length; i++) {
      if (plan.phases[i].id === id) return plan.phases[i];
    }
    return null;
  }

  function charge(id) {
    state.plan = planNow();
    var ph = phaseOf(state.plan, id);
    if (ph) {
      state.gS = ph.S; state.gW = ph.W; state.gM = ph.M;
      state.charged[id] = { S: ph.S, W: ph.W, M: ph.M, dW: ph.dW, dM: ph.dM };
    }
    return ph;
  }

  /* ---- lifecycle --------------------------------------------------------- */

  function beginTrip() {
    state.charged = Object.create(null);
    state.plan = planNow();
    state.gS = state.carry.S; state.gW = state.carry.W; state.gM = state.carry.M;
    state.drained = 0; state.filed = 0;
    state.lowNightThisTrip = state.screens;
    state.fastForward = state.runs > 0;
    truck.routeName = 'day';
    truck.dist = 0;
    truck.stationIdx = 0;
    truck.dwell = 0;
  }

  function reset() {
    state.finished = false;
    state.runs = 0;
    state.lastEnd = null;
    state.carry = { S: MORNING.S, W: MORNING.W, M: MORNING.M };
    state.tourDone = tour.done;
    state.reading = false;
    state.dwellLeft = 0;
    state.dwellTotal = 0;
    beginTrip();
  }

  function run() {
    reset();
    state.running = true;
    state.paused = false;
    emit('reset');
  }

  /* ---- per-station work -------------------------------------------------- */

  var OPS = {
    wake:  function () { charge('wake'); },
    work:  function () { charge('work'); },
    green: function () { charge('green'); },
    table: function () { charge('table'); },

    dip: function () {
      charge('dip');
      /* Decided here, not at the start of the trip, so the reader watches the
         route itself fork: late screens send the truck the short way round. */
      state.lowNightThisTrip = state.screens;
    },

    winddown: function () { charge('winddown'); },
    scroll:   function () { charge('scroll'); },
    onset:    function () { charge('onset'); },

    sws: function () {
      var bW = state.gW, bM = state.gM;
      var ph = charge('sws');
      if (ph) {
        state.drained = Math.min(World.DRAIN_MAX, Math.max(0, Rest.barrelsFor(bW) - Rest.barrelsFor(ph.W)));
        state.filed = Math.min(World.ARCHIVE_MAX, state.filed + Math.max(0, Rest.boxesFor(bM) - Rest.boxesFor(ph.M)));
      }
    },

    dream: function () {
      var bM = state.gM;
      var ph = charge('dream');
      if (ph) state.filed = Math.min(World.ARCHIVE_MAX, state.filed + Math.max(0, Rest.boxesFor(bM) - Rest.boxesFor(ph.M)));
    },

    dawn: function () {
      charge('dawn');
      state.runs++;
      /* the accounting: whatever the night left behind is carried into the
         next day, so a short night sends the truck out already loaded */
      state.lastEnd = { S: state.gS, W: state.gW, M: state.gM };
      state.carry = { S: state.gS, W: state.gW, M: state.gM };
      /* One complete lap has explained every district, so the tour is over. */
      tour.done = true;
      state.tourDone = true;
      emit('trip', state.runs);
    }
  };

  /* ---- update ------------------------------------------------------------ */

  function routeOf(name) { return World.routes[name]; }

  /* Once every district has been explained there is nothing left to read, so
     the remaining days run at a watchable pace instead of a readable one. */
  function travelBoost() {
    return (state.fastForward ? 2.4 : 1) * (state.tourDone ? 3.0 : 1);
  }
  function dwellBoost() {
    return (state.fastForward ? 2.2 : 1) * (state.tourDone ? 1.4 : 1);
  }

  function fire(st) {
    state.station = st.id;
    state.stationT = 0;
    var op = OPS[st.id];
    if (op) op();
    emit('station', st.id);
  }

  function advanceRoute() {
    if (truck.routeName === 'day') {
      /* the one fork in the whole ring, and the point of the evening */
      truck.routeName = state.lowNightThisTrip ? 'screens' : 'night';
      truck.dist = 0;
      truck.stationIdx = 0;
      truck.dwell = 0.4;
    } else {
      /* the night has closed the loop back at Waking */
      if (state.runs >= state.maxRuns) {
        state.finished = true;
        state.paused = true;
        state.station = 'done';
        emit('station', 'done');
        return;
      }
      beginTrip();
    }
  }

  function update(dt) {
    state.stationT += dt;
    if (!state.running || state.paused || state.finished) return;

    var sdt = dt * state.speed * travelBoost();

    if (truck.dwell > 0) {
      /* A stop is measured in reading seconds, so only the speed slider scales
         it; the travel boosts must never cut a first read short. */
      truck.dwell -= dt * state.speed;
      state.dwellLeft = Math.max(0, truck.dwell);
      if (truck.dwell <= 0) { state.reading = false; state.dwellTotal = 0; }
      return;
    }

    var route = routeOf(truck.routeName);
    truck.dist += BASE_SPEED * sdt;

    var sts = World.stations[truck.routeName];
    if (truck.stationIdx < sts.length) {
      var st = sts[truck.stationIdx];
      if (truck.dist >= st.dist) {
        truck.dist = st.dist;
        truck.stationIdx++;
        var topic = World.stationToDistrict[st.id] || st.id;
        var firstTime = !tour.seen[topic];
        fire(st);
        tour.seen[topic] = true;
        truck.dwell = firstTime ? World.readSeconds(st.id) : st.dwell / dwellBoost();
        state.reading = firstTime;
        state.dwellTotal = truck.dwell;
        state.dwellLeft = truck.dwell;
        if (state.stepMode) { state.paused = true; state.stepMode = false; }
        return;
      }
    }

    if (truck.dist >= route.total) advanceRoute();
  }

  /* ---- queries used by the renderer and the camera ----------------------- */

  function truckPosition() {
    return Iso.smoothAt(routeOf(truck.routeName), truck.dist, 0.8);
  }

  global.Sim = {
    state: state,
    truck: truck,
    van: truck,                 // camera/main.js call it van; same object
    run: run,
    reset: function () { reset(); emit('reset'); },
    replayTour: function () { tour.seen = Object.create(null); tour.done = false; },
    update: update,
    vanPosition: truckPosition,
    truckPosition: truckPosition,
    planNow: planNow,
    on: function (fn) { listeners.push(fn); },
    play: function () { if (!state.finished) { state.paused = false; state.running = true; } },
    pause: function () { state.paused = true; },
    toggle: function () { if (state.paused) this.play(); else this.pause(); },
    step: function () {
      if (state.finished) return;
      state.running = true;
      state.stepMode = true;
      state.paused = false;
      if (truck.dwell > 0) truck.dwell = 0;
    }
  };
})(window);
