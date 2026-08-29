# ADR-001 — Nightshift: an isometric explainer of how the brain rests

Status: accepted · 2026-08-29

## Context

Goal: teach, visually, the **best practices the author proposes for letting the
brain rest well** — inspired by Joseph Jebelli's *The Brain at Rest*, whose
argument is that the resting brain is not idle: rest is when it does its
essential maintenance (glymphatic clearance of waste, memory consolidation,
emotional processing), and modern life keeps interrupting it.

This is a companion to the earlier `brain-explainer` (Mindways), which ran one
nerve signal through the brain's regions. That project answered "how do the parts
cooperate?"; this one answers "what should you *do* so the whole thing keeps
working?" — the practical, prescriptive half of the book.

Built on the `isometric-explainer` skill, which demands a *place that runs a
mechanism*: a vehicle carrying real, computed state along roads, one station per
step of a real process, paced for reading.

## Decision

**Metaphor.** A day is a **ring road**, because the thing being taught is a
*cycle*: one lap is one day-and-night, and running several laps is running
several days. The truck is the **state of the brain**; the hours of the day are
stations around the ring. The top of the ring is daylight (warm ground); the
bottom is the night (cool ground).

The vehicle carries state, not cargo — three real homeostatic variables:

| On the truck | Variable | Meaning |
|---|---|---|
| flank gauge | **S** sleep pressure | Process S of the two-process model (~adenosine) |
| barrels in the bed | **W** metabolic waste | adenosine/amyloid-type byproducts the glymphatic system clears |
| boxes at the cab | **M** consolidation debt | labile memories acquired today, not yet filed |

**The three structural requirements of the form map to the real science:**

| Skill requires | Rest mechanism |
|---|---|
| a repeated block (a loop) | the 24-hour cycle: load through the day, clear at night, repeat |
| a branch (a cost made visible) | the evening choice: a calm night vs a screens-shortened night that skips REM |
| a warm / carried state | the brain's condition at dawn carries into the next lap, so deficits compound |

**The model (`js/model.js`) is a real, reduced simulation**, not a lookup table:

- **Sleep pressure S** follows the **two-process model** (Borbély 1982): rise
  toward 1 while awake with τ = 18.2 h, fall toward 0 while asleep with τ = 4.2 h.
  These constants are the real published ones.
- **Metabolic waste W** follows `dW/dt = prod·load − clear·W`, solved in closed
  form per segment. Clearance is ~2× faster in sleep, fastest in slow-wave sleep
  (Xie et al. 2013), and deepened by exercise. Load is highest during focused work.
- **Consolidation debt M** is acquired by work and paid down a little by waking
  rest (the DMN — Tambini et al.) and a lot by slow-wave and REM sleep. REM is
  concentrated late in the night, so a short night loses it first.
- **Caffeine** blocks the receptor that reads S: it lifts *displayed* daytime
  alertness without lowering S or W, and taken late it lengthens onset and thins
  deep sleep. The teaching point — the debt is hidden, not paid — falls straight
  out of this.
- **Carryover**: end-of-day {S, W, M} seed the next lap, so a sustainable regime
  reaches a steady state and a bad one climbs.

**Every slider is a practice from the book:** Sleep (protect the night), Downtime
(take real breaks; get outside; don't multitask), Caffeine (the tempting
shortcut), Exercise (deepens clearance), and the Late-screens toggle (the last
hour before bed is the most valuable one).

**Pacing.** First visit to an hour stops for as long as its write-up takes to
read (9–26 s, scaled to length). What the reader has read survives a reset. Four
days run in a row so the compounding is visible.

## Alternatives considered

- **A linear "morning-routine" checklist.** Rejected: it has no loop and no
  carried state, so it could not show the one thing that matters most — that rest
  debt *compounds* across days. The ring is the point.
- **Modelling regions (like Mindways).** Rejected: the lesson here is
  whole-brain homeostasis over a day, not regional cooperation. A lumped model of
  three variables is what the reader can actually watch move.
- **A purely qualitative animation with captions.** Rejected by rule 1 of the
  skill: the numbers must move because a real model moved. The two-process model
  and glymphatic clearance give that for free.

## Consequences

- The honesty boundary is clean and defensible: the two-process time constants
  and the ~2× sleep-clearance ratio are real; the coefficients built on them are
  tuned for legibility and declared as indicative in three places (About modal,
  README, and comments in `model.js`).
- The mutually-exclusive evening fork means no single run visits every station,
  so the smoke test drives **both** forks (see `scripts/smoke.mjs`).
- The model is DOM-free and runs under `node`, so the science can be regression-
  tested without a browser.

See `docs/TASKS.md` for the phase breakdown and `README.md` for the full fidelity
ledger and the hour-by-hour table.
