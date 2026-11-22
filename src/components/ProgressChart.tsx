import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { METRIC_LABELS, type Metric, type ProgressPoint } from '../lib/stats'

const fmtDate = (t: number) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

/** Loaded lazily — Recharts is the heaviest dependency and isn't needed to log a set. */
export default function ProgressChart({
  points,
  metric,
  unit,
  height = 220,
  compact = false,
}: {
  points: ProgressPoint[]
  metric: Metric
  unit: string
  height?: number
  compact?: boolean
}) {
  const suffix = metric === 'maxReps' ? ' reps' : ` ${unit}`
  return (
    <div style={{ height }} aria-label={`${METRIC_LABELS[metric]} chart`} role="img">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: compact ? -24 : -8 }}>
          {!compact && <CartesianGrid stroke="var(--line)" vertical={false} />}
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
            hide={compact}
          />
          <YAxis stroke="var(--muted)" fontSize={11} tickLine={false} axisLine={false} domain={['auto', 'auto']} hide={compact} />
          <Tooltip
            contentStyle={{ background: 'var(--surface-2)', border: '1px solid var(--line)', borderRadius: 12, color: 'var(--fg)' }}
            labelFormatter={(t) => fmtDate(Number(t))}
            formatter={(v) => [`${v}${suffix}`, METRIC_LABELS[metric]]}
          />
          <Line
            type="monotone"
            dataKey={metric}
            stroke="var(--accent)"
            strokeWidth={2.5}
            dot={{ r: points.length > 40 ? 0 : 3, fill: 'var(--accent)' }}
            activeDot={{ r: 5 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
