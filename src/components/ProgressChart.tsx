import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { ExerciseKind } from '../db/types'
import { formatSeconds } from '../lib/format'
import { kindPolicy } from '../lib/kind'
import { metricLabel, type Metric, type ProgressPoint } from '../lib/stats'

const fmtDate = (t: number) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

/** Loaded lazily — Recharts is the heaviest dependency and isn't needed to log a set. */
export default function ProgressChart({
  points,
  metric,
  unit,
  kind = 'weight',
  height = 220,
}: {
  points: ProgressPoint[]
  metric: Metric
  unit: string
  kind?: ExerciseKind
  height?: number
}) {
  const label = metricLabel(metric, kind)
  const policy = kindPolicy(kind)
  const hold = policy.entry === 'duration' && metric === 'maxReps'
  const fmt = (v: number) => (hold ? formatSeconds(v) : metric === 'maxReps' ? `${v} reps` : `${v} ${unit}`)
  // Less assistance is progress, so flip the axis to keep "up" meaning "better".
  const reversed = policy.loadDirection < 0 && metric === 'topWeight'
  return (
    <div style={{ height }} aria-label={`${label} chart`} role="img">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: -8 }}>
          <CartesianGrid stroke="var(--line)" vertical={false} />
          <XAxis
            dataKey="date"
            type="number"
            scale="time"
            domain={['dataMin', 'dataMax']}
            tickFormatter={fmtDate}
            stroke="var(--muted)"
            fontSize={11}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            stroke="var(--muted)"
            fontSize={11}
            tickLine={false}
            axisLine={false}
            domain={['auto', 'auto']}
            reversed={reversed}
            tickFormatter={hold ? formatSeconds : undefined}
          />
          <Tooltip
            contentStyle={{ background: 'var(--surface-2)', border: '1px solid var(--line)', borderRadius: 12, color: 'var(--fg)' }}
            labelFormatter={(t) => fmtDate(Number(t))}
            formatter={(v) => [fmt(Number(v)), label]}
          />
          <Line
            type="monotone"
            dataKey={metric}
            stroke="var(--accent)"
            strokeWidth={2.5}
            // Days that set a record on this metric get a larger gold dot.
            dot={(p: { cx?: number; cy?: number; index: number; payload: ProgressPoint }) => {
              const rec = p.payload.records.includes(metric)
              return <circle key={p.index} cx={p.cx} cy={p.cy} r={rec ? 5 : points.length > 40 ? 0 : 3} fill={rec ? 'var(--gold)' : 'var(--accent)'} />
            }}
            activeDot={{ r: 5 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
