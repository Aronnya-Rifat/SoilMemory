import { useEffect, useState } from 'react'
import { api } from '../api'

const names = {
  N: 'Nitrogen',
  P: 'Phosphorus',
  K: 'Potassium'
}

function formatNumber(value) {

  if (value === null || value === undefined) {
    return 'Unknown'
  }

  return Number(value).toLocaleString(undefined, {
    maximumFractionDigits: 4
  })

}

function Balance({ value }) {

  if (value === null || value === undefined) {

    return <span className="text-slate-500">Unknown</span>

  }

  const number = Number(value)

  const color = number < 0
    ? 'text-red-700'
    : number > 0
      ? 'text-green-700'
      : 'text-slate-700'

  return (

    <span className={`font-semibold ${color}`}>

      {number > 0 ? '+' : ''}
      {formatNumber(value)} kg

    </span>

  )

}

export default function NutrientBudget({ user }) {

  const [plots, setPlots] = useState([])
  const [cycles, setCycles] = useState([])

  const [plotId, setPlotId] = useState('')
  const [cycleId, setCycleId] = useState('')

  const [result, setResult] = useState(null)
  const [comparison, setComparison] = useState([])

  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(false)
  const [revision, setRevision] = useState(0)

  const selectedPlot = plots.find(
    plot => String(plot.plot_id) === plotId
  )

  const canSave =
    user.user_role === 'farmer' &&
    selectedPlot?.plot_status === 'active' &&
    selectedPlot?.farm_status === 'active' &&
    result?.cycle?.cycle_status === 'completed' &&
    result?.status === 'complete'

  useEffect(() => {

    api('/api/crop-history/plots/')

      .then(data => {

        setPlots(data.plots)

        if (data.plots.length > 0) {

          setPlotId(
            String(data.plots[0].plot_id)
          )

        }

      })

      .catch(err => setError(err.message))

  }, [])

  useEffect(() => {

    setCycles([])
    setCycleId('')
    setResult(null)

    if (!plotId) return

    let ignore = false

    api(`/api/plots/${plotId}/crop-cycles/`)

      .then(data => {

        if (!ignore) {

          setCycles(data.cycles)

          if (data.cycles.length > 0) {

            setCycleId(
              String(data.cycles[0].cycle_id)
            )

          }

        }

      })

      .catch(err => {

        if (!ignore) {
          setError(err.message)
        }

      })

    return () => {
      ignore = true
    }

  }, [plotId])

  useEffect(() => {

    setResult(null)

    if (!cycleId) {
      setLoading(false)
      return
    }

    let ignore = false

    setLoading(true)

    api(`/api/crop-cycles/${cycleId}/nutrient-budget/`)

      .then(data => {

        if (!ignore) {
          setResult(data)
        }

      })

      .catch(err => {

        if (!ignore) {
          setError(err.message)
        }

      })

      .finally(() => {

        if (!ignore) {
          setLoading(false)
        }

      })

    return () => {
      ignore = true
    }

  }, [cycleId, revision])

  useEffect(() => {

    setComparison([])

    if (!plotId) return

    let ignore = false

    api(`/api/plots/${plotId}/nutrient-budgets/`)

      .then(data => {

        if (!ignore) {
          setComparison(data.comparison)
        }

      })

      .catch(err => {

        if (!ignore) {
          setError(err.message)
        }

      })

    return () => {
      ignore = true
    }

  }, [plotId, revision])

  async function saveBudget() {

    setBusy(true)
    setError('')
    setSuccess('')

    try {

      const data = await api(

        `/api/crop-cycles/${cycleId}/nutrient-budget/`,

        {
          method: 'POST'
        }

      )

      setSuccess(data.message)
      setRevision(previous => previous + 1)

    } catch (err) {

      setError(err.message)

    } finally {

      setBusy(false)

    }

  }

  return (

    <div className="space-y-6">

      <div>

        <h1>Nutrient Budget</h1>

        <p className="mt-2 text-slate-500">
          Compare recorded nutrient inputs against
          estimated harvest removal.
        </p>

      </div>

      {error && <div className="error">{error}</div>}

      {success && <div className="success">{success}</div>}

      <section className="card">

        <h2 className="mb-4">Select Crop Cycle</h2>

        <div className="grid gap-4 md:grid-cols-2">

          <label className="field">

            Plot

            <select
              className="control"
              value={plotId}
              disabled={busy}
              onChange={event => {

                setCycleId('')
                setPlotId(event.target.value)
                setSuccess('')

              }}
            >

              <option value="">Select plot</option>

              {plots.map(plot => (

                <option
                  key={plot.plot_id}
                  value={plot.plot_id}
                >

                  {plot.farm_name} — {plot.plot_code}

                </option>

              ))}

            </select>

          </label>

          <label className="field">

            Crop cycle

            <select
              className="control"
              value={cycleId}
              disabled={busy}
              onChange={event => {

                setCycleId(event.target.value)
                setSuccess('')

              }}
            >

              <option value="">Select crop cycle</option>

              {cycles.map(cycle => (

                <option
                  key={cycle.cycle_id}
                  value={cycle.cycle_id}
                >

                  {cycle.crop_name} —{' '}
                  {cycle.season_name || 'No season'}

                </option>

              ))}

            </select>

          </label>

        </div>

      </section>

      {loading && <p>Calculating nutrient budget...</p>}

      {result && (

        <>

          <section className="card">

            <h2>{result.cycle.crop_name}</h2>

            <p className="mt-2 text-slate-500">

              {result.cycle.season_name} ·{' '}
              {result.cycle.cycle_status}

            </p>

            {result.status !== 'complete' && (

              <p className="mt-4 text-sm text-amber-700">

                Some required nutrient input or removal data
                is missing. An incomplete budget cannot be saved.

              </p>

            )}

            {result.cycle.cycle_status !== 'completed' && (

              <p className="mt-4 text-sm text-amber-700">

                This calculation is provisional because
                the crop cycle is not completed.

              </p>

            )}

          </section>

          <div className="grid gap-4 md:grid-cols-3">

            {Object.entries(result.nutrients).map(
              ([code, nutrient]) => (

                <section className="card" key={code}>

                  <h2>{names[code]} ({code})</h2>

                  <div className="mt-5 text-3xl">

                    <Balance value={nutrient.net_balance_kg} />

                  </div>

                  <div className="mt-4 space-y-2 text-sm">

                    <p>

                      Input:{' '}
                      {formatNumber(nutrient.estimated_input_kg)} kg

                    </p>

                    <p>

                      Removal:{' '}
                      {formatNumber(nutrient.estimated_removal_kg)} kg

                    </p>

                    <p className="text-slate-500">

                      {nutrient.status.replaceAll('_', ' ')}

                    </p>

                  </div>

                </section>

              )
            )}

          </div>

          <section className="card">

            <h2 className="mb-4">Calculation Details</h2>

            <div className="overflow-x-auto">

              <table className="data-table">

                <thead>

                  <tr>

                    <th>Nutrient</th>
                    <th>Input (kg)</th>
                    <th>Removal (kg)</th>
                    <th>Net balance</th>
                    <th>Coefficient version</th>
                    <th>Source</th>

                  </tr>

                </thead>

                <tbody>

                  {Object.entries(result.nutrients).map(
                    ([code, nutrient]) => (

                      <tr key={code}>

                        <td>{names[code]}</td>

                        <td>
                          {formatNumber(nutrient.estimated_input_kg)}
                        </td>

                        <td>
                          {formatNumber(nutrient.estimated_removal_kg)}
                        </td>

                        <td>

                          <Balance value={nutrient.net_balance_kg} />

                        </td>

                        <td>
                          {nutrient.coefficient_version || '—'}
                        </td>

                        <td>
                          {nutrient.source_reference || '—'}
                        </td>

                      </tr>

                    )
                  )}

                </tbody>

              </table>

            </div>

            <p className="mt-4 text-sm text-slate-500">

              {result.note}

            </p>

            {canSave && (

              <button
                className="btn mt-5"
                disabled={busy || loading}
                onClick={saveBudget}
              >

                {busy ? 'Saving...' : 'Save nutrient budget'}

              </button>

            )}

          </section>

          <section className="card">

            <h2 className="mb-4">Saved Budget History</h2>

            {result.history.length === 0 ? (

              <p className="text-slate-500">
                No budget calculations have been saved.
              </p>

            ) : (

              <div className="overflow-x-auto">

                <table className="data-table">

                  <thead>

                    <tr>

                      <th>Calculation date</th>
                      <th>Nutrient</th>
                      <th>Input (kg)</th>
                      <th>Removal (kg)</th>
                      <th>Net balance</th>
                      <th>Coefficient version</th>

                    </tr>

                  </thead>

                  <tbody>

                    {result.history.map(record => (

                      <tr key={record.budget_id}>

                        <td>

                          {new Date(
                            record.calculation_date
                          ).toLocaleString()}

                        </td>

                        <td>{record.nutrient_code}</td>

                        <td>{record.estimated_input}</td>

                        <td>{record.estimated_removal}</td>

                        <td>

                          <Balance
                            value={record.net_estimated_balance}
                          />

                        </td>

                        <td>{record.coefficient_version}</td>

                      </tr>

                    ))}

                  </tbody>

                </table>

              </div>

            )}

          </section>

        </>

      )}

      <section className="card">

        <h2 className="mb-4">Seasonal Budget Comparison</h2>

        <p className="mb-4 text-sm text-slate-500">

          Latest saved budget for every crop cycle on this plot.

        </p>

        <div className="overflow-x-auto">

          <table className="data-table">

            <thead>

              <tr>

                <th>Crop</th>
                <th>Season</th>
                <th>N balance</th>
                <th>P balance</th>
                <th>K balance</th>
                <th>Last calculated</th>

              </tr>

            </thead>

            <tbody>

              {comparison.map(cycle => (

                <tr key={cycle.cycle_id}>

                  <td>{cycle.crop_name}</td>

                  <td>{cycle.season_name || '—'}</td>

                  <td>
                    <Balance value={cycle.nitrogen_balance} />
                  </td>

                  <td>
                    <Balance value={cycle.phosphorus_balance} />
                  </td>

                  <td>
                    <Balance value={cycle.potassium_balance} />
                  </td>

                  <td>

                    {cycle.calculation_date

                      ? new Date(
                          cycle.calculation_date
                        ).toLocaleDateString()

                      : 'Not saved'}

                  </td>

                </tr>

              ))}

            </tbody>

          </table>

          {comparison.length === 0 && (

            <p className="text-slate-500">

              No crop cycles available for comparison.

            </p>

          )}

        </div>

      </section>

    </div>

  )

}