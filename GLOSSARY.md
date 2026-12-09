# Rep Tracker

A personal log of the sets you do on each exercise, used to show progress, personal records, and what to lift next.

## Exercises and sets

**Exercise kind**:
How an exercise's sets are measured: Weighted, Bodyweight, Assisted, or Timed. It decides what a set's numbers mean and which way counts as better.
_Avoid_: type, tracking mode, measure

**Weighted**:
An exercise kind where a set is a load × reps; heavier is better.
_Avoid_: weight (as a kind name)

**Bodyweight**:
An exercise kind where a set is reps of your own bodyweight, optionally with added weight; more added is better.

**Assisted**:
An exercise kind where a set is reps with assistance subtracted from your bodyweight; less assistance is better.

**Timed**:
An exercise kind where a set is a hold measured in seconds, with no weight; longer is better.
_Avoid_: time (as a kind name)

**Hold**:
A single set of a Timed exercise.

**Merge**:
Folding an exercise you added into its library equivalent: its sets move over and it's removed.
_Avoid_: merge (for syncing or importing records; say pull)

**Load**:
How much a set's weight counts toward "better" for its exercise kind: the weight itself for Weighted and Bodyweight, its inverse for Assisted, and nothing for Timed.

## Workouts

**Workout**:
The sets you did, across any exercises, with less than an hour between one set and the next. Worked out from the sets, never stored; one that runs past midnight is still one workout.
_Avoid_: session, day

**Current workout**:
The workout whose last set was under an hour ago, so it may still continue.
_Avoid_: today

**Last workout**:
For an exercise, the most recent workout before the current one that included it.

**Suggestion**:
The "Start with" target for an exercise's first set in a workout, worked out from its last workout.
_Avoid_: recommendation

## Records

**Best**:
An exercise's single top set: the hardest load, with more reps breaking ties.
_Avoid_: top set, max

**Personal record**:
Your best on one measure of an exercise: the heaviest load (least assistance for Assisted), or the most reps (longest hold for Timed).

**PR**:
A newly logged set that beats a personal record, or does more reps than ever at its load or a harder one. A set logged for an earlier day is never a PR.
_Avoid_: record (on its own)

## Backup and sync

**Pull**:
Taking records in from your data repo or a backup file; the newer copy of each record wins.
_Avoid_: merge, import (on its own)
