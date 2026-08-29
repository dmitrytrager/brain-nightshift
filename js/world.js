/* world.js: the static place — a 24-hour ring, its stations, districts, props.
 *
 * Nothing here animates and nothing here computes the lesson. This file only
 * answers "where is each hour of the day, and what does each place mean".
 *
 * The place is a ring road, because the thing being taught is a cycle: one lap
 * is one day-and-night, and running several laps is running several days. The
 * top of the ring is daylight, warm; the bottom is the night, cool. The truck
 * drives it clockwise, loading waste and memories through the day and offloading
 * them at the night depots — unless a late-screens fork sends it the short way
 * round and it arrives at morning still loaded.
 *
 * Two contracts the rest of the code depends on:
 *   routes[name]      a polyline the truck travels, parameterised by distance
 *   stations[name]    distances along that polyline that fire a model step
 */
(function (global) {
  'use strict';

  var Iso = global.Iso;
  var makeRoute = Iso.makeRoute;

  /* ---- routes ------------------------------------------------------------ */

  /* The day: dawn on the left, clockwise across the bright top of the ring to
     the Dusk hub on the right, where the road forks for the night. */
  var DAY = makeRoute([
    [9, 16],    // 0 Waking
    [11, 8],    // 1 corner
    [23, 6],    // 2 Deep Work
    [37, 6],    // 3 The Green
    [48, 8],    // 4 The Table
    [54, 14],   // 5 corner
    [56, 21],   // 6 Afternoon Dip
    [55, 27]    // 7 Dusk hub — the fork
  ]);

  /* The recommended night: the full outer loop across the dark bottom of the
     ring, through every maintenance depot and home to Waking. */
  var NIGHT = makeRoute([
    [55, 27],   // 0 hub
    [53, 33],   // 1 Wind-down
    [46, 39],   // 2 corner
    [40, 41],   // 3 Falling Asleep
    [29, 42],   // 4 Deep Sleep — the depot the ring is built around
    [18, 40],   // 5 REM — the Dream Studio
    [11, 34],   // 6 Before Dawn
    [9, 24],    // 7 corner
    [9, 16]     // 8 back at Waking — the day closes
  ]);

  /* The short night a late-screens evening buys: a detour out past The Scroll,
     then a chord across the inside of the ring that clips past the Deep Sleep
     depot and misses the Dream Studio entirely. Starts and ends where the calm
     night does, so the loss is visible as a shorter road. */
  var SCREENS = makeRoute([
    [55, 27],   // 0 hub
    [60, 32],   // 1 The Scroll — the late detour
    [50, 37],   // 2 corner
    [40, 41],   // 3 Falling Asleep (shared with the calm night)
    [29, 42],   // 4 Deep Sleep (shared, but entered late so less gets done)
    [16, 35],   // 5 the chord cuts inside, above the Dream Studio
    [11, 34],   // 6 Before Dawn (shared)
    [9, 16]     // 7 back at Waking
  ]);

  /* `dwell` is how long the truck waits once the reader has already read this
     district. The much longer first-visit stop is derived from the write-up
     length; see readSeconds() below. */
  function station(route, idx, id, dwell) {
    return { dist: route.cum[idx], id: id, dwell: dwell == null ? 0.8 : dwell };
  }

  var STATIONS = {
    day: [
      station(DAY, 0, 'wake', 1.4),
      station(DAY, 2, 'work', 1.8),
      station(DAY, 3, 'green', 1.6),
      station(DAY, 4, 'table', 1.4),
      station(DAY, 6, 'dip', 1.8)
    ],
    night: [
      station(NIGHT, 1, 'winddown', 1.6),
      station(NIGHT, 3, 'onset', 1.4),
      station(NIGHT, 4, 'sws', 1.9),
      station(NIGHT, 5, 'dream', 1.7),
      station(NIGHT, 6, 'dawn', 1.6)
    ],
    screens: [
      station(SCREENS, 1, 'scroll', 1.6),
      station(SCREENS, 3, 'onset', 1.4),
      station(SCREENS, 4, 'sws', 1.9),
      station(SCREENS, 6, 'dawn', 1.6)
    ]
  };

  /* One model step per district here; the indirection keeps a region that is
     visited twice (a re-entrant loop, a second pass) from charging the reader
     for a second read of the same text. */
  var STATION_TO_DISTRICT = {
    wake: 'wake', work: 'work', green: 'green', table: 'table', dip: 'dip',
    winddown: 'winddown', scroll: 'scroll', onset: 'onset', sws: 'sws',
    dream: 'dream', dawn: 'dawn'
  };

  /* ---- palette ----------------------------------------------------------- */

  /* A printed-diagram palette: muted inks on a pale ground, warming toward the
     day at the top of the ring and cooling into the night at the bottom. */
  var C = {
    sun:    '#d9a441',   // Waking — sunrise amber
    work:   '#4a7a9b',   // Deep Work — focused blue
    green:  '#5f8f52',   // The Green — park
    table:  '#c08a4a',   // The Table — warm
    coffee: '#a6763e',   // Afternoon Dip — coffee brown
    wind:   '#6f63a8',   // Wind-down — calm violet
    screen: '#3d9fb8',   // The Scroll — cold blue light
    onset:  '#5f79a0',   // Falling Asleep — dusk blue
    wash:   '#3f8a9b',   // Deep Sleep — clean water blue
    dream:  '#7d6bb0',   // REM — dream violet
    dawn:   '#d98a5a',   // Before Dawn — sunrise again
    ink:    '#4a4540',
    paperWarm: '#e9e2d0',
    paperCool: '#d5dae1',
    road:   '#c9c4b6',
    roadTop:'#d8d3c6',
    roadNight: '#b9bcc4',
    roadNightTop: '#c7cbd2'
  };

  /* ---- districts (clickable, narrated) ----------------------------------- */

  /* `tag` is two to four words. `short` is one sentence readable while the
     truck is still slowing down. `body` is 60-110 words, concrete and tied to
     what you can see. Read the shorts in order and you have the whole day. */
  var DISTRICTS = [
    {
      id: 'wake', name: 'Waking', x: 9, y: 16, r: 4.4, color: C.sun,
      tag: 'A new day begins',
      short: 'The truck rolls out at dawn — how loaded it starts depends entirely on last night.',
      body: 'Every lap of this ring is one day, and the truck is the state of your brain. It begins each morning carrying whatever last night failed to clear: leftover waste in its barrels, unfiled memories in its boxes, sleep pressure still on the gauge. A good night sends it out nearly empty and sharp; a short one sends it out already behind. Watch the three gauges as it drives — waste and memory debt build all day and can only be paid down at night. The book’s whole argument starts here: rest is not what happens once the work stops, it is the work.'
    },
    {
      id: 'work', name: 'Deep Work', x: 23, y: 6, r: 4.6, color: C.work,
      tag: 'Focus, and its cost',
      short: 'Focused work is where learning is loaded — and where the brain burns hardest.',
      body: 'Concentrated work is the brain at full metabolic tilt. It is where new memories are acquired — the truck picks up boxes here — but nothing files them yet; that waits for tonight. It also produces the most metabolic waste, so the barrels fill fastest on this stretch. The practice the book urges is not to work less but to work in real blocks and then genuinely stop: switching tasks constantly holds the brain in a costly half-engaged state and files nothing. Turn Downtime up and the same work loads a little less, because true breaks are built into it.'
    },
    {
      id: 'green', name: 'The Green', x: 37, y: 6, r: 4.4, color: C.green,
      tag: 'A walk, a blank stare',
      short: 'A genuine break is not idleness — the Default Mode Network files as you rest.',
      body: 'This is the heart of the book. When you stop concentrating — a walk in a park, a stare out of a window, a mind let off the leash — the brain does not switch off. It switches to the Default Mode Network and starts replaying and filing the morning’s memories; you can watch a box or two come off the truck here in broad daylight. Attention, worn down by focus, is restored by nature and quiet in a way more stimulation never gives. Downtime is how much of this you allow: drag it down and the day turns relentless, and nothing is filed until you sleep — if you sleep enough.'
    },
    {
      id: 'table', name: 'The Table', x: 48, y: 8, r: 4.2, color: C.table,
      tag: 'Food and company',
      short: 'A shared meal is a pause the brain uses — connection is maintenance, not time off.',
      body: 'Stopping to eat, and eating with other people, is another kind of rest the brain puts to work: a break in the metabolic load and a dose of the social connection the book ties, across a lifetime, to a slower-ageing brain. A little more filing happens here. The practice is easy to name and easy to skip — eat away from the work, and with someone when you can. Loneliness, sustained, is a stressor the resting brain never quite escapes; company is part of how it settles.'
    },
    {
      id: 'dip', name: 'The Afternoon Dip', x: 56, y: 21, r: 4.6, color: C.coffee,
      tag: 'The 3pm slump',
      short: 'Alertness has a daily rhythm — and caffeine hides the dip without paying it off.',
      body: 'Early afternoon is the low point of the body clock: sleep pressure has built all morning and the clock’s push is at its weakest, so you feel the slump. It is real, and it is the ideal window for the most underrated practice in the book — a short nap, which sheds a little sleep pressure and clears a few barrels. Caffeine is the tempting alternative: it blocks the receptor that reads sleep pressure, so you feel sharper — watch daytime alertness rise — while lowering none of it. The debt is hidden, not paid, and taken late it steals from tonight’s deep sleep. Slide Caffeine up and watch the night that follows.'
    },
    {
      id: 'winddown', name: 'Wind-down', x: 53, y: 33, r: 4.4, color: C.wind,
      tag: 'Dim the lights',
      short: 'A calm, dark, screen-free hour lets sleep arrive quickly and go deep.',
      body: 'What you do in the last waking hour decides the night. Low light, no new input, nothing urgent: melatonin rises on schedule, you fall asleep fast, and the deep phase — the one that does the cleaning — gets its full length. This is the wind-down, the highest-leverage practice on the map and the one that costs nothing. The alternative is drawn as a fork: switch on Screens and the truck takes the other road, out past The Scroll. This road protects the only stretch of the whole day when the barrels actually get emptied.'
    },
    {
      id: 'scroll', name: 'The Scroll', x: 60, y: 32, r: 4.2, color: C.screen,
      tag: 'One more scroll',
      short: 'Late screens push sleep later and thin the deep phase — the clean-up window shrinks.',
      body: 'This is the road the truck takes when Screens are on. Bright light late tells the brain it is still day, so melatonin is delayed and you lie awake longer — the barrels keep filling while you scroll. When sleep finally comes it is shallower, the deep phase thinner; and because REM is packed into the end of the night, a night that starts late loses its REM outright — watch the truck skip the Dream Studio ahead. None of this is a disaster once. Night after night, it is exactly how the deficit compounds.'
    },
    {
      id: 'onset', name: 'Falling Asleep', x: 40, y: 41, r: 4.2, color: C.onset,
      tag: 'The gate to the night',
      short: 'Sleep pressure starts to fall the moment you drift off — and clearance begins to rise.',
      body: 'As you cross into sleep, the gauge that climbed all day finally turns down: Process S, the pressure built from a day of adenosine, decays fastest in the first hours of sleep. The spaces between brain cells begin to open and fluid starts to move through them. How long this gate takes — the sleep latency — is stretched by caffeine and by late screens, and a brain that took an hour to fall asleep has an hour less to clean. Everything past here is the maintenance the whole day was waiting for.'
    },
    {
      id: 'sws', name: 'Deep Sleep', x: 29, y: 42, r: 5.0, color: C.wash,
      tag: 'Deep sleep: the clean-up',
      short: 'Slow-wave sleep is when the brain is literally washed and the day’s memories are filed.',
      body: 'This is the depot the whole ring is built around. In deep, slow-wave sleep the channels between neurons widen and cerebrospinal fluid flushes through, carrying out the metabolic waste that built up all day — including the amyloid proteins linked to Alzheimer’s. Clearance runs about twice as fast as in waking; the truck empties its barrels here. At the same time the day’s labile memories are replayed out of the hippocampus and filed into the cortex for keeps, and the boxes come off too. This is why the book insists the resting brain is the working brain. Cut this phase short and both jobs are left half-done.'
    },
    {
      id: 'dream', name: 'The Dream Studio', x: 18, y: 40, r: 4.4, color: C.dream,
      tag: 'REM: sense and feeling',
      short: 'REM stitches emotional and procedural threads — and it is the first thing a short night loses.',
      body: 'Later in the night the brain enters REM and dreams. This is where emotional memories are processed and defused, where skills and patterns are consolidated, and where distant ideas get linked in the way that makes a problem look solved by morning. It costs the truck its last few boxes. Crucially REM is concentrated in the final hours of sleep, so it is the first casualty of a night cut short: sleep six hours instead of eight and you lose a disproportionate share of your REM, not a flat slice. The Screens road skips this station outright.'
    },
    {
      id: 'dawn', name: 'Before Dawn', x: 11, y: 34, r: 4.2, color: C.dawn,
      tag: 'Morning, and the tally',
      short: 'As the night ends, whatever is left in the truck is carried straight into tomorrow.',
      body: 'Light sleep carries the brain up toward waking, and the day-ring closes where it began. Now the accounting: if the night was long and deep, the truck is nearly empty and sleep pressure is low, so tomorrow starts rested. If it was short, shallow or late, the leftover barrels and boxes ride into the next lap and the day after starts further behind. That is the compounding the book keeps returning to. Run several days on the same settings and watch the gauges either settle into a sustainable rhythm — or climb, lap after lap, into deficit.'
    }
  ];

  var DISTRICT_BY_ID = {};
  DISTRICTS.forEach(function (d) { DISTRICT_BY_ID[d.id] = d; });

  /* First-visit stop, in seconds, scaled to how much there is to read. Floor
     keeps a short write-up on screen long enough to notice; ceiling stops the
     longest one parking the truck for a minute. */
  function readSeconds(stationId) {
    var d = DISTRICT_BY_ID[STATION_TO_DISTRICT[stationId] || stationId];
    if (!d) return 9;
    var words = (d.short + ' ' + d.body).split(/\s+/).length;
    return Math.min(26, Math.max(9, words / 3.8 + 3.5));
  }

  /* ---- buildings and props ----------------------------------------------- */

  var buildings = [];
  var props = [];

  function put(o) { buildings.push(o); return o; }

  function block(x, y, o) {
    put({
      x: x, y: y, z: 0, w: o.w, d: o.d, h: o.h, color: o.color,
      roof: o.roof, roofH: o.roofH,
      windows: { cols: o.cols || 3, seed: Math.round(x * 7 + y * 13), color: o.lit }
    });
  }

  /* Distance from (x, y) to the nearest road, so scenery can be scattered
     without landing on a carriageway. */
  function distToRoutes(x, y) {
    var best = 1e9;
    [DAY, NIGHT, SCREENS].forEach(function (r) {
      r.segs.forEach(function (s) {
        var vx = s.b.x - s.a.x, vy = s.b.y - s.a.y;
        var t = ((x - s.a.x) * vx + (y - s.a.y) * vy) / (vx * vx + vy * vy);
        t = Math.max(0, Math.min(1, t));
        var d = Math.hypot(x - (s.a.x + vx * t), y - (s.a.y + vy * t));
        if (d < best) best = d;
      });
    });
    return best;
  }

  /* Filed memories stack on the archive floor beside the Deep Sleep depot: one
     crate per box filed on this run, curled into the depot yard. */
  var ARCHIVE_MAX = 9;
  function archivePos(i) {
    var row = i % 3, col = (i / 3) | 0;
    return { x: 31.4 + col * 0.95, y: 44.0 - row * 0.85 };
  }

  /* Emptied waste barrels pile at the wash outfall while the truck is being
     cleaned out at Deep Sleep. */
  var DRAIN_MAX = 10;
  function drainPos(i) {
    var row = i % 2, col = (i / 2) | 0;
    return { x: 25.6 - col * 0.8, y: 43.6 - row * 0.9 };
  }

  function build() {
    if (buildings.length) return;

    /* -- Waking: a sunrise dial on a plinth ------------------------------- */
    put({ kind: 'sun', x: 8.6, y: 13.6, color: C.sun });
    block(5.0, 18.6, { w: 2.6, d: 2.2, h: 2.0, color: '#e0d4b4', cols: 3, lit: C.sun, roof: '#c3ad7e', roofH: 0.6 });

    /* -- Deep Work: a focused-work tower with lit monitors ---------------- */
    put({ kind: 'desk', x: 23.0, y: 3.4, color: C.work });
    block(18.6, 3.2, { w: 2.4, d: 2.2, h: 2.4, color: '#bccbd8', cols: 3, lit: C.work });
    block(27.4, 3.2, { w: 2.2, d: 2.0, h: 1.8, color: '#c3cfdb', cols: 2, lit: C.work });

    /* -- The Green: a stand of trees around a clearing -------------------- */
    put({ kind: 'park', x: 37.0, y: 3.2, color: C.green });

    /* -- The Table: a long table with company ----------------------------- */
    put({ kind: 'table', x: 48.4, y: 5.2, color: C.table });
    block(52.6, 6.0, { w: 2.2, d: 2.0, h: 1.8, color: '#ddcbac', cols: 2, lit: C.table });

    /* -- The Afternoon Dip: an oversized coffee cup and a slack clock ------
       set well back from the road so the domed cup never swallows the truck */
    put({ kind: 'coffee', x: 59.4, y: 18.2, color: C.coffee });
    block(59.6, 24.6, { w: 2.2, d: 2.0, h: 1.7, color: '#d9c6a8', cols: 2, lit: C.coffee });

    /* -- Wind-down: a low lamp and a book, warm and dim ------------------- */
    put({ kind: 'lamp2', x: 55.4, y: 31.0, color: C.wind });

    /* -- The Scroll: a glowing phone on a stand, cold blue light ---------- */
    put({ kind: 'phone', x: 62.4, y: 30.4, color: C.screen });

    /* -- Falling Asleep: a bed under a crescent moon ---------------------- */
    put({ kind: 'bed', x: 40.0, y: 43.6, color: C.onset });

    /* -- Deep Sleep: the wash-works and the archive, the depot yard -------
       In this projection a solid at (mx, my) hides the road point at (mx, by)
       once half its footprint exceeds its setback, so the tall works stand
       south of the road it serves. */
    put({ kind: 'wash', x: 27.6, y: 45.0, color: C.wash });
    put({ kind: 'archive', x: 32.0, y: 45.2, color: '#8a8f7a' });

    /* -- The Dream Studio: a projector throwing a swirl ------------------- */
    put({ kind: 'studio', x: 17.6, y: 43.0, color: C.dream });

    /* -- Before Dawn: a horizon arch the road passes under ---------------- */
    put({ kind: 'archPost', x: 8.2, y: 33.0, color: C.dawn });
    put({ kind: 'archBeam', x: 10.0, y: 34.4, color: C.dawn });
    put({ kind: 'archPost', x: 11.8, y: 35.8, color: C.dawn });

    /* -- background scenery: quiet blocks and trees, day-warm to night-cool */
    var spots = [
      [17, 12], [30, 12], [44, 14], [50, 16], [15, 22], [33, 22], [45, 24],
      [24, 16], [38, 18], [52, 22], [21, 30], [34, 34], [46, 34], [24, 38],
      [6, 26], [14, 40], [50, 30], [42, 30], [28, 26], [36, 26]
    ];
    spots.forEach(function (s, i) {
      if (distToRoutes(s[0], s[1]) < 2.8) return;
      var night = s[1] > 24;
      var n = Iso.hash2(s[0], s[1], 3);
      if (n < 0.32) {
        block(s[0], s[1], {
          w: 1.7 + n * 1.5, d: 1.5 + n, h: 1.3 + n * 1.5,
          color: night ? '#c3c8cf' : '#ddd4bf', cols: 2, lit: night ? '#8f98a4' : '#a89a7c',
          roof: night ? '#a7adb4' : '#bfae8c', roofH: 0.5
        });
      } else {
        props.push({ kind: n < 0.7 ? 'tree' : 'lamp', x: s[0], y: s[1], seed: i, night: night });
      }
    });
  }

  global.World = {
    GW: 64, GH: 48,
    routes: { day: DAY, night: NIGHT, screens: SCREENS },
    stations: STATIONS,
    districts: DISTRICTS,
    districtById: DISTRICT_BY_ID,
    stationToDistrict: STATION_TO_DISTRICT,
    readSeconds: readSeconds,
    buildings: buildings,
    props: props,
    palette: C,
    archivePos: archivePos, ARCHIVE_MAX: ARCHIVE_MAX,
    drainPos: drainPos, DRAIN_MAX: DRAIN_MAX,
    distToRoutes: distToRoutes,
    build: build
  };
})(window);
