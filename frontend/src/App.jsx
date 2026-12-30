import { useState, useEffect } from 'react'

import {
  BrowserRouter,
  Routes,
  Route,
  NavLink,
  Link,
  Navigate,
  useNavigate
} from 'react-router-dom'
import CropHistory from './pages/CropHistory'
import { api } from './api'
import Soil from './pages/Soil'
import Farms from './pages/Farms'
import Nutrients from './pages/Nutrients'
import Rotation from './pages/Rotation'
import Applications from './pages/Applications'
import NutrientRemoval from './pages/NutrientRemoval'
import NutrientBudget from './pages/NutrientBudget'
import Scenarios from './pages/Scenarios'


function Login({ onLogin }) {

  const navigate = useNavigate()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleLogin(event) {

    event.preventDefault()

    setError('')
    setLoading(true)

    try {

      const result = await api('/api/auth/login/', {
        method: 'POST',
        body: { email, password }
      })

      onLogin(result.user)

      navigate('/', { replace: true })

    } catch (err) {

      setError(err.message)

    } finally {

      setLoading(false)

    }

  }

  return (

    <div className="flex min-h-screen items-center justify-center p-5">

      <div className="grid w-full max-w-4xl overflow-hidden rounded-3xl bg-white shadow-xl md:grid-cols-2">

        <div className="flex flex-col justify-center bg-[#143d2b] p-10 text-white">

          <span className="mb-5 text-sm font-semibold text-green-200">
            SoilMemory
          </span>

          <h1 className="mb-4 text-4xl">
            The digital memory of agricultural land.
          </h1>

          <p className="text-green-100">
            Manage your fields, review nutrient inputs
            and evaluate crop rotation sequences.
          </p>

        </div>

        <div className="p-8 md:p-10">

          <h1>Welcome back</h1>

          <p className="mt-2 mb-7 text-sm text-slate-500">
            Sign in to your SoilMemory account.
          </p>

          {error && <div className="error mb-4">{error}</div>}

          <form onSubmit={handleLogin} className="space-y-5">

            <label className="field">

              Email address

              <input
                className="control"
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                required
                autoComplete="username"
              />

            </label>

            <label className="field">

              Password

              <input
                className="control"
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                required
                autoComplete="current-password"
              />

            </label>

            <button
              className="btn w-full"
              disabled={loading}
            >

              {loading ? 'Signing in...' : 'Sign in'}

            </button>

          </form>

          <p className="mt-5 text-xs text-slate-500">
            Demo farmer: farmer1@soilmemory.example
          </p>

        </div>

      </div>

    </div>

  )

}


const featureLinks = [
  {
    path: '/farms',
    title: 'Farms & Plots',
    description: 'Register and manage agricultural land.'
  },
  {
    path: '/soil',
    title: 'Soil Sampling',
    description: 'Manage soil samples and laboratory test results.'
  },
  {
    path: '/history',
    title: 'Crop & Harvest History',
    description: 'Register crop cycles and track harvested quantities.'
  },
  {
    path: '/nutrients',
    title: 'Nutrient Inputs',
    description: 'Calculate recorded nitrogen, phosphorus and potassium inputs.'
  },
  {
    path: '/rotation',
    title: 'Crop Rotation',
    description: 'Check proposed crop sequences against stored rules.'
  },
  {
    path: '/applications',
    title: 'Fertilizer Applications',
    description: 'Record fertilizer and organic amendment applications.'
  },
  {
    path: '/removal',
    title: 'Nutrient Removal',
    description: 'Estimate nutrient removal from recorded crop harvests.'
  },
  {
    path: '/budget',
    title: 'Nutrient Budget',
    description: 'Calculate nutrient balances and compare historical crop seasons.'
  },
  {
    path: '/scenarios',
    title: 'What-if Scenarios',
    description: 'Evaluate alternative crop rotations and projected nutrient balances.'
  },

]


