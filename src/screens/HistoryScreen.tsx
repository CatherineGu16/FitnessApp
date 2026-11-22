import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { ExercisePicker } from '../components/ExercisePicker'
import { ChevronIcon, EditIcon, PlusIcon, TrashIcon, XIcon } from '../components/Icons'
import { Empty, PageHeader, Segmented, Sheet, SyncPill } from '../components/ui'
import { db } from '../db/db'
import { createTemplate, deleteTemplate, startSession, updateTemplate } from '../db/repo'
import type { Template } from '../db/types'
import { useActiveSession, useAllSets, useExercises, useSettings } from '../hooks/data'
import { formatDate, formatDurationShort, formatNumber, formatTime } from '../lib/format'
import { norm, volume } from '../lib/stats'
import { attempt, toast } from '../store/ui'

export function HistoryScreen() {
  const [tab, setTab] = useState<'sessions' | 'templates'>('sessions')
  return (
    <div className="px-4 lg:mx-auto lg:max-w-2xl">
      <PageHeader title="History" right={<SyncPill />} />
      <div className="mb-3">
        <Segmented
          label="View"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'sessions', label: 'Sessions' },
            { value: 'templates', label: 'Templates' },
          ]}
        />
      </div>
      {tab === 'sessions' ? <SessionList /> : <TemplateList />}
    </div>
  )
}

