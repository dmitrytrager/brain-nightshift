# Nightshift — task breakdown

The seven phases from the `isometric-explainer` build order, as they were carried
out for this project. Status reflects the initial build.

## Phase 1 — Metaphor · ✅ done
- Chose the **24-hour ring**: one lap = one day, laps = successive days.
- Confirmed the three tests: repetition lives in the loop; branching lives in the
  evening (wind-down vs late screens); the travelling state is the brain's
  condition (sleep pressure, waste, memory debt).

## Phase 2 — `model.js` (the lesson) · ✅ done
- Two-process sleep-pressure model with the real τ = 18.2 h / 4.2 h constants.
- Waste accumulate/clear ODE with the ~2× glymphatic sleep boost; closed-form
  per segment.
- Memory acquisition vs waking/SWS/REM consolidation; REM lost first on a short
  night.
- Caffeine as receptor blockade (masks S, doesn't lower it); sleep architecture
  (onset latency, deep/REM fractions); multi-day carryover.
- Verified headless in `node`: a good regime reaches steady state; a bad one
  compounds (W stuck high, M climbing). Summary metrics (`wasteCleared`,
  `memoriesFiled`) made absolute so chronic deficit reads honestly.

## Phase 3 — Stations onto the model · ✅ done
- Three routes: `day`, `night` (calm), `screens` (short). Stations anchored to
  waypoint indices, one model step each.
- Fork in `Sim.advanceRoute()`: the evening picks the night route from the
  Late-screens toggle; the screens route skips the REM station.
- Carryover wired: the `dawn` op tallies the day and seeds `state.carry`.

## Phase 4 — Lay out the world · ✅ done
- Rounded-rectangle ring, day on the warm top, night on the cool bottom.
- Landmarks that mean something: sun (waking), work tower with a lit monitor,
  a green (trees), a table, an oversized coffee cup (steam thickens with
  caffeine), a warm lamp vs a cold phone at the fork, a bed under a crescent moon,
  the **wash basin + archive** (the hero depot), a dream projector, a dawn arch.
- Yard piles at Deep Sleep: emptied barrels at the outfall, filed boxes on the
  archive floor.
- Big landmarks set back from the road per the occlusion rule.

## Phase 5 — Narration · ✅ done
- `tag` / `short` / `body` for all eleven hours, each tied to what is visible and
  to a specific practice from the book. Read the shorts in order and you have the
  whole day.

## Phase 6 — Wire the panel · ✅ done
- HUD: hour, day, waste, verdict, live note.
- Waterfall "Where the load goes": each hour's net effect on the truck, red for
  load (wst/mem), green for clear; the lost REM greyed out on the screens fork.
- "This night" stats: morning alertness, waste cleared, memories filed, deep
  sleep (+ REM). Live verdict names whether the regime is sustainable,
  waste-bound, memory-bound or strained.
- Every widget reads `Sim.state` or calls `Rest` directly — nothing stored twice.

## Phase 7 — Polish and verify · ✅ done
- About modal with the full fidelity ledger; README with the same ledger, the
  hour table and the file map; DEPLOY.md.
- Mobile: bottom-sheet panel, gear-hidden sliders, landscape checked.
- `node --check` on all JS; two-branch smoke test green (11/11 stations, zero
  console/page errors) at dpr 1 and 2; screenshots inspected for occlusion and
  label collisions.

## Possible follow-ups (not built)
- A **nap** as a small optional detour loop off the Afternoon Dip, rather than
  only a modelled effect.
- A running multi-day chart of the three gauges, to make the compounding legible
  without watching all four laps.
- A "chronic vs acute" toggle that starts the truck already in deficit.
