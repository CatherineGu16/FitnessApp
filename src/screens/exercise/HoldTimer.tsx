import { useEffect, useState } from 'react'

/**
 * Start/Stop timer for timed holds (Dead Hang, Plank…). Stop hands back the whole seconds held, to
 * log as the set; Cancel throws the attempt away. Keeps the screen awake while running, where the
 * browser allows it, so the phone doesn't lock mid-hold.
 */
export function HoldTimer({ onStop }: { onStop: (seconds: number) => void }) {
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [now, setNow] = useState(0)

  useEffect(() => {
    if (startedAt === null) return
    const tick = setInterval(() => setNow(Date.now()), 250)
    let lock: WakeLockSentinel | undefined
    let released = false
    navigator.wakeLock
      ?.request('screen')
      .then((l) => (released ? void l.release() : (lock = l)))
      .catch(() => {})
    return () => {
      clearInterval(tick)
      released = true
      void lock?.release().catch(() => {})
    }
  }, [startedAt])

  if (startedAt === null)
    return (
      <button
        className="btn-ghost mt-2 w-full"
        onClick={() => {
          const t = Date.now()
          setStartedAt(t)
          setNow(t)
        }}
      >
        Start timer
      </button>
    )

  const seconds = Math.max(0, Math.floor((now - startedAt) / 1000))
  return (
    <div className="mt-2 rounded-2xl bg-surface-2 p-3 text-center">
      <div role="timer" aria-label="Hold time" className="text-5xl font-bold tabular-nums">
        {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
      </div>
      <div className="mt-3 flex gap-2">
        <button className="btn-ghost flex-1 bg-surface" onClick={() => setStartedAt(null)}>
          Cancel
        </button>
        <button
          className="btn-primary flex-[2]"
          onClick={() => {
            // Read the clock at the tap, not the last tick, and never log less than a second.
            const held = Math.max(1, Math.round((Date.now() - startedAt) / 1000))
            setStartedAt(null)
            onStop(held)
          }}
        >
          Stop &amp; log
        </button>
      </div>
    </div>
  )
}