function SessionList() {
  const settings = useSettings()
  const sessions = useLiveQuery(
    async () => (await db.sessions.orderBy('startedAt').reverse().toArray()).filter((s) => !s.deleted && s.status === 'finished'),
    [],
  )
  const sets = useAllSets()
  const exercises = useExercises()
  const names = useMemo(() => new Map((exercises ?? []).map((e) => [e.id, e.name])), [exercises])
  const bySession = useMemo(() => {
    const m = new Map<string, ReturnType<typeof norm>[]>()
    for (const s of sets ?? []) m.set(s.sessionId, [...(m.get(s.sessionId) ?? []), norm(s, settings.unit)])
    return m
  }, [sets, settings.unit])

  if (!sessions) return <p className="text-muted">Loading…</p>
  if (!sessions.length) return <Empty title="No finished sessions yet">Start one from the Session tab.</Empty>

  return (
    <ul className="space-y-2">
      {sessions.map((s) => {
        const ss = bySession.get(s.id) ?? []
        return (
          <li key={s.id}>
            <Link to={`/sessions/${s.id}`} className="card flex items-center gap-3 p-3">
              <div className="min-w-0 flex-1">
                <div className="font-semibold">
                  {formatDate(s.startedAt)} <span className="font-normal text-muted">· {formatTime(s.startedAt)}</span>
                </div>
                <div className="truncate text-sm text-muted">
                  {s.exerciseOrder
                    .map((id) => names.get(id))
                    .filter(Boolean)
                    .join(', ') || 'No exercises'}
                </div>
                <div className="mt-1 text-xs text-muted tabular-nums">
                  {s.endedAt ? formatDurationShort(s.endedAt - s.startedAt) : ''} · {ss.length} sets · {formatNumber(volume(ss))} {settings.unit}
                </div>
              </div>
              <ChevronIcon className="text-muted" />
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

function TemplateList() {
  const navigate = useNavigate()
  const active = useActiveSession()
  const exercises = useExercises()
  const templates = useLiveQuery(() => db.templates.orderBy('name').filter((t) => !t.deleted).toArray(), [])
  const [editing, setEditing] = useState<Template | 'new' | null>(null)
  const names = useMemo(() => new Map((exercises ?? []).map((e) => [e.id, e.name])), [exercises])

  const start = async (t: Template) => {
    if (active) {
      toast('Finish your current session first', 'error')
      navigate('/session')
      return
    }
    if (await attempt(() => startSession(t.id))) navigate('/session')
  }

  return (
    <>
      <button className="btn-ghost mb-3 w-full" onClick={() => setEditing('new')}>
        <PlusIcon /> New template
      </button>
      {!templates?.length ? (
        <Empty title="No templates yet">Templates are saved workouts like "Push Day" you can start in one tap.</Empty>
      ) : (
        <ul className="space-y-2">
          {templates.map((t) => (
            <li key={t.id} className="card p-3">
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{t.name}</div>
                  <div className="truncate text-sm text-muted">
                    {t.exerciseIds
                      .map((id) => names.get(id))
                      .filter(Boolean)
                      .join(', ')}
                  </div>
                </div>
                <button aria-label={`Edit ${t.name}`} className="tap grid place-items-center text-muted" onClick={() => setEditing(t)}>
                  <EditIcon />
                </button>
                <button className="btn-primary min-h-11" onClick={() => void start(t)}>
                  Start
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? 'New template' : 'Edit template'}>
        {editing && exercises && (
          <TemplateEditor key={editing === 'new' ? 'new' : editing.id} template={editing === 'new' ? undefined : editing} names={names} onDone={() => setEditing(null)} />
        )}
      </Sheet>
    </>
  )
}

function TemplateEditor({ template, names, onDone }: { template?: Template; names: Map<string, string>; onDone: () => void }) {
  const exercises = useExercises() ?? []
  const [name, setName] = useState(template?.name ?? '')
  const [ids, setIds] = useState<string[]>(template?.exerciseIds ?? [])
  const [picking, setPicking] = useState(false)

  const save = async () => {
    const res = await attempt(() => (template ? updateTemplate(template.id, { name, exerciseIds: ids }) : createTemplate(name, ids)))
    if (res) onDone()
  }

  if (picking)
    return (
      <div>
        <ExercisePicker
          exercises={exercises}
          selected={ids}
          onPick={(id) => setIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]))}
        />
        <button className="btn-primary mt-3 w-full" onClick={() => setPicking(false)}>
          Done ({ids.length} selected)
        </button>
      </div>
    )

  return (
    <div className="space-y-3">
      <input className="input" placeholder="Template name, e.g. Push Day" value={name} onChange={(e) => setName(e.target.value)} />
      <ol className="card overflow-hidden">
        {ids.map((id, i) => (
          <li key={id} className="flex min-h-12 items-center gap-1 border-b border-line pl-3 last:border-b-0">
            <span className="flex-1">{names.get(id) ?? 'Deleted exercise'}</span>
            <button aria-label="Move up" disabled={i === 0} className="tap grid place-items-center text-muted disabled:opacity-20" onClick={() => setIds(swap(ids, i, i - 1))}>
              <ChevronIcon dir="up" width={18} height={18} />
            </button>
            <button aria-label="Move down" disabled={i === ids.length - 1} className="tap grid place-items-center text-muted disabled:opacity-20" onClick={() => setIds(swap(ids, i, i + 1))}>
              <ChevronIcon dir="down" width={18} height={18} />
            </button>
            <button aria-label="Remove" className="tap grid place-items-center text-muted" onClick={() => setIds(ids.filter((x) => x !== id))}>
              <XIcon width={18} height={18} />
            </button>
          </li>
        ))}
        {ids.length === 0 && <li className="p-3 text-sm text-muted">No exercises yet</li>}
      </ol>
      <button className="btn-ghost w-full" onClick={() => setPicking(true)}>
        <PlusIcon /> Add exercises
      </button>
      <div className="flex gap-2 pt-1">
        {template && (
          <button
            aria-label="Delete template"
            className="btn-ghost text-danger"
            onClick={async () => {
              if (confirm(`Delete template "${template.name}"?`) && (await attempt(() => deleteTemplate(template.id))) !== undefined) onDone()
            }}
          >
            <TrashIcon />
          </button>
        )}
        <button className="btn-primary flex-1" onClick={save}>
          Save template
        </button>
      </div>
    </div>
  )
}

function swap<T>(arr: T[], i: number, j: number): T[] {
  const next = [...arr]
  ;[next[i], next[j]] = [next[j], next[i]]
  return next
}
