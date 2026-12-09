# 03: Chart Weighted progress as estimated 1RM

**What to build:** For Weighted exercises the Progress chart becomes one Estimated 1RM line (Epley, from sets of 15 reps or fewer; a single rep counts as its own weight): one point per workout at its best set's estimate, gold dots on new highs, and a tooltip naming the set it came from ("Dec 6 · 140 × 8 → 177"). The Top weight / Reps toggle goes for Weighted. The records card adds Best e1RM next to Heaviest and Most reps. Best and the "New PR" toast are unchanged.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] Weighted chart is a single e1RM line; workouts with no set of 15 reps or fewer get no point
- [ ] Gold dots mark new e1RM highs; the tooltip names the set
- [ ] Records card shows Best e1RM with its set
- [ ] Unit tests for the estimate (including the 15-rep cut-off and units)