function Dashboard({ user, features }) {

  const [stats, setStats] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const role = user.user_role

  useEffect(() => {

    let cancelled = false

    async function loadStatistics() {

      setLoading(true)
      setError('')
      setStats([])

      try {

        let result = []

        if (['farmer', 'system_admin'].includes(role)) {

          const [farmData, plotData] = await Promise.all([
            api('/api/farms/'),
            api('/api/crop-history/plots/')
          ])

          const farms = farmData.farms
          const plots = plotData.plots

          const cycleResponses = await Promise.all(
            plots.map(plot =>
              api(`/api/plots/${plot.plot_id}/crop-cycles/`)
            )
          )

          const cycles = cycleResponses.flatMap(
            response => response.cycles
          )

          result = [
            {
              label: 'Registered Farms',
              value: farms.length
            },
            {
              label: 'Accessible Plots',
              value: plots.length
            },
            {
              label: 'Active Crop Cycles',
              value: cycles.filter(
                cycle => cycle.cycle_status === 'active'
              ).length
            },
            {
              label: 'Completed Cycles',
              value: cycles.filter(
                cycle => cycle.cycle_status === 'completed'
              ).length
            }
          ]

        } else if (role === 'soil_lab_user') {

          const data = await api('/api/soil/plots/')

          const samples = await Promise.all(
            data.plots.map(plot =>
              api(`/api/plots/${plot.plot_id}/soil-samples/`)
            )
          )

          result = [
            {
              label: 'Accessible Plots',
              value: data.plots.length
            },
            {
              label: 'Visible Soil Samples',
              value: samples.flatMap(
                response => response.samples
              ).length
            }
          ]

        }

        if (!cancelled) {
          setStats(result)
        }

      } catch (err) {

        if (!cancelled) {
          setError(err.message)
        }

      } finally {

        if (!cancelled) {
          setLoading(false)
        }

      }

    }

    loadStatistics()

    return () => {
      cancelled = true
    }

  }, [user.user_id, role])


  const groups = [
    {
      title: 'Land and Crop Records',
      paths: ['/farms', '/soil', '/history']
    },
    {
      title: 'Nutrient Management',
      paths: [
        '/applications',
        '/nutrients',
        '/removal',
        '/budget'
      ]
    },
    {
      title: 'Crop Rotation and Planning',
      paths: ['/rotation', '/scenarios']
    }
  ]


  return (

    <div className="space-y-8">

      <section className="rounded-3xl bg-[#143d2b] p-7 text-white md:p-9">

        <p className="mb-3 text-sm text-green-200">
          SoilMemory
        </p>

        <h1 className="text-3xl font-bold text-white">
          Welcome, {user.full_name}
        </h1>

        <p className="mt-3 max-w-2xl text-green-100">
          Review agricultural records, monitor nutrient
          balances and plan future crop rotations.
        </p>

      </section>

      {loading && (
        <p className="text-sm text-slate-500">
          Loading your statistics...
        </p>
      )}

      {error && (
        <div className="error">
          Unable to load dashboard statistics: {error}
        </div>
      )}

      {stats.length > 0 && (

        <section className="grid grid-cols-2 gap-4 xl:grid-cols-4">

          {stats.map(stat => (

            <div
              key={stat.label}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >

              <p className="text-sm text-slate-500">
                {stat.label}
              </p>

              <p className="mt-3 text-3xl font-bold text-green-900">
                {stat.value}
              </p>

            </div>

          ))}

        </section>

      )}

      {groups.map(group => {

        const visibleFeatures = features.filter(
          feature => group.paths.includes(feature.path)
        )

        if (!visibleFeatures.length) {
          return null
        }

        return (

          <section key={group.title}>

            <h2 className="mb-4 text-xl font-bold text-slate-800">
              {group.title}
            </h2>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">

              {visibleFeatures.map(feature => (

                <Link
                  key={feature.path}
                  to={feature.path}
                  className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:border-green-700 hover:shadow-md"
                >

                  <h3 className="text-lg font-bold text-green-900">
                    {feature.title}
                  </h3>

                  <p className="mb-5 mt-3 flex-1 text-sm leading-relaxed text-slate-500">
                    {feature.description}
                  </p>

                  <span className="text-sm font-semibold text-green-700">
                    Open feature →
                  </span>

                </Link>

              ))}

            </div>

          </section>

        )

      })}

    </div>

  )

}

