# TODO

## Radio: a whole world of hams

One fixed population, about 3 million ops worldwide, each with their own behaviour. Callsigns are random and will match real people by chance, which is fine; never model a specific real op (no real call paired with their real name, QTH or habits). Op number `i` is a pure function of `(seed, i)`, so the world is the same every time. Only what you change is saved.

- [ ] Population: real per-country licence counts, each op assigned to a real city weighted by population, with a call area that fits the city and a name that fits the country.
- [ ] Licence class per country, with its band and power limits (VK Foundation 10 W on a few bands, US Technician CW-only on 80/40/15, …). An op is never heard outside their privileges.
- [ ] Station: power, antenna, rig, and which bands the antenna actually works on.
- [ ] Habits: a weekly schedule in local time ("Saturday mornings", "most nights 19–22"), favourite bands ("always on 80m, sometimes tries 12m"), favourite spot on the band, speed, fist, QSO style, chance of activating a park, contester or not.
- [ ] Decided per op, never sampled: a regular is on every time their schedule says so (a skipped day is their own seeded choice, stable across reloads).
- [ ] Generate the CW-active ops once in a worker, cache in IndexedDB, index by hour of the week (168 slots). "Who's on now" = this slot's list, filtered by band, licence and whether you can hear them. Replaces `randomOp`.
- [ ] Nets: scheduled events (day, local time, frequency, net control, members) that members' schedules point to, so the same people check in every week.
- [ ] Not everyone is regular. Archetypes on top of the schedule: the rover on a road trip activating every park along a route (moving a little each day, several parks a day), the home-park regular who activates the same park most weekends, the occasional op who turns up at random, the contester who only appears for contests.
- [ ] Real parks: use the public POTA park list (reference, name, location, about 80k parks; check its terms of use first). Activators pick parks near home, or along their route; parks on a boundary make 2-fers (`US-1234 US-5678`). Spots show the real park name.
- [ ] Hunting with real parks: new-park and park-count awards for hunter and activator, and hunters chase parks they still need, which makes rare parks pile up harder.
- [ ] Dupes become real. (Ops who logged you already remember you and turn up again: `src/friends.ts`.)
- [ ] Awards and scores, counted from the log you fill in yourself, with only valid QSOs counting: DXCC, WAS, WAC, all VK call areas, band-slots (the same op or country on every band), POTA hunter/activator totals, best DX per band, scoreboards.

## Radio: POTA, next

- [ ] Park-to-park: hunters who are activating too send their park (`P2P US-1234`).
- [ ] Hunters send their state/region with the report (`5NN QLD`), activators ask for it.
- [ ] Pile-up size follows time of day (POTA rush hours), not just how well they hear you.

## Radio: step 5, contests

- [ ] Contest weekend mode: crowded bands, fast running stations, `TEST` CQs.
- [ ] CWT: score (QSOs × different calls) and dupes, and non-members who send their state or prefix instead of a number.
- [ ] Exchanges per contest type (e.g. serial numbers, zones, state/section).
- [ ] Run (CQ) and search-and-pounce, dupes, score/multipliers.
- [ ] Contest-speed stations (28–35 WPM), cut numbers (`5NN`, `T` for 0).

## Radio: smaller items

- [ ] More rig styles: KX3, G90, TS-590, another Yaesu (`RIGS` in `src/Radio.tsx`, looks in `src/index.css`).
- [ ] Stations drifting or QSYing mid-session.
- [ ] Export the QSO log as ADIF.
- [ ] Optional: stations grumble `PSE SPACING` when they had to piece your over together.
- [ ] Paddle debounce in the Pico firmware (the old paddle bounced; the magnetic key doesn't).
- [ ] Optional: longer ragchews written by Claude.

## Drills

- [ ] Custom drill text (paste your own, or CW Academy word lists) — `src/morse.ts:50`.
- [ ] Copy by ear: endless mode with live stats, like Read & type.
- [ ] Read & type, Copy by ear: track progress over sessions, like Scales (accuracy, WPM, trouble letters over time).

## Known limits

- `src/ReadDrill.tsx:45`: rescores the whole session on every keystroke. Fine for ~20 min; window it if sessions get longer.
- Read & type: right after a short skip, letters can count as wrong instead of missed until you type past it.
- Read & type: changing WPM mid-session restarts the scroll.
- `src/propagation.ts:3`: toy ionosphere, not VOACAP. Swap in a real model if it ever feels wrong.

## Nice to have

- [ ] Power and solar changes take up to 60 s to reach stations already on the band. Expose the once-a-minute update as `refresh()` and call it when either changes. `src/band.ts:830`
- [ ] `width` and `step` live in both `cfg` and their own state: keep them only in `cfg`. `src/Radio.tsx:114`
