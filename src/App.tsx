import { lazy, Suspense, useEffect, type ReactNode } from 'react'
import { createHashRouter, Navigate, RouterProvider } from 'react-router'
import { Layout } from './components/Layout'
import { ExerciseDetail } from './screens/ExerciseDetail'
import { HomeScreen } from './screens/HomeScreen'
import { applyTheme, useUI } from './store/ui'

// The gym-floor screens load immediately; the rest are split out (all are cached offline by the service worker).
const SettingsScreen = lazy(() => import('./screens/SettingsScreen').then((m) => ({ default: m.SettingsScreen })))

const L = ({ children }: { children: ReactNode }) => <Suspense fallback={<div className="p-4 text-muted">Loading…</div>}>{children}</Suspense>

// Hash routing: GitHub Pages has no SPA fallback, so deep links and refreshes must not hit the server.
const router = createHashRouter([
  {
    element: <Layout />,
    children: [
      // Exercise details open in a flyout over the home list.
      { path: '/', element: <HomeScreen />, children: [{ path: 'exercises/:id', element: <ExerciseDetail /> }] },
      { path: '/settings', element: <L><SettingsScreen /></L> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
])

export default function App() {
  const theme = useUI((s) => s.theme)
  useEffect(() => applyTheme(theme), [theme])
  return <RouterProvider router={router} />
}
