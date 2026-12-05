import { useEffect, useState } from 'react'
import { formatSeconds } from '../../lib/format'

/**
 * Start/Stop timer for timed holds (Dead Hang, Plank…): a big clock, with Start, then Cancel and
 * Stop & log, under it where the Log button usually sits. Stop hands back the whole
 * seconds held, to log as the set; Cancel throws the attempt away. Keeps the screen awake while
 * running, where the browser allows it, so the phone doesn't lock mid-hold.
 */
export function HoldTimer({
  onStop,
  onRunning,
  disabled,
}: {
  onStop: (seconds: number) => void
  /** Told when the timer starts and stops, e.g. to lock the Enter time / Timer switch. */
  onRunning?: (running: boolean) => void
  disabled?: boolean
}) {
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [now, setNow] = useState(0)
  const running = startedAt !== null

  useEffect(() => {
    onRunning?.(running)
  }, [running, onRunning])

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

  const seconds = running ? Math.max(0, Math.floor((now - startedAt) / 1000)) : 0
  return (
    <>
      <div role="timer" aria-label="Hold time" className={`py-4 text-center text-6xl font-bold tabular-nums ${running ? '' : 'text-muted'}`}>
        {formatSeconds(seconds)}
      </div>
      {running ? (
        <div className="flex gap-2">
          <button className="btn-ghost min-h-14 flex-1" onClick={() => setStartedAt(null)}>
            Cancel
          </button>
          <button
            className="btn-primary min-h-14 flex-[2] text-lg"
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
      ) : (
        <button
          className="btn-primary min-h-14 w-full text-lg"
          disabled={disabled}
          onClick={() => {
            const t = Date.now()
            setStartedAt(t)
            setNow(t)
          }}
        >
          Start timer
        </button>
      )}
    </>
  )
}
