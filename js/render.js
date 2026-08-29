/* render.js: a canvas 2D painter's-algorithm renderer.
 *
 * There is no z-buffer and no 3D library. Everything with a footprint on the
 * ground goes into one list, that list is sorted by x + y (distance from the
 * camera in this projection), and it is painted back to front. Get that one
 * pass right and the scene composites correctly for free.
 *
 * Layers, in order: sky, ground, district washes, roads, THE SORTED PASS,
 * then screen-space labels with the world transform removed.
 *
 * The engine parts (sky, ground, zones, roads, labels, the sorted pass itself)
 * keep the template's shape. Only the landmark functions and the truck's cargo
 * are specific to this project.
 */
(function (global) {
  'use strict';

  var Iso = global.Iso, World = global.World, Sim = global.Sim, Rest = global.Rest;
  var P = Iso.project;

  var cam = null, ctx = null, t = 0;
  var labels = [];
  var showLabels = true;
  var C = World.palette;

  /* ------------------------------------------------------------------ sky */

  function drawSky(w, h) {
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#eef1f4');
    g.addColorStop(0.55, '#e9ecec');
    g.addColorStop(1, '#e2e2e0');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  /* --------------------------------------------------------------- ground */

  function plate(inset, z) {
    return [
      P(inset, inset, z), P(World.GW - inset, inset, z),
      P(World.GW - inset, World.GH - inset, z), P(inset, World.GH - inset, z)
    ];
  }

  function drawGround() {
    ctx.fillStyle = 'rgba(120,124,118,0.30)';
    Iso.poly(ctx, plate(-0.9, -0.35));

    /* a warm day at the top of the ring, cooling into night at the bottom */
    var top = P(World.GW / 2, 0, 0), bot = P(World.GW / 2, World.GH, 0);
    var g = ctx.createLinearGradient(top.x, top.y, bot.x, bot.y);
    g.addColorStop(0, '#c9b98f');       // warm daylight ground
    g.addColorStop(0.5, '#a9ad94');
    g.addColorStop(1, '#5b6472');       // cool night ground
    ctx.fillStyle = g;
    Iso.poly(ctx, plate(0, 0));

    for (var gx = 1; gx < World.GW; gx += 2) {
      for (var gy = 1; gy < World.GH; gy += 2) {
        var n = Iso.hash2(gx, gy, 17);
        if (n < 0.5) continue;
        var night = gy > 25;
        ctx.fillStyle = night
          ? Iso.rgba(n < 0.75 ? '#6a7280' : '#59616e', 0.5)
          : Iso.rgba(n < 0.75 ? '#9aad74' : '#8aa268', 0.55);
        Iso.disc(ctx, gx + n, gy + (1 - n), 0, 0.7 + n * 0.5);
      }
    }

    ctx.strokeStyle = 'rgba(60,58,56,0.30)';
    ctx.lineWidth = 1.4;
    Iso.polyLine(ctx, plate(0, 0), true);
  }

  function drawZones(activeId) {
    for (var i = 0; i < World.districts.length; i++) {
      var d = World.districts[i];
      var on = d.id === activeId;
      ctx.fillStyle = Iso.rgba(d.color, on ? 0.18 : 0.06);
      Iso.disc(ctx, d.x, d.y, 0.01, d.r);
      if (on) {
        ctx.strokeStyle = Iso.rgba(d.color, 0.5);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        var p = P(d.x, d.y, 0.01);
        ctx.ellipse(p.x, p.y, d.r * Iso.TW * 1.41421, d.r * Iso.TH * 1.41421, 0, 0, 6.2832);
        ctx.stroke();
      }
    }
  }

  /* ---------------------------------------------------------------- roads */

  function roadQuad(a, b, width, dz) {
    var dx = b.x - a.x, dy = b.y - a.y;
    var len = Math.hypot(dx, dy) || 1;
    var nx = -dy / len * width / 2, ny = dx / len * width / 2;
    var za = (a.z || 0) + (dz || 0), zb = (b.z || 0) + (dz || 0);
    Iso.poly(ctx, [
      P(a.x + nx, a.y + ny, za), P(b.x + nx, b.y + ny, zb),
      P(b.x - nx, b.y - ny, zb), P(a.x - nx, a.y - ny, za)
    ]);
  }

  function drawRoute(route, opts) {
    var width = opts.width, i, s;

    ctx.fillStyle = opts.shoulder || C.road;
    for (i = 0; i < route.segs.length; i++) {
      s = route.segs[i];
      roadQuad(s.a, s.b, width + 0.5, 0);
      Iso.disc(ctx, s.a.x, s.a.y, s.a.z || 0, (width + 0.5) / 2);
    }
    var last = route.pts[route.pts.length - 1];
    Iso.disc(ctx, last.x, last.y, last.z || 0, (width + 0.5) / 2);

    ctx.fillStyle = opts.surface || C.roadTop;
    for (i = 0; i < route.segs.length; i++) {
      s = route.segs[i];
      roadQuad(s.a, s.b, width, 0.005);
      Iso.disc(ctx, s.a.x, s.a.y, (s.a.z || 0) + 0.005, width / 2);
    }
    Iso.disc(ctx, last.x, last.y, (last.z || 0) + 0.005, width / 2);

    ctx.strokeStyle = opts.dash || 'rgba(96,90,78,0.35)';
    ctx.lineWidth = 1.3;
    ctx.setLineDash([6, 7]);
    ctx.beginPath();
    for (i = 0; i < route.pts.length; i++) {
      var p = P(route.pts[i].x, route.pts[i].y, (route.pts[i].z || 0) + 0.01);
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawRoads() {
    /* the day is a warm road; the calm night is a cool one; the screens
       detour is drawn only when it is the road actually taken, in cold blue */
    var screens = Sim.state.lowNightThisTrip;
    drawRoute(World.routes.night, { width: 2.4, shoulder: C.roadNight, surface: C.roadNightTop, dash: 'rgba(80,92,120,0.4)' });
    if (screens) {
      drawRoute(World.routes.screens, { width: 2.2, shoulder: '#9fb3bd', surface: '#b6cad2', dash: 'rgba(61,159,184,0.55)' });
    }
    drawRoute(World.routes.day, { width: 2.6 });
  }

  /* ----------------------------------------------------------- landmarks  */

  var FACE_ANG = Math.atan2(Iso.TH, Iso.TW);
  var FACE_U = Math.hypot(Iso.TW, Iso.TH);

  function active(id) { return Sim.state.station === id; }

  /* a soft radial glow on the ground, for a district that is active right now */
  function glow(x, y, r, color, a) {
    var p = P(x, y, 0.05);
    var g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * Iso.TW * 1.4);
    g.addColorStop(0, Iso.rgba(color, Math.min(0.6, a)));
    g.addColorStop(1, Iso.rgba(color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r * Iso.TW * 1.4, r * Iso.TH * 1.4, 0, 0, 6.2832);
    ctx.fill();
  }

  /* Waking: a sunrise disc on a plinth, rays fanning up the road. */
  function drawSun(b) {
    Iso.box(ctx, { x: b.x - 1.1, y: b.y - 1.0, z: 0, w: 2.2, d: 2.0, h: 0.9, color: '#d7cba7' });
    var lit = active('wake') || active('dawn');
    var p = P(b.x, b.y - 0.1, 0.9);
    /* rays */
    ctx.strokeStyle = Iso.rgba(b.color, lit ? 0.9 : 0.5);
    ctx.lineWidth = 2;
    for (var i = 0; i < 7; i++) {
      var a = -Math.PI + i * Math.PI / 6;
      ctx.beginPath();
      ctx.moveTo(p.x + Math.cos(a) * 26, p.y - 6 + Math.sin(a) * 13);
      ctx.lineTo(p.x + Math.cos(a) * 40, p.y - 6 + Math.sin(a) * 20);
      ctx.stroke();
    }
    /* the half-sun */
    ctx.fillStyle = Iso.shade(b.color, lit ? 1.12 : 0.92);
    ctx.beginPath();
    ctx.ellipse(p.x, p.y - 6, 1.15 * FACE_U, 1.0 * Iso.TZ, 0, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(74,64,40,0.4)'; ctx.lineWidth = 1.2; ctx.stroke();
    if (lit) glow(b.x, b.y, 1.9, b.color, 0.45 + 0.25 * Math.sin(t * 4));
  }

  /* Deep Work: a tower with a glowing monitor face. */
  function drawDesk(b) {
    Iso.box(ctx, {
      x: b.x - 1.1, y: b.y - 1.1, z: 0, w: 2.2, d: 2.2, h: 3.4, color: b.color,
      windows: { cols: 3, seed: 5, color: Iso.mix(b.color, '#ffffff', 0.5) }
    });
    /* a bright screen on the +y wall */
    var lit = active('work');
    var p = P(b.x, b.y + 1.1, 2.2);
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(FACE_ANG);
    ctx.fillStyle = Iso.rgba(lit ? '#bfe0ec' : '#8fb2c2', lit ? 0.95 : 0.6);
    ctx.fillRect(-0.6 * FACE_U, -0.6 * Iso.TZ, 1.2 * FACE_U, 1.0 * Iso.TZ);
    ctx.strokeStyle = 'rgba(40,54,64,0.5)'; ctx.lineWidth = 1.4;
    ctx.strokeRect(-0.6 * FACE_U, -0.6 * Iso.TZ, 1.2 * FACE_U, 1.0 * Iso.TZ);
    ctx.restore();
    if (lit) glow(b.x, b.y, 1.8, b.color, 0.4);
  }

  /* The Green: a cluster of trees around a clearing. */
  function drawPark(b) {
    var pts = [[-1.4, -0.3], [0, -1.3], [1.4, -0.4], [1.0, 1.0], [-1.0, 1.1], [0.1, 0.2]];
    for (var i = 0; i < pts.length; i++) {
      var n = Iso.hash2(b.x + i, b.y, i + 2);
      var x = b.x + pts[i][0], y = b.y + pts[i][1];
      Iso.cylinder(ctx, { x: x, y: y, z: 0, r: 0.16, h: 0.9 + n * 0.4, color: '#8a7358' });
      var r = 0.8 + n * 0.5;
      ctx.fillStyle = i % 2 ? '#5f8f52' : '#6d9c5f';
      Iso.disc(ctx, x, y, 1.4 + n * 0.7, r);
      ctx.fillStyle = Iso.rgba('#ffffff', 0.16);
      Iso.disc(ctx, x - r * 0.25, y - r * 0.25, 1.5 + n * 0.7, r * 0.55);
    }
    if (active('green')) glow(b.x, b.y, 2.1, b.color, 0.4);
  }

  /* The Table: a long low table with stools and plates. */
  function drawTable(b) {
    Iso.box(ctx, { x: b.x - 1.6, y: b.y - 0.5, z: 0, w: 3.2, d: 1.0, h: 0.7, color: Iso.mix(b.color, '#ffffff', 0.2) });
    Iso.box(ctx, { x: b.x - 1.7, y: b.y - 0.6, z: 0.7, w: 3.4, d: 1.2, h: 0.12, color: b.color });
    for (var i = 0; i < 4; i++) {
      Iso.cylinder(ctx, { x: b.x - 1.2 + i * 0.8, y: b.y - 1.1, z: 0, r: 0.18, h: 0.5, color: '#9a7c58' });
      Iso.cylinder(ctx, { x: b.x - 1.2 + i * 0.8, y: b.y + 1.1, z: 0, r: 0.18, h: 0.5, color: '#9a7c58' });
      ctx.fillStyle = Iso.rgba('#f2ede0', 0.9);
      Iso.disc(ctx, b.x - 1.1 + i * 0.75, b.y, 0.83, 0.16);
    }
    if (active('table')) glow(b.x, b.y, 1.8, b.color, 0.4);
  }

  /* The Afternoon Dip: an oversized coffee cup, steaming when it is caffeine. */
  function drawCoffee(b) {
    Iso.cylinder(ctx, { x: b.x, y: b.y, z: 0, r: 1.15, h: 1.9, color: '#efe9dd', ring: 0.16, topShade: 0.7 });
    /* the dark surface of the coffee */
    var p = P(b.x, b.y, 1.9);
    ctx.fillStyle = Iso.shade(b.color, 0.8);
    ctx.beginPath(); ctx.ellipse(p.x, p.y, 1.0 * Iso.TW * 1.41, 1.0 * Iso.TH * 1.41, 0, 0, 6.2832); ctx.fill();
    /* handle */
    var hp = P(b.x + 1.2, b.y + 1.2, 1.1);
    ctx.strokeStyle = '#e4ddcd'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(hp.x, hp.y, 12, -1.2, 1.2); ctx.stroke();
    /* steam that thickens with caffeine */
    var cups = Sim.state.caffeine;
    if (cups > 0) {
      ctx.strokeStyle = Iso.rgba('#ffffff', 0.35 + 0.1 * Math.min(3, cups));
      ctx.lineWidth = 2 + Math.min(3, cups);
      for (var i = 0; i < 2; i++) {
        ctx.beginPath();
        for (var k = 0; k < 5; k++) {
          var zz = 1.9 + k * 0.4;
          var q = P(b.x + Math.sin(t * 2 + k + i) * 0.25, b.y - 0.2 - i * 0.3, zz);
          if (k === 0) ctx.moveTo(q.x, q.y); else ctx.lineTo(q.x, q.y);
        }
        ctx.stroke();
      }
    }
    if (active('dip')) glow(b.x, b.y, 1.9, b.color, 0.4);
  }

  /* Wind-down: a warm floor lamp beside a book. */
  function drawLamp2(b) {
    Iso.cylinder(ctx, { x: b.x, y: b.y, z: 0, r: 0.12, h: 2.4, color: '#8f8a7c' });
    var lit = active('winddown');
    var p = P(b.x, b.y, 2.4);
    ctx.fillStyle = Iso.shade(b.color, lit ? 1.1 : 0.85);
    ctx.beginPath();
    ctx.moveTo(p.x - 16, p.y); ctx.lineTo(p.x + 16, p.y);
    ctx.lineTo(p.x + 10, p.y - 16); ctx.lineTo(p.x - 10, p.y - 16);
    ctx.closePath(); ctx.fill();
    Iso.box(ctx, { x: b.x + 0.5, y: b.y - 0.3, z: 0, w: 0.9, d: 0.6, h: 0.18, color: Iso.mix(b.color, '#ffffff', 0.3) });
    if (lit) glow(b.x, b.y, 1.7, b.color, 0.4 + 0.15 * Math.sin(t * 3));
  }

  /* The Scroll: a phone slab on a stand, cold blue light, pulsing awake. */
  function drawPhone(b) {
    Iso.cylinder(ctx, { x: b.x, y: b.y, z: 0, r: 0.1, h: 1.2, color: '#7d8790' });
    var lit = active('scroll');
    var pulse = 0.6 + 0.4 * Math.sin(t * 6);
    var p = P(b.x, b.y, 1.2);
    ctx.save(); ctx.translate(p.x, p.y - 18); ctx.rotate(FACE_ANG * 0.5);
    ctx.fillStyle = Iso.rgba(b.color, lit ? 0.55 + 0.4 * pulse : 0.7);
    roundRectPath(-13, -22, 26, 44, 5); ctx.fill();
    ctx.fillStyle = Iso.rgba('#eafaff', lit ? 0.5 + 0.4 * pulse : 0.4);
    roundRectPath(-10, -18, 20, 36, 3); ctx.fill();
    ctx.restore();
    if (lit) glow(b.x, b.y, 1.7, b.color, 0.5 * pulse + 0.2);
  }

  /* Falling Asleep: a bed with a pillow under a crescent moon. */
  function drawBed(b) {
    Iso.box(ctx, { x: b.x - 1.3, y: b.y - 0.9, z: 0, w: 2.6, d: 1.8, h: 0.5, color: '#8f96a6' });
    Iso.box(ctx, { x: b.x - 1.2, y: b.y - 0.8, z: 0.5, w: 2.4, d: 1.6, h: 0.28, color: Iso.mix(b.color, '#ffffff', 0.35) });
    Iso.box(ctx, { x: b.x - 1.15, y: b.y - 0.7, z: 0.78, w: 0.7, d: 1.4, h: 0.24, color: '#eef0f4' });   // pillow
    /* crescent moon overhead */
    var p = P(b.x + 1.2, b.y - 1.4, 3.2);
    ctx.fillStyle = Iso.rgba('#e7ecf2', 0.9);
    ctx.beginPath(); ctx.arc(p.x, p.y, 9, 0, 6.2832); ctx.fill();
    ctx.fillStyle = ctx.createPattern ? '#e2e2e0' : '#e2e2e0';
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath(); ctx.arc(p.x + 4, p.y - 2, 8, 0, 6.2832); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    if (active('onset')) glow(b.x, b.y, 1.8, b.color, 0.4);
  }

  /* Deep Sleep: the wash-works — a round basin the truck's barrels drain into,
     concentric rings rippling when the clean-up is running. THE hero landmark. */
  function drawWash(b) {
    Iso.cylinder(ctx, { x: b.x, y: b.y, z: 0, r: 1.7, h: 0.9, color: Iso.mix(b.color, '#2b3b44', 0.25), ring: 0.5 });
    /* the water surface */
    var lit = active('sws');
    var p = P(b.x, b.y, 0.9);
    ctx.fillStyle = Iso.shade(b.color, lit ? 1.15 : 0.95);
    ctx.beginPath(); ctx.ellipse(p.x, p.y, 1.5 * Iso.TW * 1.41, 1.5 * Iso.TH * 1.41, 0, 0, 6.2832); ctx.fill();
    /* ripples */
    ctx.strokeStyle = Iso.rgba('#eaf6fb', lit ? 0.7 : 0.3); ctx.lineWidth = 1.5;
    for (var i = 0; i < 3; i++) {
      /* max() guards the ellipse radius: the phase can round a hair below zero
         as it wraps, and a negative radius throws rather than drawing nothing */
      var ph = Math.max(0, (t * (lit ? 1.4 : 0.4) + i / 3) % 1);
      ctx.globalAlpha = (1 - ph) * (lit ? 0.8 : 0.4);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, ph * 1.5 * Iso.TW * 1.41, ph * 1.5 * Iso.TH * 1.41, 0, 0, 6.2832);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    /* an inlet pipe from the road side */
    Iso.box(ctx, { x: b.x + 1.4, y: b.y - 2.0, z: 0, w: 0.5, d: 1.6, h: 0.6, color: '#8b93a0' });
    if (lit) glow(b.x, b.y, 2.6, b.color, 0.45 + 0.2 * Math.sin(t * 4));
  }

  /* Deep Sleep's neighbour: the memory archive — shelving that fills with the
     boxes filed tonight. */
  function drawArchive(b) {
    Iso.box(ctx, { x: b.x - 1.0, y: b.y - 1.0, z: 0, w: 2.0, d: 2.0, h: 0.3, color: '#7c8170' });
    for (var r = 0; r < 3; r++) {
      Iso.box(ctx, { x: b.x - 1.0, y: b.y - 1.0 + r * 0.7, z: 0, w: 2.0, d: 0.14, h: 1.7, color: b.color, edge: false });
    }
    if (active('sws')) glow(b.x, b.y, 1.4, b.color, 0.3);
  }

  /* The Dream Studio: a projector throwing a slow swirl of motes. */
  function drawStudio(b) {
    Iso.box(ctx, { x: b.x - 0.9, y: b.y - 0.9, z: 0, w: 1.8, d: 1.8, h: 1.4, color: b.color,
      windows: { cols: 2, seed: 9, color: Iso.mix(b.color, '#ffffff', 0.5) } });
    var lit = active('dream');
    var p = P(b.x, b.y, 1.8);
    var n = lit ? 14 : 7;
    for (var i = 0; i < n; i++) {
      var a = t * 1.3 + i * 6.2832 / n;
      var rr = 8 + (i % 4) * 5 + (lit ? 6 * Math.sin(t * 2 + i) : 0);
      ctx.fillStyle = Iso.rgba(Iso.mix(b.color, '#ffffff', 0.4), lit ? 0.8 : 0.4);
      ctx.beginPath();
      ctx.arc(p.x + Math.cos(a) * rr, p.y - 10 + Math.sin(a) * rr * 0.5, lit ? 2.4 : 1.6, 0, 6.2832);
      ctx.fill();
    }
    if (lit) glow(b.x, b.y, 1.9, b.color, 0.4);
  }

  /* Before Dawn: an arch the road passes under. Registered as three pieces so
     the near post sorts in front of the truck and the far post behind it. */
  function drawArchPost(b) {
    Iso.box(ctx, { x: b.x - 0.28, y: b.y - 0.28, z: 0, w: 0.56, d: 0.56, h: 3.0, color: b.color });
  }
  function drawArchBeam(b) {
    Iso.orientedBox(ctx, { x: b.x, y: b.y, z: 3.0, hx: 1, hy: 1, len: 4.4, wid: 0.4, h: 0.45, color: Iso.mix(b.color, '#ffffff', 0.2) });
    if (active('dawn')) glow(b.x, b.y, 1.8, b.color, 0.4);
  }

  var KIND = {
    sun: drawSun, desk: drawDesk, park: drawPark, table: drawTable,
    coffee: drawCoffee, lamp2: drawLamp2, phone: drawPhone, bed: drawBed,
    wash: drawWash, archive: drawArchive, studio: drawStudio,
    archPost: drawArchPost, archBeam: drawArchBeam
  };

  /* --------------------------------------------- the yard piles at Deep Sleep */

  function drawFiledBox(i) {
    var p = World.archivePos(i);
    Iso.box(ctx, { x: p.x - 0.28, y: p.y - 0.28, z: 0, w: 0.56, d: 0.56, h: 0.5, color: i % 2 ? '#c2913c' : '#cc9c46' });
  }

  function drawDrainBarrel(i) {
    var p = World.drainPos(i);
    Iso.cylinder(ctx, { x: p.x, y: p.y, z: 0, r: 0.28, h: 0.55, color: i % 2 ? '#5b7a86' : '#6a8b97', ring: 0.4 });
  }

  /* -------------------------------------------------------- small props  */

  function drawLamp(p) {
    Iso.cylinder(ctx, { x: p.x, y: p.y, z: 0, r: 0.12, h: 2.6, color: '#948e82' });
    Iso.box(ctx, { x: p.x - 0.26, y: p.y - 0.2, z: 2.6, w: 0.52, d: 0.4, h: 0.16, color: p.night ? Iso.rgba('#ffe6a8', 0.9) : '#c6c0b0' });
    if (p.night) {
      var q = P(p.x, p.y, 2.6);
      ctx.fillStyle = Iso.rgba('#ffe6a8', 0.5);
      ctx.beginPath(); ctx.arc(q.x, q.y, 5, 0, 6.2832); ctx.fill();
    }
  }

  function drawTree(p) {
    var n = Iso.hash2(p.x, p.y, p.seed || 1);
    Iso.cylinder(ctx, { x: p.x, y: p.y, z: 0, r: 0.17, h: 0.9 + n * 0.4, color: '#8a7358' });
    var r = 0.8 + n * 0.5;
    ctx.fillStyle = p.night ? (n < 0.5 ? '#4b6154' : '#516a5b') : (n < 0.5 ? '#5f8a52' : '#6d9068');
    Iso.disc(ctx, p.x, p.y, 1.4 + n * 0.8, r);
    ctx.fillStyle = Iso.rgba('#ffffff', 0.14);
    Iso.disc(ctx, p.x - r * 0.25, p.y - r * 0.25, 1.5 + n * 0.8, r * 0.6);
  }

  /* --------------------------------------------------------------- the truck
     The truck IS the brain's condition. Its flank gauge is sleep pressure S;
     the barrels in its bed are the metabolic waste W; the boxes stacked on top
     are the unfiled memory debt M. All three are read straight from the model,
     so the truck empties as the night does its work. */

  function drawTruck(v) {
    var s = Sim.state;
    var hx = v.dx, hy = v.dy;
    var z = v.z || 0;
    var px = -hy, py = hx;
    var side = (px + py) > 0 ? 1 : -1;

    ctx.fillStyle = 'rgba(60,58,56,0.24)';
    Iso.disc(ctx, v.x, v.y, z + 0.01, 1.15);

    /* chassis, cab, flatbed */
    Iso.orientedBox(ctx, { x: v.x, y: v.y, z: z + 0.16, hx: hx, hy: hy, len: 2.8, wid: 1.35, h: 0.34, color: '#54606a' });
    Iso.orientedBox(ctx, { x: v.x + hx * 0.95, y: v.y + hy * 0.95, z: z + 0.5, hx: hx, hy: hy, len: 0.95, wid: 1.2, h: 0.8, color: '#e6e2d6' });

    /* sleep-pressure gauge on the flank: fills with S, greens low, reds high */
    var Sv = Math.max(0, Math.min(1, s.gS));
    var gx = v.x - hx * 0.4 + px * side * 0.7;
    var gy = v.y - hy * 0.4 + py * side * 0.7;
    var GLEN = 1.8;
    Iso.orientedBox(ctx, { x: gx, y: gy, z: z + 0.66, hx: hx, hy: hy, len: GLEN, wid: 0.03, h: 0.46, color: '#6d675c', edge: false });
    Iso.orientedBox(ctx, {
      x: gx - hx * (GLEN * (1 - Sv) / 2), y: gy - hy * (GLEN * (1 - Sv) / 2),
      z: z + 0.68, hx: hx, hy: hy, len: Math.max(0.06, GLEN * Sv - 0.05), wid: 0.05, h: 0.36,
      color: Sv > 0.6 ? '#e4643f' : Sv > 0.35 ? '#e8b34a' : '#7fc06a', edge: false
    });

    /* waste barrels in the bed: one per tenth of W */
    var barrels = Rest.barrelsFor(s.gW);
    for (var i = 0; i < barrels; i++) {
      var row = i % 2, col = (i / 2) | 0;
      Iso.cylinder(ctx, {
        x: v.x - hx * (1.0 - col * 0.44) + px * (row ? 0.34 : -0.34),
        y: v.y - hy * (1.0 - col * 0.44) + py * (row ? 0.34 : -0.34),
        z: z + 0.5, r: 0.19, h: 0.5, color: i % 2 ? '#5b7a86' : '#6a8b97', ring: 0.45
      });
    }

    /* memory boxes stacked at the cab end: one per eighth of M */
    var boxes = Rest.boxesFor(s.gM);
    for (var j = 0; j < boxes; j++) {
      var br = j % 2, bc = (j / 2) | 0;
      Iso.orientedBox(ctx, {
        x: v.x + hx * (0.5 - bc * 0.4) + px * (br ? 0.3 : -0.3),
        y: v.y + hy * (0.5 - bc * 0.4) + py * (br ? 0.3 : -0.3),
        z: z + 0.5, hx: hx, hy: hy, len: 0.36, wid: 0.36, h: 0.34,
        color: j % 2 ? '#c2913c' : '#cc9c46'
      });
    }

    /* wheels */
    ctx.fillStyle = '#3a352e';
    [[0.9, 0.55], [0.9, -0.55], [-0.9, 0.55], [-0.9, -0.55]].forEach(function (o) {
      Iso.disc(ctx, v.x + hx * o[0] + px * o[1], v.y + hy * o[0] + py * o[1], z + 0.14, 0.24);
    });
  }

  /* -------------------------------------------------------------- labels  */

  function drawLabels() {
    ctx.setTransform(cam.dpr, 0, 0, cam.dpr, 0, 0);
    ctx.textBaseline = 'middle';
    labels.sort(function (a, b) { return (b.pri || 0) - (a.pri || 0); });

    var placed = [];
    var i;
    for (i = 0; i < labels.length; i++) {
      var L = labels[i];
      var p = P(L.x, L.y, L.z);
      L.ax = p.x * cam.scale + cam.ox;
      L.ay = p.y * cam.scale + cam.oy;
      L.px = (L.size || 12) * Math.min(1.15, Math.max(0.92, cam.scale));
      ctx.font = (L.bold ? '600 ' : '') + L.px + 'px ' + fontOf(L);
      var wpx = ctx.measureText(L.text).width;
      var subw = L.sub ? ctx.measureText(L.sub).width * 0.85 : 0;
      L.boxW = Math.max(wpx, subw) + 16;
      L.boxH = L.sub ? L.px * 2.4 : L.px * 1.75;
      L.sy = L.lift ? L.ay - L.lift - L.boxH / 2 : L.ay;
      for (var tries = 0; tries < 10 && overlaps(L, placed); tries++) L.sy -= L.boxH * 0.92;
      placed.push(L);
    }
    for (i = 0; i < labels.length; i++) drawPlate(labels[i]);
  }

  function fontOf(L) {
    return L.mono
      ? 'ui-monospace, Menlo, Consolas, monospace'
      : '"Iowan Old Style", Palatino, "Palatino Linotype", Georgia, serif';
  }

  function overlaps(L, placed) {
    for (var i = 0; i < placed.length; i++) {
      var o = placed[i];
      if (Math.abs(L.ax - o.ax) < (L.boxW + o.boxW) / 2 + 2 &&
          Math.abs(L.sy - o.sy) < (L.boxH + o.boxH) / 2 + 2) return true;
    }
    return false;
  }

  function drawPlate(L) {
    var ax = L.ax, ay = L.ay, sy = L.sy, size = L.px;
    var boxW = L.boxW, boxH = L.boxH;
    ctx.textAlign = 'center';
    ctx.font = (L.bold ? '600 ' : '') + size + 'px ' + fontOf(L);

    if (L.lift) {
      ctx.strokeStyle = Iso.rgba(L.tint || '#6e6250', 0.6);
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(ax, sy + boxH / 2); ctx.lineTo(ax, ay); ctx.stroke();
      ctx.fillStyle = Iso.rgba(L.tint || '#6e6250', 0.85);
      ctx.beginPath(); ctx.arc(ax, ay, 2.4, 0, 6.2832); ctx.fill();
    }

    ctx.fillStyle = 'rgba(70,66,60,0.26)';
    roundRect(ax - boxW / 2 + 1, sy - boxH / 2 + 2.5, boxW, boxH, 5); ctx.fill();
    ctx.fillStyle = L.tint ? Iso.mix('#fffdf7', L.tint, 0.14) : '#fffdf7';
    roundRect(ax - boxW / 2, sy - boxH / 2, boxW, boxH, 5); ctx.fill();
    ctx.strokeStyle = Iso.rgba(L.tint || '#6e6250', 0.85);
    ctx.lineWidth = L.bold ? 1.7 : 1.2;
    roundRect(ax - boxW / 2, sy - boxH / 2, boxW, boxH, 5); ctx.stroke();

    ctx.fillStyle = L.color || '#3a352e';
    ctx.fillText(L.text, ax, sy + (L.sub ? -size * 0.42 : 0));
    if (L.sub) {
      ctx.font = (size * 0.85) + 'px ui-monospace, Menlo, Consolas, monospace';
      ctx.fillStyle = 'rgba(80,74,64,0.8)';
      ctx.fillText(L.sub, ax, sy + size * 0.62);
    }
  }

  function roundRect(x, y, w, h, r) { roundRectPath(x, y, w, h, r); }
  function roundRectPath(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /* ---------------------------------------------------------------- draw  */

  function key(o) { return o.x + o.y + ((o.w || 0) + (o.d || 0)) * 0.5; }

  /* the sub-line under a fired district's plate: what it did to the load */
  function chargeSub(id) {
    var c = Sim.state.charged && Sim.state.charged[id];
    if (!c) return null;
    var isNight = id === 'sws' || id === 'dream' || id === 'onset' || id === 'dawn';
    if (isNight) {
      var boxes = Math.round(-c.dM * 8);
      var barr = Math.round(-c.dW * 10);
      if (id === 'sws') return '−' + Math.max(0, barr) + ' barrels · −' + Math.max(0, boxes) + ' boxes';
      if (id === 'dream') return '−' + Math.max(0, boxes) + ' boxes';
      return barr > 0 ? '−' + barr + ' barrels' : 'cleaning';
    }
    var db = Math.round(c.dW * 10);
    var dbx = Math.round(c.dM * 8);
    if (dbx > 0) return '+' + dbx + ' boxes';
    if (db > 0) return '+' + db + ' barrels';
    if (db < 0) return '−' + (-db) + ' barrels';
    return null;
  }

  function draw(canvas, camera, time, activeDistrict, hoverDistrict) {
    ctx = canvas.getContext('2d');
    cam = camera;
    t = time;
    labels.length = 0;

    var w = canvas.width / cam.dpr, h = canvas.height / cam.dpr;
    ctx.setTransform(cam.dpr, 0, 0, cam.dpr, 0, 0);
    drawSky(w, h);

    ctx.setTransform(cam.scale * cam.dpr, 0, 0, cam.scale * cam.dpr,
                     cam.ox * cam.dpr, cam.oy * cam.dpr);

    drawGround();
    drawZones(activeDistrict);
    drawRoads();

    /* ---- one sorted pass over everything with a footprint ---- */
    var items = [];
    var i, s = Sim.state;

    for (i = 0; i < World.buildings.length; i++) {
      var b = World.buildings[i];
      if (b.kind && KIND[b.kind]) items.push({ k: b.x + b.y, f: KIND[b.kind], a: b });
      else items.push({ k: key(b), f: null, a: b });
    }
    for (i = 0; i < World.props.length; i++) {
      var pr = World.props[i];
      items.push({ k: pr.x + pr.y, f: pr.kind === 'tree' ? drawTree : drawLamp, a: pr });
    }
    for (i = 0; i < s.filed; i++) {
      var ap = World.archivePos(i);
      items.push({ k: ap.x + ap.y, f: drawFiledBox, a: i });
    }
    for (i = 0; i < s.drained; i++) {
      var dp = World.drainPos(i);
      items.push({ k: dp.x + dp.y, f: drawDrainBarrel, a: i });
    }
    var v = Sim.truckPosition();
    items.push({ k: v.x + v.y + 0.2, f: drawTruck, a: v });

    items.sort(function (p, q) { return p.k - q.k; });
    for (i = 0; i < items.length; i++) {
      if (items[i].f) { items[i].f(items[i].a); continue; }
      var o = items[i].a;
      Iso.box(ctx, o);
      if (o.roof) {
        Iso.gableRoof(ctx, { x: o.x - 0.08, y: o.y - 0.08, z: o.z + o.h, w: o.w + 0.16, d: o.d + 0.16, h: o.roofH || 0.45, color: o.roof });
      }
    }

    /* ---- district plates ---- */
    if (showLabels) {
      var declutter = cam.scale < 0.34;
      for (i = 0; i < World.districts.length; i++) {
        var d = World.districts[i];
        var isActive = d.id === activeDistrict || d.id === hoverDistrict;
        if (declutter && !isActive) continue;
        var sub = isActive ? d.tag : null;
        var cs = chargeSub(d.id);
        if (cs) sub = cs;
        labels.push({
          x: d.x, y: d.y, z: 0, lift: isActive ? 34 : 26,
          text: d.name, sub: sub,
          color: isActive ? d.color : '#3d3831',
          tint: d.color, size: isActive ? 16.5 : 14, bold: isActive,
          pri: isActive ? 2 : 1
        });
      }
    }

    /* the running readout above the truck: the three carried gauges */
    if (s.running) {
      var deficit = s.gW > 0.35 || s.gM > 0.22;
      labels.push({
        x: v.x, y: v.y, z: (v.z || 0) + 2.4, lift: 8,
        text: 'waste ' + Rest.fmtPct(s.gW),
        sub: 'debt ' + Rest.fmtPct(s.gM) + ' · press ' + Rest.fmtPct(s.gS),
        color: deficit ? '#a23b3b' : '#3d6b45', tint: '#8a8272',
        size: 13.5, bold: true, mono: true, pri: 3
      });
    }

    drawLabels();
  }

  global.Renderer = {
    draw: draw,
    setLabels: function (v) { showLabels = v; }
  };
})(window);
