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

import { api } from './api'

import Farms from './pages/Farms'
import Nutrients from './pages/Nutrients'
import Rotation from './pages/Rotation'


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
    path: '/nutrients',
    title: 'Nutrient Inputs',
    description: 'Calculate recorded nitrogen, phosphorus and potassium inputs.'
  },

  {
    path: '/rotation',
    title: 'Crop Rotation',
    description: 'Check proposed crop sequences against stored rules.'
  }

]


function Dashboard({ user, features }) {

  return (

    <div>

      <h1>Welcome, {user.full_name}</h1>

      <p className="mt-2 mb-8 text-slate-500">
        Manage your agricultural records.
      </p>

      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">

        {features.map(feature => (

          <Link
            key={feature.path}
            to={feature.path}
            className="card transition hover:border-green-700"
          >

            <h2 className="text-green-900">
              {feature.title}
            </h2>

            <p className="my-4 text-sm text-slate-500">
              {feature.description}
            </p>

            <span className="text-sm font-semibold text-green-800">
              Open feature →
            </span>

          </Link>

        ))}

      </div>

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


  const features = featureLinks.filter(feature =>

    canAccessFarms || feature.path === '/rotation'

  )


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
              `rounded-lg px-4 py-3 text-sm ${
                isActive ? 'bg-white/20' : 'hover:bg-white/10'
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
                `rounded-lg px-4 py-3 text-sm ${
                  isActive ? 'bg-white/20' : 'hover:bg-white/10'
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