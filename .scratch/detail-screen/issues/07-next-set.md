# 07: Suggest the next set after every logged set

**What to build:** After each logged set, the app works out the Next set and the steppers jump to it, so the Log button names it. Rules (straight sets, ADR 0001): after a warm-up (lighter than the planned weight) → the working weight; a set in the range → match it; a set under the bottom of the range → one step lighter for the rest; a working set 2+ reps past the top (the extended top on light weights) → one step heavier. Assisted moves assistance the opposite way; timed matches the last hold; free bodyweight matches the last reps. The glance card's right cell becomes "Next set" with its reason once a set is logged this workout, and Home rows' "Next" shows the same value.

**Blocked by:** 06

**Status:** ready-for-agent

- [ ] Each rule from the design table is a test, per kind
- [ ] Steppers and the Log button show the next set after logging
- [ ] Glance card shows Next set + reason mid-workout; Home's "Next" matches it
