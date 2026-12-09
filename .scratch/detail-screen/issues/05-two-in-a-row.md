# 05: Add weight only after topping out twice in a row

**What to build:** Weight goes up only after topping out (every working set at the top of the rep range) in the exercise's last two workouts at the same weight. After topping out once, the suggestion repeats the weight at the top of the range with the reason "Hit 12 on every set once: repeat to go up"; twice gives "Hit 12 on every set twice → +5 lb". A workout at a different weight doesn't count toward the pair. Stepping down, free bodyweight and timed holds are unchanged; assisted follows the same rule with "up" meaning less assistance. Home rows' "Next" follows the new rule. See ADR 0001.

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] The four scenarios from the design (twice → up; once → repeat; different weight before → repeat; topped then fell short → unchanged) pass as tests
- [ ] Reason lines for once / twice
