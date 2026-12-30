import { useState, useEffect } from 'react'
import { api } from '../api'

const nutrients = {
  N: 'Nitrogen',
  P: 'Phosphorus',
  K: 'Potassium'
}

const emptyForm = {

  crop_id: '',
  nutrient_code: 'N',
  coefficient_value: '',
  source_reference: '',
  version_date: ''

}

function formatNumber(value) {

  if (value === null || value === undefined) {
    return 'Unknown'
  }

  return Number(value).toLocaleString(undefined, {
    maximumFractionDigits: 6
  })

}

export default function NutrientRemoval({ user }) {

  const [plots, setPlots] = useState([])
  const [cycles, setCycles] = useState([])
  const [crops, setCrops] = useState([])
  const [coefficients, setCoefficients] = useState([])

  const [plotId, setPlotId] = useState('')
  const [cycleId, setCycleId] = useState('')

  const [result, setResult] = useState(null)

  const [form, setForm] = useState(emptyForm)

  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(false)
  const [revision, setRevision] = useState(0)

  const isAdmin = user.user_role === 'system_admin'

  useEffect(() => {

    Promise.all([
      api('/api/crop-history/plots/'),
      api('/api/crops/')
    ])

      .then(([plotData, cropData]) => {

        setPlots(plotData.plots)
        setCrops(cropData.crops)

        if (plotData.plots.length > 0) {

          setPlotId(
            String(plotData.plots[0].plot_id)
          )

        }

      })

      .catch(err => setError(err.message))

  }, [])

  useEffect(() => {

    let ignore = false

    api('/api/nutrient-removal/coefficients/')

      .then(data => {

        if (!ignore) {
          setCoefficients(data.coefficients)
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

  }, [revision])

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

    api(`/api/crop-cycles/${cycleId}/nutrient-removal/`)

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

  function updateForm(event) {

    const { name, value } = event.target

    setForm(previous => ({
      ...previous,
      [name]: value
    }))

  }

  async function registerCoefficient(event) {

    event.preventDefault()

    setBusy(true)
    setError('')
    setSuccess('')

    try {

      const data = await api(
        '/api/nutrient-removal/coefficients/',
        {
          method: 'POST',

          body: {
            ...form,
            crop_id: Number(form.crop_id)
          }
        }
      )

      setForm(emptyForm)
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

        <h1>Nutrient Removal</h1>

        <p className="mt-2 text-slate-500">
          Estimate nutrients removed through crop harvests.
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
              onChange={event => {

                setCycleId('')
                setPlotId(event.target.value)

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
              onChange={event => setCycleId(event.target.value)}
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

      {loading && <p>Calculating nutrient removal...</p>}

      {result && (

        <>

          <section className="card">

            <h2>{result.cycle.crop_name}</h2>

            <p className="mt-2 text-slate-500">
              {result.cycle.season_name} ·{' '}
              {result.cycle.cycle_status}
            </p>

            <p className="mt-5 text-sm text-slate-500">

              Total recorded harvest

            </p>

            <p className="text-3xl font-bold text-green-900">

              {result.total_harvest_kg === null
                ? 'Unknown'
                : `${formatNumber(result.total_harvest_kg)} kg`}

            </p>

            {result.cycle.cycle_status !== 'completed' && (

              <p className="mt-3 text-sm text-amber-700">
                This cycle is not completed. Results reflect
                recorded harvests only.
              </p>

            )}

            {result.status === 'incomplete' && (

              <p className="mt-3 text-sm text-amber-700">
                Some required data is missing or unsupported.
                Unknown values are not treated as zero.
              </p>

            )}

          </section>

          <div className="grid gap-4 md:grid-cols-3">

            {Object.entries(nutrients).map(([code, name]) => (

              <section className="card" key={code}>

                <p className="text-sm text-slate-500">
                  {name} ({code})
                </p>

                <p className="mt-3 text-3xl font-bold text-green-900">

                  {result.nutrients[code].estimated_removal_kg === null
                    ? 'Unknown'
                    : `${formatNumber(
                        result.nutrients[code].estimated_removal_kg
                      )} kg`}

                </p>

                <p className="mt-3 text-sm text-slate-500">
                  {result.nutrients[code].status.replaceAll('_', ' ')}
                </p>

              </section>

            ))}

          </div>

          <section className="card">

            <h2 className="mb-4">Harvest Records</h2>

            {result.harvests.length === 0 ? (

              <p className="text-slate-500">
                No harvested quantities recorded.
              </p>

            ) : (

              <div className="overflow-x-auto">

                <table className="data-table">

                  <thead>

                    <tr>

                      <th>Harvest date</th>
                      <th>Quantity</th>
                      <th>Unit</th>
                      <th>Quantity in kg</th>

                    </tr>

                  </thead>

                  <tbody>

                    {result.harvests.map(harvest => (

                      <tr key={harvest.harvest_id}>

                        <td>{harvest.harvest_date}</td>

                        <td>{harvest.harvested_quantity}</td>

                        <td>{harvest.quantity_unit}</td>

                        <td>{formatNumber(harvest.quantity_kg)}</td>

                      </tr>

                    ))}

                  </tbody>

                </table>

              </div>

            )}

          </section>

          <section className="card">

            <h2 className="mb-4">Calculation Details</h2>

            <div className="overflow-x-auto">

              <table className="data-table">

                <thead>

                  <tr>
                    <th>Nutrient</th>
                    <th>Coefficient</th>
                    <th>Unit</th>
                    <th>Version</th>
                    <th>Source</th>
                    <th>Removal (kg)</th>
                  </tr>

                </thead>

                <tbody>

                  {Object.entries(result.nutrients).map(
                    ([code, nutrient]) => (

                      <tr key={code}>

                        <td>{nutrients[code]}</td>

                        <td>
                          {formatNumber(nutrient.coefficient_value)}
                        </td>

                        <td>{nutrient.unit_basis || '—'}</td>

                        <td>{nutrient.version_date || '—'}</td>

                        <td>{nutrient.source_reference || '—'}</td>

                        <td>
                          {formatNumber(nutrient.estimated_removal_kg)}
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

          </section>

        </>

      )}

      {isAdmin && (

        <section className="card">

          <h2 className="mb-5">Register Coefficient Version</h2>

          <form
            className="grid gap-4 md:grid-cols-2"
            onSubmit={registerCoefficient}
          >

            <label className="field">

              Crop

              <select
                className="control"
                name="crop_id"
                value={form.crop_id}
                onChange={updateForm}
                required
              >

                <option value="">Select crop</option>

                {crops.map(crop => (

                  <option
                    key={crop.crop_id}
                    value={crop.crop_id}
                  >

                    {crop.crop_name}

                  </option>

                ))}

              </select>

            </label>

            <label className="field">

              Nutrient

              <select
                className="control"
                name="nutrient_code"
                value={form.nutrient_code}
                onChange={updateForm}
              >

                <option value="N">Nitrogen (N)</option>
                <option value="P">Phosphorus (P)</option>
                <option value="K">Potassium (K)</option>

              </select>

            </label>

            <label className="field">

              Coefficient (kg/kg)

              <input
                className="control"
                type="number"
                min="0"
                max="1"
                step="0.000001"
                name="coefficient_value"
                value={form.coefficient_value}
                onChange={updateForm}
                required
              />

            </label>

            <label className="field">

              Version date

              <input
                className="control"
                type="date"
                name="version_date"
                value={form.version_date}
                onChange={updateForm}
                required
              />

            </label>

            <label className="field md:col-span-2">

              Source reference

              <textarea
                className="control"
                name="source_reference"
                value={form.source_reference}
                onChange={updateForm}
                rows={3}
                maxLength={1000}
                required
              />

            </label>

            <div>

              <button className="btn" disabled={busy}>
                Register coefficient
              </button>

            </div>

          </form>

        </section>

      )}

      <section className="card">

        <h2 className="mb-4">Coefficient Catalogue</h2>

        <div className="overflow-x-auto">

          <table className="data-table">

            <thead>

              <tr>

                <th>Crop</th>
                <th>Nutrient</th>
                <th>Coefficient</th>
                <th>Unit</th>
                <th>Version date</th>
                <th>Source</th>

              </tr>

            </thead>

            <tbody>

              {coefficients.map(coefficient => (

                <tr key={coefficient.coefficient_id}>

                  <td>{coefficient.crop_name}</td>

                  <td>{coefficient.nutrient_code}</td>

                  <td>{coefficient.coefficient_value}</td>

                  <td>{coefficient.unit_basis}</td>

                  <td>{coefficient.version_date}</td>

                  <td>{coefficient.source_reference}</td>

                </tr>

              ))}

            </tbody>

          </table>

        </div>

      </section>

    </div>

  )

}