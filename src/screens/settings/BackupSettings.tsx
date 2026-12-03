import { useEffect, useRef, useState } from 'react'
import { downloadText, exportBackup, importBackup } from '../../lib/backup'
import { attempt, toast } from '../../store/ui'
import { Group, Row } from './layout'

/** Export everything to a JSON file, or import one (newer records win). */
export function BackupSettings() {
  const fileRef = useRef<HTMLInputElement>(null)
  const [persisted, setPersisted] = useState<boolean | null>(null)
  useEffect(() => {
    void navigator.storage?.persisted?.().then(setPersisted)
  }, [])
  return (
    <Group title="Backup file">
      <Row label="Export data" sub="Download everything as a JSON file">
        <button
          className="btn-ghost min-h-11 text-sm"
          onClick={async () => {
            const text = await exportBackup()
            downloadText(`rep-tracker-${new Date().toISOString().slice(0, 10)}.json`, text)
          }}
        >
          Export
        </button>
      </Row>
      <Row label="Import data" sub="Merge a backup file (newer entries win)">
        <button className="btn-ghost min-h-11 text-sm" onClick={() => fileRef.current?.click()}>
          Import
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            const r = await attempt(async () => importBackup(await f.text()))
            if (r) toast(`Imported ${r.applied} entries${r.invalid ? ` · skipped ${r.invalid} invalid` : ''}`)
          }}
        />
      </Row>
      {persisted === false && (
        <div className="p-3 text-xs text-gold">
          Your browser may clear this app's data if storage runs low or it isn't used for a while. Add the app to your home screen and
          connect GitHub sync to keep it safe.
        </div>
      )}
    </Group>
  )
}
