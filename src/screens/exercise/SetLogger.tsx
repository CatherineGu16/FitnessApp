import { useState } from 'react'
import { SetInputs } from '../../components/SetInputs'
import { PinnedFooter } from '../../components/ui'
import { deleteSet, logSet } from '../../db/repo'
import type { Exercise, Settings } from '../../db/types'
import { nextSetDefaults, type ExerciseSummary } from '../../hooks/data'
import { formatDate, formatSet } from '../../lib/format'
import { detectPRs, norm, onDay, shiftDay } from '../../lib/stats'
import { attempt, toast } from '../../store/ui'
import { HoldTimer } from './HoldTimer'
import { prLabel } from './labels'

/**
 * Steppers prefilled for the next set and Log set (pinned to the bottom of the panel). Sets are
 * logged for today; "Log for an earlier day" switches to a clearly marked mode for importing sets
 * recorded elsewhere, until "Back to today" or the panel closes. Every logged set confirms with an
 * Undo; today's sets can also announce a PR, imported ones can't. Timed holds also get a Start/Stop
 * timer that logs the seconds held.
 *
 * The prefill is the initial state (today's last set, else today's suggestion), so it's there on
 * the first render and never overwrites what you type. Render with a `key` of exercise + unit to
 * start fresh for another exercise; after each logged set the steppers keep what you just logged.
 */
export function SetLogger({ ex, summary, settings, today }: { ex: Exercise; summary: ExerciseSummary; settings: Settings; today: string }) {
  const unit = settings.unit
  const kind = ex.kind
  const [initial] = useState(() => nextSetDefaults(summary, kind, unit))
  const [weight, setWeight] = useState(initial.weight)
  const [reps, setReps] = useState(initial.reps)
  const [saving, setSaving] = useState(false)
  // Day the next set is logged for ("YYYY-MM-DD"); null = today.
  const [logDay, setLogDay] = useState<string | null>(null)
  const backdating = logDay !== null && logDay !== today
  // Any time of day will do for a label that only shows the date; logging uses the current time.
  const dayLabel = backdating ? formatDate(onDay(logDay, 0)) : ''

  /** Log the steppers' set, or a hold timed by the timer (`seconds`). */
  const onLog = async (seconds?: number) => {
    setSaving(true)
    const previous = summary.all
    const performedAt = backdating ? onDay(logDay, Date.now()) : undefined
    const set = await attempt(() => logSet({ exerciseId: ex.id, reps: seconds ?? reps, weight, unit, performedAt }))
    setSaving(false)
    if (!set) return
    if (seconds !== undefined) setReps(seconds)
    navigator.vibrate?.(25)
    const undo = { label: 'Undo', run: () => void attempt(() => deleteSet(set.id)) }
    // An imported set isn't a new PR "today"; it just lands in history.
    const prs = backdating ? [] : detectPRs(norm(set, unit), previous, kind)
    if (prs.length) {
      navigator.vibrate?.([30, 60, 30])
      toast(`🏆 New PR — ${prs.map((p) => prLabel(p, kind)).join(' · ')}`, 'pr', undo)
    } else {
      toast(`Logged ${formatSet(norm(set, unit), unit, kind)}${backdating ? ` for ${dayLabel}` : ''} ✓`, 'info', undo)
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
      <SetInputs kind={kind} unit={unit} step={settings.weightStep[unit]} weight={weight} reps={reps} onWeight={setWeight} onReps={setReps} />
      {/* Timing a hold only makes sense live, not when importing an earlier day. */}
      {kind === 'time' && !backdating && <HoldTimer onStop={(sec) => void onLog(sec)} />}
      {!backdating && (
        // Rarely needed (importing sets recorded elsewhere), so it's a quiet link, not a field.
        <button className="mt-1 min-h-11 text-sm text-muted hover:text-fg hover:underline" onClick={() => setLogDay(shiftDay(today, -1))}>
          Log for an earlier day
        </button>
      )}
      {/* Pinned to the bottom of the panel, so it's always in reach while you scroll. */}
      <PinnedFooter>
        <button className="btn-primary min-h-14 w-full text-lg" disabled={saving} onClick={() => void onLog()}>
          {backdating ? `Log set for ${dayLabel}` : 'Log set'}
        </button>
      </PinnedFooter>
    </section>
  )
}
