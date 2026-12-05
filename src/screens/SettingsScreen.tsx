import { useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { ChevronIcon } from '../components/Icons'
import { PageHeader, Segmented, Stepper } from '../components/ui'
import { updateSettings } from '../db/repo'
import { SPLITS, type SplitKey } from '../db/taxonomy'
import type { Unit } from '../db/types'
import { useSettings } from '../hooks/data'
import { REP_RANGE_WIDTH, repRange } from '../lib/stats'
import { useSync } from '../sync/engine'
import { attempt, useUI } from '../store/ui'
import { BackupSettings } from './settings/BackupSettings'
import { Group, Row } from './settings/layout'
import { ManageExercises } from './settings/ManageExercises'
import { SyncSettings } from './settings/SyncSettings'

export function SettingsScreen() {
  const settings = useSettings()
  const { theme, setTheme, split, setSplit } = useUI()
  const { hash, key } = useLocation()
  const navigate = useNavigate()
  const syncRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (hash === '#sync') syncRef.current?.scrollIntoView({ block: 'start' })
  }, [hash])

  return (
    <div className="px-4 pb-safe lg:mx-auto lg:max-w-2xl">
      <PageHeader
        title="Settings"
        back={
          // Back to the list; replace rather than push when Settings was opened directly.
          <button aria-label="Back" className="tap -ml-3 grid place-items-center rounded-full hover:bg-surface-2" onClick={() => (key === 'default' ? navigate('/', { replace: true }) : navigate(-1))}>
            <ChevronIcon dir="left" />
          </button>
        }
      />

      <Group title="Units & progression">
        <Row label="Weight unit">
          <div className="w-40">
            <Segmented<Unit>
              label="Weight unit"
              value={settings.unit}
              onChange={(unit) => void attempt(() => updateSettings({ unit }))}
              options={[
                { value: 'lb', label: 'lb' },
                { value: 'kg', label: 'kg' },
              ]}
            />
          </div>
        </Row>
        <div className="p-3">
          <p className="mb-2 text-sm text-muted">
            "Start with" targets {repRange(settings.repCeiling).low}–{settings.repCeiling} reps. Once every working set reaches {settings.repCeiling}, it adds one
            weight step; if even your best set falls short of {repRange(settings.repCeiling).low}, it drops one.
          </p>
          <div className="flex gap-3">
            <Stepper label="Top of rep range" value={settings.repCeiling} step={1} min={REP_RANGE_WIDTH + 1} max={50} integer onChange={(repCeiling) => void attempt(() => updateSettings({ repCeiling }))} />
            <Stepper
              label={`Step (${settings.unit})`}
              value={settings.weightStep[settings.unit]}
              step={settings.unit === 'lb' ? 2.5 : 1.25}
              min={0.25}
              max={100}
              onChange={(v) => void attempt(() => updateSettings({ weightStep: { ...settings.weightStep, [settings.unit]: v } }))}
            />
          </div>
        </div>
      </Group>

      <Group title="Home list">
        <Row label="Workout split" sub="Which chips the home list offers">
          <select aria-label="Workout split" className="input w-auto min-w-44" value={split} onChange={(e) => setSplit(e.target.value as SplitKey)}>
            {SPLITS.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </select>
        </Row>
      </Group>

      <Group title="Appearance">
        <Row label="Theme">
          <div className="w-44">
            <Segmented
              label="Theme"
              value={theme}
              onChange={setTheme}
              options={[
                { value: 'dark', label: 'Dark' },
                { value: 'light', label: 'Light' },
              ]}
            />
          </div>
        </Row>
      </Group>

      <ManageExercises />

      <div ref={syncRef} className="scroll-mt-16">
        <SyncSettings />
      </div>
      <BackupSettings />
      <p className="mb-6 text-center text-xs text-muted">Rep Tracker · your data lives on this device{useSync().repo ? ' and in your private repo' : ''}.</p>
    </div>
  )
}
