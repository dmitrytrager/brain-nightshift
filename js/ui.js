/* ui.js: DOM panels, controls, narration.
 *
 * The canvas shows the mechanism; this file shows the numbers. Every widget
 * here reads Sim.state or calls Rest directly — nothing is stored twice, so the
 * panel can never disagree with the map.
 */
(function (global) {
  'use strict';

  var Sim = global.Sim, World = global.World, Rest = global.Rest;

  var $ = function (id) { return document.getElementById(id); };

  var el = {};
  var activeDistrict = null;
  var pinnedDistrict = null;
  var lastPaint = 0;
  var flyTo = null;
  var sheetOpen = false;

  var STATION_LABEL = {
    wake: 'dawn', work: 'work', green: 'break', table: 'meal', dip: '3pm',
    winddown: 'wind-down', scroll: 'screens', onset: 'onset', sws: 'deep sleep',
    dream: 'REM', dawn: 'morning', done: 'done'
  };

  /* ------------------------------------------------------------------ init */

  function init() {
    [
      'stage-chip', 'stage-tag', 'stage-name', 'stage-short', 'stage-body',
      'dwell', 'dwell-bar', 'dwell-hint',
      'wf-list', 'wf-hint', 'sum-alert', 'sum-clear', 'sum-filed', 'sum-deep',
      'sum-note', 'district-chips',
      'hud-phase', 'hud-trip', 'hud-waste', 'hud-state', 'hud-note',
      'inspector', 'btn-run', 'btn-play', 'play-glyph', 'btn-step', 'btn-reset',
      'speed', 'sleep', 'downtime', 'caffeine', 'exercise',
      'v-speed', 'v-sleep', 'v-downtime', 'v-caffeine', 'v-exercise',
      'screens', 'follow', 'labels',
      'btn-about', 'about', 'about-close', 'btn-panel', 'tooltip',
      'sheet-handle', 'btn-tune', 'dock', 'dock-tune'
    ].forEach(function (id) { el[id] = $(id); });

    buildChips();
    wire();
    applyResponsiveLabels();

    Sim.on(function (name, payload) {
      if (name === 'station') onStation(payload);
      if (name === 'reset') { pinnedDistrict = null; paint(true); }
    });
  }

  function buildChips() {
    World.districts.forEach(function (d) {
      var b = document.createElement('button');
      b.textContent = d.name.replace(/^The /, '');
      b.dataset.id = d.id;
      b.addEventListener('click', function () {
        showDistrict(d, true);
        flyTo = { x: d.x, y: d.y };
      });
      el['district-chips'].appendChild(b);
    });
  }

  function wire() {
    el['btn-run'].addEventListener('click', function () { Sim.run(); paint(true); });
    el['btn-play'].addEventListener('click', function () { Sim.toggle(); paint(true); });
    el['btn-step'].addEventListener('click', function () { Sim.step(); });
    el['btn-reset'].addEventListener('click', function () { Sim.replayTour(); Sim.run(); paint(true); });

    bindRange('speed', 'v-speed', function (v) { Sim.state.speed = v; return v.toFixed(2) + '×'; });
    bindRange('sleep', 'v-sleep', function (v) { Sim.state.sleepHours = v; return v.toFixed(1) + ' h'; });
    bindRange('downtime', 'v-downtime', function (v) { Sim.state.downtime = v / 100; return v + '%'; });
    bindRange('caffeine', 'v-caffeine', function (v) { Sim.state.caffeine = v; return v + (v === 1 ? ' cup' : ' cups'); });
    bindRange('exercise', 'v-exercise', function (v) { Sim.state.exercise = v / 100; return v + '%'; });

    el.screens.addEventListener('change', function () { Sim.state.screens = el.screens.checked; paint(true); });
    el.labels.addEventListener('change', function () { global.Renderer.setLabels(el.labels.checked); });

    el['btn-about'].addEventListener('click', function () { el.about.hidden = false; });
    el['about-close'].addEventListener('click', function () { el.about.hidden = true; });
    el.about.addEventListener('click', function (e) { if (e.target === el.about) el.about.hidden = true; });

    el['btn-panel'].addEventListener('click', function () {
      var hidden = el.inspector.classList.toggle('hidden');
      el['btn-panel'].setAttribute('aria-expanded', String(!hidden));
      applyResponsiveLabels();
    });
    window.addEventListener('resize', applyResponsiveLabels);

    el['sheet-handle'].addEventListener('click', function () { setSheet(!sheetOpen); });

    el['btn-tune'].addEventListener('click', function () {
      var open = el.dock.classList.toggle('tune-open');
      el['btn-tune'].setAttribute('aria-expanded', String(open));
      el['btn-tune'].title = open ? 'Hide settings' : 'Show settings';
    });
  }

  function isMobile() { return window.matchMedia('(max-width: 900px)').matches; }

  function applyResponsiveLabels() {
    var hidden = el.inspector.classList.contains('hidden');
    var narrow = isMobile();
    el['btn-panel'].textContent = narrow ? (hidden ? 'Panel' : 'Hide')
                                         : (hidden ? 'Show panel' : 'Hide panel');
    el['btn-about'].textContent = narrow ? 'About' : 'About & accuracy';
    el['dwell-hint'].innerHTML = narrow
      ? 'reading stop: tap <b>❚❚</b> below to hold it here'
      : 'reading stop: press <kbd>Space</kbd> to hold it here';
  }

  function setSheet(open) {
    sheetOpen = open;
    el.inspector.classList.toggle('open', open);
    document.documentElement.classList.toggle('sheet-open', open);
    el['sheet-handle'].setAttribute('aria-expanded', String(open));
    if (open) el.inspector.scrollTop = 0;
  }

  function bindRange(id, out, fn) {
    var input = el[id];
    var apply = function () { el[out].textContent = fn(parseFloat(input.value)); };
    input.addEventListener('input', apply);
    apply();
  }

  /* -------------------------------------------------------------- narration */

  function onStation(station) {
    var id = station === 'done' ? null : (World.stationToDistrict[station] || station);
    activeDistrict = id;
    if (!pinnedDistrict && id) {
      var d = World.districtById[id];
      if (d) writeCard(d, station);
    }
    if (station === 'done') writeDone();
    paint(true);
  }

  function writeCard(d, station) {
    el['stage-chip'].textContent = STATION_LABEL[station] || d.id;
    el['stage-chip'].style.color = d.color;
    el['stage-chip'].style.background = global.Iso.rgba(d.color, 0.14);
    el['stage-chip'].style.borderColor = global.Iso.rgba(d.color, 0.3);
    el['stage-tag'].textContent = d.tag;
    el['stage-name'].textContent = d.name;
    el['stage-short'].textContent = d.short;
    el['stage-body'].textContent = d.body;
  }

  function writeDone() {
    var s = Sim.state;
    var end = s.lastEnd || s.carry;
    var plan = Sim.planNow();
    el['stage-chip'].textContent = 'done';
    el['stage-chip'].style.color = '#6d675c';
    el['stage-chip'].style.background = 'rgba(120,110,96,0.12)';
    el['stage-chip'].style.borderColor = 'rgba(120,110,96,0.3)';

    if (plan.rested) {
      el['stage-name'].textContent = 'A sustainable rhythm';
      el['stage-tag'].textContent = s.runs + ' days run';
      el['stage-short'].textContent = 'After ' + s.runs + ' days the truck still empties each night: waste at ' +
        Rest.fmtPct(end.W) + ', debt at ' + Rest.fmtPct(end.M) + '.';
      el['stage-body'].textContent = 'This is what the book means by rest as maintenance: the day loads the ' +
        'brain, and a long, deep, screen-free night clears it, so nothing compounds. The Default Mode Network ' +
        'you engaged on every break, and the slow-wave and REM sleep you protected at night, did the filing and ' +
        'the washing on schedule. Push any lever the wrong way — less sleep, more caffeine, screens, no downtime — ' +
        'and watch how quickly this steadiness turns into a climbing deficit.';
    } else {
      el['stage-name'].textContent = 'A compounding deficit';
      el['stage-tag'].textContent = s.runs + ' days run';
      el['stage-short'].textContent = 'After ' + s.runs + ' days the truck starts each morning still loaded: waste ' +
        Rest.fmtPct(end.W) + ', memory debt ' + Rest.fmtPct(end.M) + '.';
      el['stage-body'].textContent = 'The night never got long enough or deep enough to empty what the day put on. ' +
        'Leftover waste and unfiled memories ride into the next day, and the one after starts further behind — the ' +
        'compounding the book keeps returning to, and the everyday shape of what chronic short sleep does. Add sleep, ' +
        'switch off late Screens, ease off Caffeine, or turn Downtime and Exercise up, then press Run and watch the ' +
        'gauges settle instead of climb.';
    }
  }

  function showDistrict(d, pin) {
    pinnedDistrict = pin ? d.id : null;
    writeCard(d, Sim.state.station);
    if (pin) {
      el['stage-chip'].textContent = 'pinned';
      el['stage-tag'].textContent = d.tag + ' · tap empty ground to resume';
      if (isMobile()) setSheet(true);
    }
    updateChips();
  }

  function updateChips() {
    var kids = el['district-chips'].children;
    for (var i = 0; i < kids.length; i++) {
      kids[i].classList.toggle('on', kids[i].dataset.id === (pinnedDistrict || activeDistrict));
    }
  }

  /* ------------------------------------------------------------------ paint */

  function paint(force) {
    var now = performance.now();
    if (!force && now - lastPaint < 90) return;
    lastPaint = now;

    var s = Sim.state;
    var plan = s.plan || Sim.planNow();

    el['play-glyph'].textContent = s.paused || s.finished ? '▶' : '❚❚';

    el['hud-phase'].textContent = s.station ? (STATION_LABEL[s.station] || s.station) : 'idle';
    el['hud-trip'].textContent = Math.min(s.runs + (s.finished ? 0 : 1), s.maxRuns) + ' / ' + s.maxRuns;
    el['hud-waste'].textContent = Rest.fmtPct(s.gW);
    el['hud-state'].textContent = verdictWord(plan);
    el['hud-note'].textContent = hudNote(s, plan);

    var showing = s.reading && s.dwellTotal > 0 && s.dwellLeft > 0;
    el.dwell.hidden = !showing;
    if (showing) el['dwell-bar'].style.width = (s.dwellLeft / s.dwellTotal * 100).toFixed(1) + '%';

    paintWaterfall(s, plan);
    paintSummary(s, plan);
    updateChips();
  }

  function verdictWord(plan) {
    if (plan.rested) return 'sustainable';
    if (plan.deficit.memory) return 'debt rising';
    if (plan.deficit.waste) return 'waste rising';
    return 'strained';
  }

  function hudNote(s, plan) {
    if (s.finished) return '';
    if (s.reading) return '⏸ holding here so you can read the panel';
    if (!s.running) return 'Press Run to send one day through the brain.';
    if (s.station === 'dip' && s.lowNightThisTrip) return '↩ screens tonight: the truck will take the short way round and skip REM';
    if (s.station === 'sws') return '✷ deep sleep: the barrels are being emptied and the boxes filed';
    if (s.fastForward) return '⏩ another day on the same settings — watch the gauges hold or climb';
    if (s.tourDone) return '⏩ every hour explained, running the rest at speed (drag Speed down to slow it)';
    return '';
  }

  function paintWaterfall(s, plan) {
    var order = Rest.dayOrder.concat(plan.screens ? Rest.nightScreens.concat(Rest.skippedScreens) : Rest.nightGood);
    var byId = {};
    plan.phases.forEach(function (p) { byId[p.id] = p; });

    var max = 0.06;
    order.forEach(function (id) { var p = byId[id]; if (p) max = Math.max(max, Math.abs(p.dW), Math.abs(p.dM)); });

    var paidCount = s.charged ? Object.keys(s.charged).length : 0;
    el['wf-hint'].textContent = s.charged ? paidCount + ' of ' + order.length + ' hours' : 'projected';

    el['wf-list'].innerHTML = order.map(function (id) {
      var p = byId[id];
      if (!p) return '';
      var paid = s.charged && s.charged[id] != null;
      var live = s.station === id;
      var skipped = p.state === 'skipped';
      var barrels = p.dW * 10, boxes = p.dM * 8;
      var useMem = Math.abs(boxes) > Math.abs(barrels);
      var mag = Math.max(Math.abs(p.dW), Math.abs(p.dM));
      var load = (useMem ? boxes : barrels) > 0.4;
      var clear = (useMem ? boxes : barrels) < -0.4;
      var n = Math.round(Math.abs(useMem ? boxes : barrels));
      var val = skipped ? '—'
        : (mag < 0.04 ? '·' : (load ? '+' : '−') + n + (useMem ? ' mem' : ' wst'));
      return '<div class="bar' + (paid ? ' paid' : '') + (live ? ' live' : '') +
        (clear ? ' clear' : '') + (load ? ' load' : '') + (skipped ? ' died' : '') + '"' +
        ' title="' + escapeHtml(p.note) + '">' +
        '<span class="lbl">' + escapeHtml(p.label) + '</span>' +
        '<span class="track"><span class="fill" style="width:' + (mag / max * 100).toFixed(1) + '%"></span></span>' +
        '<span class="val">' + val + '</span></div>';
    }).join('');
  }

  function paintSummary(s, plan) {
    el['sum-alert'].textContent = Rest.fmtPct(plan.morningAlertness);
    el['sum-clear'].textContent = Rest.fmtPct(plan.wasteCleared);
    el['sum-filed'].textContent = Rest.fmtPct(plan.memoriesFiled);
    el['sum-deep'].textContent = Rest.fmtH(plan.deepHours) + (plan.remHours > 0.05 ? ' + ' + Rest.fmtH(plan.remHours) + ' REM' : ', no REM');

    var note;
    if (plan.rested) {
      note = 'Sustainable: tonight clears ' + Rest.fmtPct(plan.wasteCleared) + ' of the waste and files ' +
        Rest.fmtPct(plan.memoriesFiled) + ' of the day’s memories, so nothing rides into tomorrow. Run several ' +
        'days and the gauges hold steady.';
    } else if (plan.deficit.memory && plan.memoriesFiled < 0.6) {
      note = 'Memory-bound: only ' + Rest.fmtPct(plan.memoriesFiled) + ' of the debt is filed by morning. ' +
        (plan.screens ? 'Late screens cost the night its REM, where much of the filing happens. '
                      : 'Deep sleep and REM do the filing — a short night leaves memories unfiled. ') +
        'The debt compounds lap after lap.';
    } else if (plan.deficit.waste) {
      note = 'Waste-bound: the night clears only ' + Rest.fmtPct(plan.wasteCleared) + ', so barrels ride into ' +
        'tomorrow. Deep sleep runs the wash at double speed — add sleep, cut caffeine and screens, or raise ' +
        'Exercise to deepen it.';
    } else {
      note = 'Strained: the brain is getting by, but with little margin. Sleep pressure or waste is sitting high ' +
        'at dawn; a couple of bad nights would tip it into a deficit.';
    }
    el['sum-note'].textContent = note;
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------------------------------------------------------------- exports */

  global.UI = {
    init: init,
    paint: paint,
    run: function () { Sim.run(); paint(true); },
    resetAll: function () { Sim.replayTour(); Sim.run(); paint(true); },
    showDistrict: showDistrict,
    unpin: function () { pinnedDistrict = null; updateChips(); },
    activeDistrict: function () { return pinnedDistrict || activeDistrict; },
    takeFlyTo: function () { var f = flyTo; flyTo = null; return f; },
    el: el
  };
})(window);
