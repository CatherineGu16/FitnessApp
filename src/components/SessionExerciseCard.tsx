import { useState } from 'react'
import { logSet } from '../db/repo'
import type { Exercise, SetEntry, Settings } from '../db/types'
import { nextSetDefaults, type ExerciseSummary } from '../hooks/data'
import { formatDate, formatSet, formatSetList } from '../lib/format'
import { detectPRs, norm, type PRKind } from '../lib/stats'
import { attempt, toast } from '../store/ui'
import { ChevronIcon, XIcon } from './Icons'
import { Stepper } from './ui'

const PR_LABELS: Record<PRKind, string> = { weight: 'Heaviest weight', reps: 'Most reps', e1rm: 'Best est. 1RM' }

/**
 * One exercise inside the active session. Expanded: last time + best, steppers prefilled from your
 * last set, and Log set. Collapsed: a one-line summary of what you've done today.
 */
export function SessionExerciseCard({
  exercise: ex,
  summary,
  settings,
  currentSets,
  expanded,
  onToggle,
  onEditSet,
  editing,
  onRemove,
}: {
  exercise: Exercise
  summary: ExerciseSummary | undefined
  settings: Settings
  currentSets: SetEntry[]
  expanded: boolean
  onToggle: () => void
  onEditSet: (s: SetEntry) => void
  editing: boolean
  onRemove: () => void
}) {
  const unit = settings.unit
  const bw = ex.isBodyweight
  const done = summary?.current ?? []

  return (
    <div className={`card overflow-hidden ${expanded ? 'border-accent/50' : ''}`}>
      <div className="flex items-center">
        <button className="flex min-h-14 min-w-0 flex-1 items-center gap-2 px-3 text-left" onClick={onToggle} aria-expanded={expanded}>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <span className="truncate font-bold">{ex.name}</span>
              {done.length > 0 && <span className="shrink-0 text-xs font-semibold text-accent">✓ {done.length}</span>}
            </span>
            {!expanded && (
              <span className="block truncate text-sm text-muted tabular-nums">
                {done.length ? formatSetList(done, unit, bw) : summary?.lastSets.length ? `Last: ${formatSetList(summary.lastSets, unit, bw)}` : 'Not started'}
              </span>
            )}
          </span>
          {!editing && <ChevronIcon dir={expanded ? 'down' : 'right'} className="shrink-0 text-muted" width={18} height={18} />}
        </button>
        {editing && (
          <button aria-label={`Remove ${ex.name}`} className="tap grid place-items-center text-danger" onClick={onRemove}>
            <XIcon width={20} height={20} />
          </button>
        )}
      </div>
      {expanded && !editing && <Logger key={`${ex.id}-${unit}`} ex={ex} summary={summary} settings={settings} currentSets={currentSets} onEditSet={onEditSet} />}
    </div>
  )
}

function Logger({
  ex,
  summary,
  settings,
  currentSets,
  onEditSet,
}: {
  ex: Exercise
  summary: ExerciseSummary | undefined
  settings: Settings
  currentSets: SetEntry[]
  onEditSet: (s: SetEntry) => void
}) {
  const unit = settings.unit
  const bw = ex.isBodyweight
  const init = nextSetDefaults(summary, bw, unit)
  const [weight, setWeight] = useState(init.weight)
  const [reps, setReps] = useState(init.reps)
  const [saving, setSaving] = useState(false)

  const log = async () => {
    setSaving(true)
    const previous = summary?.all ?? []
    const set = await attempt(() => logSet({ exerciseId: ex.id, reps, weight, unit }))
    setSaving(false)
    if (!set) return
    // Steppers keep their values, so the next set is a copy of this one.
    navigator.vibrate?.(25)
    const prs = detectPRs(norm(set, unit), previous)
    if (prs.length) {
      navigator.vibrate?.([30, 60, 30])
      toast(`🏆 New PR — ${prs.map((p) => PR_LABELS[p]).join(' · ')}`, 'pr')
    }
  }

  return (
    <div className="border-t border-line px-3 pt-2 pb-3">
      {summary?.lastSets.length ? (
        <div className="mb-2 grid grid-cols-2 gap-2 text-sm">
          <div className="rounded-xl bg-surface-2 px-3 py-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-muted">Last · {formatDate(summary.lastSets[0].performedAt)}</div>
            <div className="font-semibold tabular-nums">{formatSetList(summary.lastSets, unit, bw)}</div>
          </div>
          <div className="rounded-xl bg-surface-2 px-3 py-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-gold">Personal best</div>
            <div className="font-semibold tabular-nums">{summary.best ? formatSet(summary.best, unit, bw) : '—'}</div>
          </div>
        </div>
      ) : (
        currentSets.length === 0 && <p className="mb-2 text-sm text-muted">First time doing this one — pick a comfortable weight.</p>
      )}
      {summary?.start && currentSets.length === 0 && (
        <button
          className="mb-2 w-full rounded-xl border border-accent/40 px-3 py-2 text-left text-sm"
          onClick={() => {
            setWeight(summary.start!.weight)
            setReps(summary.start!.reps)
          }}
        >
          <span className="font-semibold text-accent">▶ Try {formatSet(summary.start, unit, bw)}</span>
          <span className="text-muted"> · tap to use</span>
        </button>
      )}
      <div className="flex gap-2">
        <Stepper label={bw ? `Added ${unit}` : unit} value={weight} onChange={setWeight} step={settings.weightStep[unit]} />
        <Stepper label="Reps" value={reps} onChange={setReps} step={1} min={1} max={1000} integer />
      </div>
      <button className="btn-primary mt-2 min-h-14 w-full text-lg" disabled={saving} onClick={log}>
        Log set {currentSets.length + 1}
      </button>
      {currentSets.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {currentSets.map((s, i) => (
            <button key={s.id} className="min-h-10 rounded-full bg-surface-2 px-3 text-sm font-semibold tabular-nums" onClick={() => onEditSet(s)} aria-label={`Edit set ${i + 1}`}>
              <span className="mr-1 text-muted">{i + 1}</span>
              {formatSet(norm(s, unit), unit, bw)}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
