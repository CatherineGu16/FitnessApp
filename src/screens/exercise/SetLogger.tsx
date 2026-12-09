import { useState } from 'react'
import { SetInputs } from '../../components/SetInputs'
import { Segmented } from '../../components/ui'
import { deleteSet, logSet } from '../../db/repo'
import type { Exercise, Settings } from '../../db/types'
import { formatDate, formatSet } from '../../lib/format'
import { kindPolicy } from '../../lib/kind'
import { displaySet, onDay, shiftDay } from '../../lib/stats'
import { newRecords, nextSetAfter, type ExerciseHistory } from '../../lib/workouts'
import { attempt, toast, useUI, type HoldMode } from '../../store/ui'
import { HoldTimer } from './HoldTimer'

/**
 * Steppers prefilled for the next set, with the Log button right under them, naming the set it
 * will log ("Log 135 lb × 8"), so you see what you're logging before you tap. Sets are
 * logged for today; "Log for an earlier day" switches to a clearly marked mode for importing sets
 * recorded elsewhere, until "Back to today" or the panel closes. Every logged set confirms with an
 * Undo; live sets can also announce a PR, imported ones can't. Timed holds are either typed in
 * (min : sec) or timed with Start/Stop; the choice is remembered on this device.
 *
 * The prefill is the initial state (the next set, see ExerciseHistory.next), so it's there on the
 * first render and never overwrites what you type. Render with a `key` of exercise + unit to start
 * fresh for another exercise. After each live set the steppers move to the next set (nextSetAfter),
 * so the Log button already names it; after a set for an earlier day they keep what you logged.
 */
export function SetLogger({ ex, summary, settings, today }: { ex: Exercise; summary: ExerciseHistory; settings: Settings; today: string }) {
  const unit = settings.unit
  const kind = ex.kind
  const policy = kindPolicy(kind)
  const [initial] = useState(summary.next)
  const [weight, setWeight] = useState(initial.weight)
  const [reps, setReps] = useState(initial.reps)
  const [saving, setSaving] = useState(false)
  // Day the next set is logged for ("YYYY-MM-DD"); null = today.
  const [logDay, setLogDay] = useState<string | null>(null)
  const backdating = logDay !== null && logDay !== today
  // Any time of day will do for a label that only shows the date; logging uses the current time.
  const dayLabel = backdating ? formatDate(onDay(logDay, 0)) : ''
  const { holdMode, setHoldMode } = useUI()
  // An earlier day's hold can only be typed in; timing one only makes sense live.
  const timing = policy.entry === 'duration' && holdMode === 'timer' && !backdating
  const [timerRunning, setTimerRunning] = useState(false)

  /** Log the steppers' set, or a hold timed by the timer (`seconds`). */
  const onLog = async (seconds?: number) => {
    setSaving(true)
    const performedAt = backdating ? onDay(logDay, Date.now()) : undefined
    const set = await attempt(() => logSet({ exerciseId: ex.id, reps: seconds ?? reps, weight, unit, performedAt }))
    setSaving(false)
    if (!set) return
    // A set logged for an earlier day isn't part of this workout, so the steppers keep it.
    if (!backdating) {
      const thisWorkout = [...summary.current, displaySet(set, unit)]
      const next = nextSetAfter(thisWorkout, summary.start, { kind, repCeiling: settings.repCeiling, step: settings.weightStep[unit] })
      setWeight(next.weight)
      setReps(next.reps)
    }
    navigator.vibrate?.(25)
    const undo = { label: 'Undo', run: () => void attempt(() => deleteSet(set.id)) }
    // `summary` comes from the render that was tapped, so it's the history from before this set.
    const prs = newRecords(summary, set, { kind, unit, backdated: backdating })
    if (prs.length) {
      navigator.vibrate?.([30, 60, 30])
      toast(`🏆 New PR — ${prs.map((p) => policy.prLabels[p]).join(' · ')}`, 'pr', undo)
    } else {
      toast(`Logged ${formatSet(displaySet(set, unit), unit, kind)}${backdating ? ` for ${dayLabel}` : ''} ✓`, 'info', undo)
    }
  }

  return (
    <section className={`card mb-3 p-3 ${backdating ? 'border-gold/60' : ''}`}>
      {backdating && (
        <div role="note" className="mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-gold/10 p-2 text-sm">
          <label className="flex flex-1 items-center gap-2 font-semibold text-gold">
            Logging for
            <input
              type="date"
              aria-label="Date"
              className="rounded-lg border border-gold/40 bg-surface-2 px-2 py-1 font-normal text-fg"
              value={logDay}
              max={shiftDay(today, -1)}
              onChange={(e) => setLogDay(e.target.value && e.target.value !== today ? e.target.value : null)}
            />
          </label>
          <button className="min-h-11 rounded-lg px-2 font-semibold text-accent hover:underline" onClick={() => setLogDay(null)}>
            Back to today
          </button>
        </div>
      )}
      {policy.entry === 'duration' && !backdating && (
        <div className="mb-3">
          <Segmented<HoldMode>
            label="Log time by"
            value={holdMode}
            onChange={(m) => !timerRunning && setHoldMode(m)}
            options={[
              { value: 'manual', label: 'Enter time' },
              { value: 'timer', label: 'Timer' },
            ]}
          />
        </div>
      )}
      {timing ? (
        <HoldTimer onStop={(sec) => void onLog(sec)} onRunning={setTimerRunning} disabled={saving} />
      ) : (
        <>
          <SetInputs kind={kind} unit={unit} step={settings.weightStep[unit]} weight={weight} reps={reps} onWeight={setWeight} onReps={setReps} />
          <button className="btn-primary mt-3 min-h-14 w-full text-lg tabular-nums" disabled={saving} onClick={() => void onLog()}>
            Log {formatSet({ weight, reps }, unit, kind)}
            {backdating && ` for ${dayLabel}`}
          </button>
        </>
      )}
      {!backdating && !timerRunning && (
        // Rarely needed (importing sets recorded elsewhere), so it's a quiet link, not a field.
        <button className="mt-1 min-h-11 text-sm text-muted hover:text-fg hover:underline" onClick={() => setLogDay(shiftDay(today, -1))}>
          Log for an earlier day
        </button>
      )}
    </section>
  )
}
