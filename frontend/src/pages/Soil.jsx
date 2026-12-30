import { useEffect, useState } from 'react'
import { api } from '../api'


const emptySample = {
  sample_code: '',
  sampling_date: '',
  depth_cm: '',
  laboratory_name: ''
}

function emptyResult() {
  return {
    parameter_name: '',
    measured_value: '',
    unit: '',
    test_method: '',
    tested_at: ''
  }
}


export default function Soil({ user }) {

  const isLab = user.user_role === 'soil_lab_user'

  const [plots, setPlots] = useState([])
  const [samples, setSamples] = useState([])

  const [plotId, setPlotId] = useState('')
  const [sampleId, setSampleId] = useState('')

  const [sample, setSample] = useState(emptySample)
  const [results, setResults] = useState([emptyResult()])

  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)


  const selectedPlot = plots.find(
    p => String(p.plot_id) === plotId
  )

  const canCreate = selectedPlot?.status === 'active'
    && selectedPlot?.farm_status === 'active'


  useEffect(() => {

    api('/api/soil/plots/')
      .then(data => setPlots(data.plots))
      .catch(err => setError(err.message))

  }, [])


  useEffect(() => {

    setSamples([])
    setSampleId('')

    if (!plotId) return

    let active = true

    api(`/api/plots/${plotId}/soil-samples/`)
      .then(data => {
        if (active) setSamples(data.samples)
      })
      .catch(err => {
        if (active) setError(err.message)
      })

    return () => { active = false }

  }, [plotId])


  function updateSample(field, value) {

    setSample(previous => ({
      ...previous,
      [field]: value
    }))

  }


  function updateResult(index, field, value) {

    setResults(previous =>
      previous.map((result, i) =>
        i === index
          ? { ...result, [field]: value }
          : result
      )
    )

  }


  async function saveSample(event) {

    event.preventDefault()

    setSaving(true)
    setError('')
    setMessage('')

    try {

      const path = sampleId
        ? `/api/soil-samples/${sampleId}/results/`
        : `/api/plots/${plotId}/soil-samples/`

      const response = await api(path, {
        method: 'POST',
        body: sampleId
          ? { results }
          : { ...sample, results }
      })

      setMessage(response.message)
      setSample(emptySample)
      setResults([emptyResult()])
      setSampleId('')

      const history = await api(
        `/api/plots/${plotId}/soil-samples/`
      )

      setSamples(history.samples)

    } catch (err) {

      setError(err.message)

    } finally {

      setSaving(false)

    }

  }


  return (

    <div className="space-y-6">

      <div>
        <h1>Soil History</h1>
        <p className="mt-2 text-slate-500">
          View laboratory measurements and soil sampling records.
        </p>
      </div>

      {error && <div className="error">{error}</div>}

      {message && <div className="success">{message}</div>}


      {/* Plot selection */}

      <section className="card">

        <label className="field">

          Select plot

          <select
            className="control"
            value={plotId}
            disabled={saving}
            onChange={e => {
              setPlotId(e.target.value)
              setError('')
              setMessage('')
              setSample(emptySample)
              setResults([emptyResult()])
            }}
          >

            <option value="">Select a plot</option>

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

      </section>


      {/* Laboratory entry form */}

      {isLab && plotId && (

        <section className="card">

          <h2 className="mb-5">
            Register laboratory measurements
          </h2>

          <form
            onSubmit={saveSample}
            className="space-y-5"
          >

            <label className="field">

              Sample

              <select
                className="control"
                value={sampleId}
                disabled={saving}
                onChange={e => setSampleId(e.target.value)}
              >

                <option value="">Register new sample</option>

                {samples.map(item => (

                  <option
                    key={item.sample_id}
                    value={item.sample_id}
                  >
                    Add results to {item.sample_code}
                  </option>

                ))}

              </select>

            </label>


            {!sampleId && (

              <div className="grid gap-4 md:grid-cols-2">

                {[
                  ['Sample code', 'sample_code', 'text'],
                  ['Sampling date', 'sampling_date', 'date'],
                  ['Depth (cm)', 'depth_cm', 'number'],
                  ['Laboratory', 'laboratory_name', 'text']
                ].map(([label, field, type]) => (

                  <label key={field} className="field">

                    {label}

                    <input
                      className="control"
                      type={type}
                      step={type === 'number' ? '0.01' : undefined}
                      min={type === 'number' ? '0.01' : undefined}
                      value={sample[field]}
                      onChange={e =>
                        updateSample(field, e.target.value)
                      }
                      required
                    />

                  </label>

                ))}

              </div>

            )}


            <h2>Test results</h2>

            {results.map((result, index) => (

              <div
                key={index}
                className="space-y-3 rounded-xl border border-slate-200 p-4"
              >

                <div className="flex items-center justify-between">

                  <p className="font-semibold">
                    Measurement {index + 1}
                  </p>

                  {results.length > 1 && (

                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={saving}
                      onClick={() =>
                        setResults(previous =>
                          previous.filter((_, i) => i !== index)
                        )
                      }
                    >
                      Remove
                    </button>

                  )}

                </div>

                <div className="grid gap-4 md:grid-cols-3">

                  {[
                    ['Parameter', 'parameter_name', 'text', true],
                    ['Measured value', 'measured_value', 'number', true],
                    ['Unit', 'unit', 'text', true],
                    ['Test method', 'test_method', 'text', false],
                    ['Test date and time (BD)', 'tested_at', 'datetime-local', true]
                  ].map(([label, field, type, required]) => (

                    <label
                      key={field}
                      className="field"
                    >

                      {label}

                      <input
                        className="control"
                        type={type}
                        step={type === 'number' ? '0.0001' : undefined}
                        min={type === 'number' ? '0' : undefined}
                        required={required}
                        value={result[field]}
                        onChange={e =>
                          updateResult(index, field, e.target.value)
                        }
                      />

                    </label>

                  ))}

                </div>

              </div>

            ))}

            <div className="flex flex-wrap gap-3">

              <button
                type="button"
                className="btn-secondary"
                disabled={saving || results.length >= 20}
                onClick={() =>
                  setResults(previous => [
                    ...previous,
                    emptyResult()
                  ])
                }
              >
                Add measurement
              </button>

              <button
                className="btn"
                disabled={saving || (!sampleId && !canCreate)}
              >
                {saving ? 'Saving...' : 'Save results'}
              </button>

            </div>

            {!sampleId && !canCreate && (
              <p className="text-sm text-amber-700">
                New samples cannot be registered on inactive plots.
              </p>
            )}

          </form>

        </section>

      )}


      {/* Historical laboratory results */}

      {plotId && (

        <section className="space-y-4">

          <h2>Sample history</h2>

          {samples.length === 0 && (
            <div className="card text-slate-500">
              No soil samples recorded.
            </div>
          )}

          {samples.map(item => (

            <article
              key={item.sample_id}
              className="card"
            >

              <h2 className="text-green-900">
                {item.sample_code}
              </h2>

              <div className="my-4 grid gap-3 text-sm md:grid-cols-2">

                <p>Sampling date: {item.sampling_date}</p>
                <p>Depth: {item.depth_cm} cm</p>
                <p>Laboratory: {item.laboratory_name}</p>
                <p>Submitted by: {item.submitted_by_name}</p>

              </div>

              <div className="overflow-x-auto">

                <table className="data-table">

                  <thead>
                    <tr>
                      <th>Parameter</th>
                      <th>Value</th>
                      <th>Unit</th>
                      <th>Method</th>
                      <th>Tested at</th>
                    </tr>
                  </thead>

                  <tbody>

                    {item.results.map(result => (

                      <tr key={result.result_id}>

                        <td>{result.parameter_name}</td>
                        <td>{result.measured_value}</td>
                        <td>{result.unit}</td>
                        <td>{result.test_method || '—'}</td>

                        <td>
                          {new Date(result.tested_at)
                            .toLocaleString('en-GB', {
                              timeZone: 'Asia/Dhaka'
                            })}
                        </td>

                      </tr>

                    ))}

                  </tbody>

                </table>

              </div>

            </article>

          ))}

        </section>

      )}

    </div>

  )

}