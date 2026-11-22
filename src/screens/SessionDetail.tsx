import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ChevronIcon, EditIcon, TrophyIcon } from '../components/Icons'
import { SetEditorSheet } from '../components/SetEditorSheet'
import { Empty, PageHeader } from '../components/ui'
import { db } from '../db/db'
import { deleteSession, saveSessionAsTemplate, setSessionNote } from '../db/repo'
import type { SetEntry } from '../db/types'
import { useExercises, usePRsInSession, useSession, useSettings } from '../hooks/data'
import { formatDate, formatDurationShort, formatNumber, formatSet, formatTime } from '../lib/format'
import { norm, volume } from '../lib/stats'
import { attempt, toast } from '../store/ui'

export function SessionDetail() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const session = useSession(id)
  const settings = useSettings()
  const exercises = useExercises()
  const byId = useMemo(() => new Map((exercises ?? []).map((e) => [e.id, e])), [exercises])
  const sets = useLiveQuery(
    async () => (await db.sets.where('sessionId').equals(id).toArray()).filter((s) => !s.deleted).sort((a, b) => a.performedAt - b.performedAt),
    [id],
  )
  const prs = usePRsInSession(session, settings)
  const [editing, setEditing] = useState<SetEntry | null>(null)
  const [note, setNote] = useState<string | null>(null)

  if (session === undefined || sets === undefined) return <div className="p-4 text-muted">Loading…</div>
  if (session === null)
    return (
      <div className="p-4">
        <Empty title="Session not found">
          <Link className="text-accent" to="/sessions">
            Back to history
          </Link>
        </Empty>
      </div>
    )

  const unit = settings.unit
  const normSets = sets.map((s) => norm(s, unit))
  const exOrder = [...new Set([...session.exerciseOrder, ...sets.map((s) => s.exerciseId)])].filter((x) => sets.some((s) => s.exerciseId === x))

  return (
    <div className="px-4 lg:mx-auto lg:max-w-2xl">
      <PageHeader
        title={formatDate(session.startedAt)}
        back={
          <button aria-label="Back" className="tap -ml-3 grid place-items-center" onClick={() => navigate(-1)}>
            <ChevronIcon dir="left" />
          </button>
        }
      />
      <p className="-mt-2 mb-3 text-sm text-muted">
        {formatTime(session.startedAt)}
        {session.endedAt ? ` – ${formatTime(session.endedAt)} · ${formatDurationShort(session.endedAt - session.startedAt)}` : ' · in progress'}
      </p>

      <section className="card mb-3 grid grid-cols-3 divide-x divide-line text-center">
        <Stat label="Exercises" value={String(exOrder.length)} />
        <Stat label="Sets" value={String(sets.length)} />
        <Stat label={`Volume ${unit}`} value={formatNumber(volume(normSets))} />
      </section>
      {!!prs?.prCount && (
        <div className="mb-3 flex items-center gap-2 rounded-xl bg-gold/15 p-3 font-semibold text-gold">
          <TrophyIcon /> {prs.prCount} personal {prs.prCount === 1 ? 'record' : 'records'}
        </div>
      )}

      {exOrder.length === 0 && <Empty title="No sets in this session" />}
      <div className="space-y-2">
        {exOrder.map((exId) => {
          const ex = byId.get(exId)
          const list = sets.filter((s) => s.exerciseId === exId)
          return (
            <section key={exId} className="card overflow-hidden">
              <Link to={`/exercises/${encodeURIComponent(exId)}`} className="block border-b border-line px-3 py-2 font-semibold">
                {ex?.name ?? 'Deleted exercise'}
              </Link>
              <ol>
                {list.map((s, i) => (
                  <li key={s.id} className="border-b border-line last:border-b-0">
                    <button className="flex min-h-11 w-full items-center gap-3 px-3 text-left" onClick={() => setEditing(s)}>
                      <span className="w-5 text-sm text-muted">{i + 1}</span>
                      <span className="flex-1 tabular-nums">{formatSet(norm(s, unit), unit, ex?.isBodyweight)}</span>
                      <EditIcon width={16} height={16} className="text-muted" />
                    </button>
                  </li>
                ))}
              </ol>
            </section>
          )
        })}
      </div>

      <label className="mt-4 block">
        <span className="mb-1 block text-xs font-bold uppercase tracking-wider text-muted">Note</span>
        <textarea
          className="input min-h-20 py-2"
          value={note ?? session.note}
          onChange={(e) => setNote(e.target.value)}
          onBlur={() => {
            if (note !== null && note !== session.note) void attempt(() => setSessionNote(session.id, note))
          }}
          placeholder="Add a note"
        />
      </label>

      <div className="mt-4 mb-6 flex gap-2">
        <button
          className="btn-ghost flex-1"
          onClick={async () => {
            const name = prompt('Template name', 'My workout')
            if (name && (await attempt(() => saveSessionAsTemplate(session.id, name)))) toast(`Template "${name}" saved`)
          }}
        >
          Save as template
        </button>
        <button
          className="btn-ghost flex-1 text-danger"
          onClick={async () => {
            if (!confirm('Delete this session and all its sets?')) return
            if ((await attempt(() => deleteSession(session.id))) !== undefined) navigate('/sessions')
          }}
        >
          Delete session
        </button>
      </div>

      <SetEditorSheet
        set={editing}
        settings={settings}
        isBodyweight={!!(editing && byId.get(editing.exerciseId)?.isBodyweight)}
        onClose={() => setEditing(null)}
      />
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="p-3">
      <div className="text-[11px] font-bold uppercase tracking-wider text-muted">{label}</div>
      <div className="text-xl font-bold tabular-nums">{value}</div>
    </div>
  )
}
