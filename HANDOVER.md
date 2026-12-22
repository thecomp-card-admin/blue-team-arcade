# HANDOVER: Blue Team Arcade v0.6 (2026-12-21)

Unofficial SY0-801 study games. Built from Comp Kit (static, offline PWA, no trackers, no external calls).

## Built
- Engine (`app/engine.js`): JSON packs, Leitner boxes 1-5 (due after a correct answer: same day, 1, 3, 7, 14 days; wrong = box 1, due today; first-time correct starts in box 2), Due today queue, per-objective mastery heatmap, per-domain readiness weighted by exam share, run history, item flags.
- Game 1, Acronym Avalanche (`app/avalanche.js`): one acronym falls, 4 tiles (right expansion + 3 real expansions of other acronyms, biased to the same objective/domain/first letter). Fall time 10 s at level 1, -0.9 s per level, floor 3.5 s; level up every 6 right. Wrong tap = -1 life; wrong tap or landing = block joins the stack + card to box 1. Game over at 0 of 3 lives or 5 stacked blocks. Keys 1-4 and Space/P work on desktop.
- Review (`app/review.js`): untimed 4-tile review for Due today, Learn 10 new, Drill weakest objective, Drill any heatmap cell, Flagged, and "Review misses" after a run. Wrong items come back once at the end of the session.
- Tabs: Play, Due today, Weak spots (heatmap), Deadlines (exam countdown, readiness per domain, new-per-day pace), Data (set/domain filter, backup export/import/reset, flags, links).
- `/echo/`: home (Play, Review due, best, readiness) + game in landscape with 2x2 big tiles and a quit button.
- Demo data: `?demo=1` (140 cards in mixed boxes, 4 runs). Never touches real progress.
- Port Defense (v0.3, see below).

## Content
- `packs/objectives.json`: 27 SY0-801 objectives (IDs + titles), 5 domains + weights, from CompTIA's SY0-801 exam objectives doc v2.0.
- `packs/acronyms.json`: 214 items.
  - `set: "801"` (106): the full SY0-801 acronym list, expansions as CompTIA publishes them, checked against doc v2.0.
  - `set: "ext"` (108): not on the 801 list; standard expansions of terms used in 801 topics (crypto, protocols, IAM, frameworks). Toggle "801 list only" on the Data tab.
  - `map: "pdf"`: objective tag = objective(s) whose bullets contain the term (lookup against doc v2.0). `map: "claude"`: term is not in any objective's bullets, or is an extended item; tag is a topic mapping. Spot-check these.
  - Wording quirks kept from the official list: "Security Assertions Markup Language" (standard name: Security Assertion Markup Language), "Portable Document Formats".
  - No items yet for 2.2 (threat actors) or 4.2 (asset management): acronyms don't cover them.
- All text is original. No brain dumps, no third-party prep material.

## Port Defense (v0.3, 2026-12-18)
- `app/portdefense.js`, tab "Port Defense", `#/port-defense`, and a big button on `/echo/`.
- 10 waves in `packs/ports.json` (31 services). Each wave: an original brief that names services, never port numbers; you pick port numbers, transport (TCP/UDP/any) and source (Internet/LAN/any) for up to 8 ordered allow/deny rules. Implicit deny is always last.
- Packets march at the firewall; the matching rule lights up. Allowed bad = breach, blocked good = outage. Stars: 0 misses = 3, 1 = 2, 2 = 1. Points: 100 per right call + 100 per star - 10 per rule.
- Wave 8 is the rule-order wave (a broad LAN allow above the Telnet/TFTP denies breaches twice).
- Saved in `pd` (new top-level key with a default; schema stays 1, so older saves load unchanged): best/stars/tries per wave, right/wrong per port, rule drafts per wave.
- Ports: IANA assignments, spot-checked on the IANA registry 2026-12-18 (465 submissions, 993 imaps, 1812/1813 radius, 3389 ms-wbt-server). 514/udp = syslog (514/tcp is a different service).

## v0.4 (2026-12-18, VP feedback)
- Identity "Neon Cabinet" (VP picked B): 1987 arcade, magenta/cyan/yellow on deep purple, Arial Black headings, hi-score voice ("Press start", "Game over · Insert coin"). All in `theme.css`; new icons + manifest colors.
- Harder Avalanche: wrong tiles now come from the pack plus `packs/decoys.json` (242 real IT/security terms never asked; no acronym or expansion shared with the pack, checked by the test). Picked for look-alike acronyms (anagram, 1-2 letters off, same opening) and shared expansion words, e.g. CSRF vs CSR / SSRF / CSF, TOTP vs HOTP / OTP / TOCTOU. Faster ramp: 8 s at level 1, -0.8 s/level, floor 3 s, level up every 5.
- Lean-back recall (`app/recall.js`): first button on `/echo/` and on Due today. Acronym shows (and is read aloud, spelled, if the browser has a voice); say it, it reveals; tap anywhere on the left half = missed, right half = got it; no tap = no grade. Radio mode: no taps at all, just cycles and reads. Grades into the same Leitner boxes.
- Voice answers (speech recognition) not built: Silk support is unknown and the Echo's mics belong to Alexa. Speech output is feature-detected; untested on Silk.