function Application() {

  const [user, setUser] = useState(undefined)
  const [error, setError] = useState('')


  useEffect(() => {

    api('/api/auth/me/')
      .then(data => setUser(data.user))
      .catch(() => setUser(null))

    const unauthorized = () => setUser(null)

    window.addEventListener(
      'soilmemory:unauthorized',
      unauthorized
    )

    return () => window.removeEventListener(
      'soilmemory:unauthorized',
      unauthorized
    )

  }, [])


  async function logout() {

    try {

      await api('/api/auth/logout/', {
        method: 'POST'
      })

      setUser(null)

    } catch (err) {

      setError(err.message)

    }

  }


  if (user === undefined) {

    return (
      <div className="p-10 text-center">
        Loading SoilMemory...
      </div>
    )

  }


  if (!user) {

    return <Login onLogin={setUser} />

  }


  const canAccessFarms = [
    'farmer',
    'system_admin'
  ].includes(user.user_role)

  const canAccessSoil = [
    'farmer',
    'soil_lab_user',
    'system_admin'
  ].includes(user.user_role)

  const features = featureLinks.filter(feature => {

    if (feature.path === '/soil') {
      return canAccessSoil
    }

    if (feature.path === '/rotation') {
      return true
    }

    return canAccessFarms

  })


  return (

    <div className="min-h-screen md:grid md:grid-cols-[240px_1fr]">

      <aside className="bg-[#143d2b] p-5 text-white">

        <Link to="/" className="text-xl font-bold">
          SoilMemory
        </Link>

        <nav className="mt-8 flex flex-wrap gap-2 md:flex-col">

          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `rounded-lg px-4 py-3 text-sm ${isActive ? 'bg-white/20' : 'hover:bg-white/10'
              }`
            }
          >
            Dashboard
          </NavLink>

          {features.map(feature => (

            <NavLink
              key={feature.path}
              to={feature.path}
              className={({ isActive }) =>
                `rounded-lg px-4 py-3 text-sm ${isActive ? 'bg-white/20' : 'hover:bg-white/10'
                }`
              }
            >
              {feature.title}
            </NavLink>

          ))}

        </nav>

      </aside>

      <div className="min-w-0">

        <header className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4 md:px-8">

          <div>

            <p className="font-semibold">
              {user.full_name}
            </p>

            <p className="text-xs capitalize text-slate-500">
              {user.user_role.replaceAll('_', ' ')}
            </p>

          </div>

          <button
            className="btn-secondary"
            onClick={logout}
          >
            Sign out
          </button>

        </header>

        <main className="mx-auto max-w-7xl p-5 md:p-8">

          {error && <div className="error mb-4">{error}</div>}

          <Routes>

            <Route
              path="/"
              element={
                <Dashboard user={user} features={features} />
              }
            />

            <Route
              path="/farms"
              element={
                canAccessFarms
                  ? <Farms user={user} />
                  : <Navigate to="/rotation" replace />
              }
            />

            <Route
              path="/nutrients"
              element={
                canAccessFarms
                  ? <Nutrients />
                  : <Navigate to="/rotation" replace />
              }
            />

            <Route
              path="/rotation"
              element={<Rotation />}
            />

            <Route
              path="*"
              element={<Navigate to="/" replace />}
            />
            <Route
              path="/soil"
              element={
                canAccessSoil
                  ? <Soil user={user} />
                  : <Navigate to="/" replace />
              }
            />
            <Route
              path="/history"
              element={
                canAccessFarms
                  ? <CropHistory user={user} />
                  : <Navigate to="/" replace />
              }
            />
            <Route
              path="/applications"
              element={
                canAccessFarms
                  ? <Applications user={user} />
                  : <Navigate to="/" replace />
              }
            />
            <Route
              path="/removal"
              element={
                canAccessFarms
                  ? <NutrientRemoval user={user} />
                  : <Navigate to="/" replace />
              }
            />

            <Route
              path="/budget"
              element={
                canAccessFarms
                  ? <NutrientBudget user={user} />
                  : <Navigate to="/" replace />
              }
            />

            <Route
              path="/scenarios"
              element={
                canAccessFarms
                  ? <Scenarios user={user} />
                  : <Navigate to="/" replace />
              }
            />
          </Routes>

        </main>

      </div>

    </div>

  )

}


export default function App() {

  return (

    <BrowserRouter>
      <Application />
    </BrowserRouter>

  )

}