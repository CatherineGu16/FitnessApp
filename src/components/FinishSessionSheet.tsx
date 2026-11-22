import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { finishSession, saveSessionAsTemplate } from '../db/repo'
import type { Session, Settings } from '../db/types'
import { formatDurationShort, formatNumber } from '../lib/format'
import { volume } from '../lib/stats'
import { useNow, usePRsInSession } from '../hooks/data'
import { attempt, toast } from '../store/ui'
import { TrophyIcon } from './Icons'
import { Sheet } from './ui'

export function FinishSessionSheet({
  session,
  settings,
  open,
  onClose,
}: {
  session: Session
  settings: Settings
  open: boolean
  onClose: () => void
}) {
  const navigate = useNavigate()
  const [note, setNote] = useState(session.note)
  const [templateName, setTemplateName] = useState('')
  const stats = usePRsInSession(session, settings)
  const now = useNow()
  const sets = useMemo(() => stats?.sets ?? [], [stats])
  const exerciseCount = new Set(session.exerciseOrder).size

  const finish = async () => {
    const done = await attempt(async () => {
      if (templateName.trim()) await saveSessionAsTemplate(session.id, templateName)
      return finishSession(session.id, note)
    })
    if (!done) return
    navigator.vibrate?.([20, 40, 20])
    toast(templateName.trim() ? `Session saved · template "${templateName.trim()}" created` : 'Session saved')
    onClose()
    navigate(`/sessions/${done.id}`)
  }

  return (
    <Sheet open={open} onClose={onClose} title="Finish session">
      <div className="grid grid-cols-2 gap-2">
        <Stat label="Duration" value={formatDurationShort(now - session.startedAt)} />
        <Stat label="Exercises" value={String(exerciseCount)} />
        <Stat label="Sets" value={String(sets.length)} />
        <Stat label={`Volume (${settings.unit})`} value={formatNumber(volume(sets))} />
      </div>
      {!!stats?.prCount && (
        <div className="mt-3 flex items-center gap-2 rounded-xl bg-gold/15 p-3 font-semibold text-gold">
          <TrophyIcon /> {stats.prCount} personal {stats.prCount === 1 ? 'record' : 'records'} this session
        </div>
      )}
      <label className="mt-4 block">
        <span className="mb-1 block text-sm font-medium text-muted">Note (optional)</span>
        <textarea className="input min-h-20 py-2" value={note} onChange={(e) => setNote(e.target.value)} placeholder="How did it feel?" />
      </label>
      <label className="mt-3 block">
        <span className="mb-1 block text-sm font-medium text-muted">Save as template (optional)</span>
        <input className="input" value={templateName} onChange={(e) => setTemplateName(e.target.value)} placeholder="e.g. Push Day" />
      </label>
      {sets.length === 0 && <p className="mt-3 text-sm text-gold">No sets logged — the session will be saved empty.</p>}
      <button className="btn-primary mt-4 w-full" onClick={finish}>
        Finish & save
      </button>
    </Sheet>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-surface-2 p-3">
      <div className="text-xs text-muted">{label}</div>
      <div className="text-xl font-bold tabular-nums">{value}</div>
    </div>
  )
}