## Next
- Freeze until the exam (VP 2026-12-18). Only fixes and the identity pass (theme.css).
- After the exam, if kept: Controls Deck (control category x type matching; would cover 1.1, 2.2 and 4.2).

## Known gaps
- Not yet tested on a real phone install, iOS Safari, or the Echo Show's Silk browser (tested in headless Chrome at 390x844 and 1280x800, plus offline reload).
- Readiness = acronym recall only; it is not a pass predictor.
- Leitner days are calendar days on the device clock.
- No sound.

## Update the pack
1. Edit the lists in `tools/build_pack.py` (OFF / EXT) and run `python tools/build_pack.py packs`, or edit `packs/acronyms.json` directly. Each item: `{ "id", "a", "x", "obj": ["4.1"], "set": "801"|"ext", "map": "pdf"|"claude", "alt"? }`. `id` must stay stable (progress is keyed by it). `a` and `x` must be unique.
2. Bump `version` and `counts` in the pack, and bump `VERSION` in `sw.js`.
3. Commit + push. Pages redeploys in about a minute; the phone picks it up on the next online open.
4. Items flagged in-app are listed under `flags` in the backup file: export, then fix those ids in the pack.

## Tests
`npm test` (tests/offline.js, Playwright): precache count = ASSETS, offline `/` and `/echo/`, demo isolation, saved progress from v0.1 survives, Avalanche deals tiles, heatmap, unofficial footer, no CompTIA logo, Port Defense logic (all 10 waves solvable, rule order matters), wave 1 clear saves without touching old progress, Echo fit, no console errors.

## v0.5 (2026-12-18, VP-requested during the freeze)
- Lean-back recall: every reveal adds a one-line "what it is + why it matters for Security+" (`packs/why.json`: 214 acronyms + 31 ports, original text, test-checked for coverage, length and no third-party prep names). Read aloud after the expansion with voice on; reveal time +6 s when a line is shown.
- Port cards in recall: "Port 3389" -> service + transport + why. Ids `port:<id>` so they never clash with acronym ids (both packs have e.g. `ssh`). Up to 8 new port cards spread through each deck; due ones first. Acronym ids unchanged; saved progress survives (tested).
- Swipe (Comp Kit `kit/swipe.js`): left/right between tabs; ignored inside the Avalanche field, Recall stage, Port Defense run/lane and reviews.
- Accounts + sync (Comp Kit v0.4): "Player profile" card on Data; header chip; Echo home chip + refresh after a pull. Records: `card/<id>` (u = last review: newest review wins), `stat/best` (u = score: higher wins), `set/main`, `flag`, `run/<at>`, `day`, `pdw` (u = last play), `pdp`, `pdd`. Known limit: two devices grading on the same day keep the newer day count (`day/<date>`), not the sum.
- Tests: `npm test` 37 + `npm run test:sync` 13 (incl. one sign-in shared with Tax Office on the same origin).

## v0.6 (2026-12-21; VP lifted the freeze for these two items)
- Question mode (`app/quiz.js`, tab "Questions", button on `/echo/`): 104 original SY0-801 multiple choice (101 scenarios) in `packs/mcq.json`, all 27 objectives, 16/25/20/29/14 per domain (exam weights 16/24/19/27/14). Each has why the answer is right, why each other option is wrong, objective id and a public source link. `E.mcqDraw(n)` draws by exam weight: due first, then unseen, then low boxes.
- Verification: every cited page was opened on 2026-12-21 and the item written from it. A separate agent answered 112 drafts with no key: 112/112 matched. It raised 6 wording flags: 1 of those items was cut, 5 were reworded and answered blind again (5/5). 8 drafts in total were cut to hold the domain weights.
- Source of truth is `tools/build_mcq.py`; run `python3 tools/build_mcq.py packs`. Keep ids stable (progress is keyed `mcq:<id>`).
- Misses feed the same Leitner boxes and heatmap (`objectiveStats` now counts acronyms + questions). Tapping a cell drills both. 2.2 and 4.2 are no longer empty. Records sync as `card/mcq:<id>`; no schema change.
- Explain card (`app/explain.js`): after a correct Avalanche match the game stops on full term / what it is / why it matters / domain until a tap (Enter or Space on desktop). Review shows the same card for right and wrong answers.
- Port matching: new "Match 10 ports" in Due today (4 services, nearest port numbers as wrong tiles). Due ports now appear in the due pile.
- `packs/why.json` v0.2: 112 lines rewritten so each reads "What it is. Why it matters." (first sentence = what). Keep that shape and 30-160 characters.
- Tests: `npm test` + `npm run test:sync` pass. All 245 explain cards fit 390x844, 375x667 and 1280x800; all 104 answered questions fit 1280x800. On a phone an answered question can scroll. Not checked on a real iPhone or the Echo.
