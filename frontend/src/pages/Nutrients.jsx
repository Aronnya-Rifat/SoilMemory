import { useState, useEffect } from 'react'

import { api } from '../api'


function amount(value) {

  if (value === null || value === undefined) {
    return 'Unknown'
  }

  return Number(value).toLocaleString(undefined, {
    maximumFractionDigits: 4
  })

}


export default function Nutrients() {

  const [farms, setFarms] = useState([])
  const [plots, setPlots] = useState([])
  const [cycles, setCycles] = useState([])

  const [farmId, setFarmId] = useState('')
  const [plotId, setPlotId] = useState('')
  const [cycleId, setCycleId] = useState('')

  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)


  useEffect(() => {

    api('/api/farms/')
      .then(data => {
        setFarms(data.farms)
      })
      .catch(err => setError(err.message))

  }, [])


  useEffect(() => {

    setPlots([])
    setPlotId('')
    setCycles([])
    setCycleId('')
    setResult(null)

    if (!farmId) return

    let active = true

    api(`/api/farms/${farmId}/plots/`)
      .then(data => {
        if (active) setPlots(data.plots)
      })
      .catch(err => {
        if (active) setError(err.message)
      })

    return () => { active = false }

  }, [farmId])


  useEffect(() => {

    setCycles([])
    setCycleId('')
    setResult(null)

    if (!plotId) return

    let active = true

    api(`/api/plots/${plotId}/crop-cycles/`)
      .then(data => {
        if (active) setCycles(data.cycles)
      })
      .catch(err => {
        if (active) setError(err.message)
      })

    return () => { active = false }

  }, [plotId])


  async function calculate() {

    setLoading(true)
    setError('')
    setResult(null)

    try {

      const data = await api(
        `/api/crop-cycles/${cycleId}/nutrient-inputs/`
      )

      setResult(data)

    } catch (err) {

      setError(err.message)

    } finally {

      setLoading(false)

    }

  }


  return (

    <div className="space-y-6">

      <div>

        <h1>Nutrient Inputs</h1>

        <p className="mt-2 text-slate-500">
          Calculate estimated N, P and K inputs for a crop cycle.
        </p>

      </div>

      {error && <div className="error">{error}</div>}


      <section className="card">

        <div className="grid gap-4 md:grid-cols-3">

          <label className="field">

            Farm

            <select
              className="control"
              value={farmId}
              onChange={e => setFarmId(e.target.value)}
            >

              <option value="">Select farm</option>

              {farms.map(farm => (

                <option key={farm.farm_id} value={farm.farm_id}>
                  {farm.farm_name}
                </option>

              ))}

            </select>

          </label>

          <label className="field">

            Plot

            <select
              className="control"
              disabled={!farmId}
              value={plotId}
              onChange={e => setPlotId(e.target.value)}
            >

              <option value="">Select plot</option>

              {plots.map(plot => (

                <option key={plot.plot_id} value={plot.plot_id}>
                  {plot.plot_code}
                </option>

              ))}

            </select>

          </label>

          <label className="field">

            Crop cycle

            <select
              className="control"
              disabled={!plotId}
              value={cycleId}
              onChange={e => {
                setCycleId(e.target.value)
                setResult(null)
              }}
            >

              <option value="">Select cycle</option>

              {cycles.map(cycle => (

                <option
                  key={cycle.cycle_id}
                  value={cycle.cycle_id}
                >
                  {cycle.crop_name} — {cycle.season_name}
                </option>

              ))}

            </select>

          </label>

        </div>

        <button
          className="btn mt-5"
          onClick={calculate}
          disabled={!cycleId || loading}
        >

          {loading ? 'Calculating...' : 'Calculate nutrient inputs'}

        </button>

      </section>


      {result && (

        <>

          <div className="grid gap-4 md:grid-cols-3">

            {[
              ['Nitrogen', 'nitrogen'],
              ['Phosphorus', 'phosphorus'],
              ['Potassium', 'potassium']
            ].map(([label, key]) => (

              <div key={key} className="card">

                <p className="text-sm text-slate-500">

                  {label}

                </p>

                <p className="mt-3 text-3xl font-bold text-green-900">

                  {amount(result.totals_kg[key])}

                  {result.totals_kg[key] !== null && (
                    <span className="ml-2 text-base">kg</span>
                  )}

                </p>

              </div>

            ))}

          </div>


          {result.status === 'incomplete' && (

            <p className="rounded-lg bg-amber-50 p-4 text-sm text-amber-900">

              Incomplete data: some applications, nutrient values
              or compatible measurement units are missing.

            </p>

          )}


          <section className="card">

            <h2 className="mb-4">Calculation breakdown</h2>

            <div className="overflow-x-auto">

              <table className="data-table">

                <thead>

                  <tr>

                    <th>Product</th>
                    <th>Date</th>
                    <th>Applied quantity</th>
                    <th>N %</th>
                    <th>P %</th>
                    <th>K %</th>
                    <th>N (kg)</th>
                    <th>P (kg)</th>
                    <th>K (kg)</th>

                  </tr>

                </thead>

                <tbody>

                  {result.applications.map(item => (

                    <tr key={item.application_id}>

                      <td>{item.product_name}</td>
                      <td>{item.application_date}</td>

                      <td>
                        {amount(item.applied_quantity)}
                        {' '}
                        {item.quantity_unit}
                      </td>

                      <td>{amount(item.nitrogen_pct)}</td>
                      <td>{amount(item.phosphorus_pct)}</td>
                      <td>{amount(item.potassium_pct)}</td>
                      <td>{amount(item.nitrogen_kg)}</td>
                      <td>{amount(item.phosphorus_kg)}</td>
                      <td>{amount(item.potassium_kg)}</td>

                    </tr>

                  ))}

                </tbody>

              </table>

            </div>

            <p className="mt-5 text-sm text-slate-500">

              Formula: Applied quantity in kg × nutrient percentage ÷ 100.

              Results are estimates based on recorded inputs, not measured
              soil nutrient levels.

            </p>

          </section>

        </>

      )}

    </div>

  )

}