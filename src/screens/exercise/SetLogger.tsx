import { useState } from 'react'
import { SetInputs } from '../../components/SetInputs'
import { PinnedFooter } from '../../components/ui'
import { logSet } from '../../db/repo'
import type { Exercise, Settings } from '../../db/types'
import { nextSetDefaults, type ExerciseSummary } from '../../hooks/data'
import { formatDate } from '../../lib/format'
import { detectPRs, norm, onDay } from '../../lib/stats'
import { attempt, toast } from '../../store/ui'
import { prLabel } from './labels'

/**
 * Steppers prefilled for the next set, a date (today by default, or an earlier day when importing
 * sets recorded elsewhere), and Log set. Today's sets can trigger a PR toast; imported ones can't.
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
  // (The label only needs the day, so any time of day will do; logging uses the current time.)

  const onLog = async () => {
    setSaving(true)
    const previous = summary.all
    const performedAt = backdating ? onDay(logDay, Date.now()) : undefined
    const set = await attempt(() => logSet({ exerciseId: ex.id, reps, weight, unit, performedAt }))
    setSaving(false)
    if (!set) return
    navigator.vibrate?.(25)
    // An imported set isn't a new PR "today"; it just lands in history.
    if (backdating) return toast(`Logged for ${formatDate(set.performedAt)}`)
    const prs = detectPRs(norm(set, unit), previous, kind)
    if (prs.length) {
      navigator.vibrate?.([30, 60, 30])
      toast(`🏆 New PR — ${prs.map((p) => prLabel(p, kind)).join(' · ')}`, 'pr')
    }
  }

  return (
    <section className="card mb-3 p-3">
      <SetInputs kind={kind} unit={unit} step={settings.weightStep[unit]} weight={weight} reps={reps} onWeight={setWeight} onReps={setReps} />
      <div className="mt-3 flex min-h-10 items-center justify-between gap-2 text-sm">
        <label className="flex items-center gap-2 text-muted">
          Date
          <input
            type="date"
            aria-label="Date"
            className="rounded-lg border border-line bg-surface-2 px-2 py-1 text-fg hover:bg-line"
            value={logDay ?? today}
            max={today}
            onChange={(e) => setLogDay(e.target.value || null)}
          />
        </label>
        {backdating && (
          <button className="font-semibold text-accent hover:underline" onClick={() => setLogDay(null)}>
            Back to today
          </button>
        )}
      </div>
      {/* Pinned to the bottom of the panel, so it's always in reach while you scroll. */}
      <PinnedFooter>
        <button className="btn-primary min-h-14 w-full text-lg" disabled={saving} onClick={onLog}>
          {backdating ? `Log set for ${formatDate(onDay(logDay, 0))}` : 'Log set'}
        </button>
      </PinnedFooter>
    </section>
  )
}
