import { useState, useEffect } from 'react'

import { api } from '../api'


export default function Rotation() {

  const [crops, setCrops] = useState([])

  const [sequence, setSequence] = useState(['', ''])

  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)


  useEffect(() => {

    api('/api/crops/')
      .then(data => setCrops(data.crops))
      .catch(err => setError(err.message))

  }, [])


  function updateCrop(index, value) {

    setSequence(current => current.map(
      (crop, position) => position === index ? value : crop
    ))

    setResult(null)

  }


  async function evaluate(event) {

    event.preventDefault()

    setError('')
    setLoading(true)
    setResult(null)

    try {

      const data = await api('/api/rotation/check/', {

        method: 'POST',

        body: {
          crop_ids: sequence.map(Number)
        }

      })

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

        <h1>Crop Rotation</h1>

        <p className="mt-2 text-slate-500">
          Evaluate consecutive crops against stored rotation rules.
        </p>

      </div>

      {error && <div className="error">{error}</div>}


      <section className="card">

        <form onSubmit={evaluate} className="space-y-4">

          <h2>Proposed crop sequence</h2>

          {sequence.map((cropId, index) => (

            <div
              key={index}
              className="flex items-end gap-3"
            >

              <label className="field flex-1">

                Crop {index + 1}

                <select
                  className="control"
                  value={cropId}
                  required
                  onChange={e => updateCrop(index, e.target.value)}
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

              {sequence.length > 2 && (

                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {

                    setSequence(current =>
                      current.filter((_, i) => i !== index)
                    )

                    setResult(null)

                  }}
                >

                  Remove

                </button>

              )}

            </div>

          ))}


          <div className="flex flex-wrap gap-3">

            <button
              type="button"
              className="btn-secondary"
              disabled={sequence.length >= 20}
              onClick={() => {
                setSequence(current => [...current, ''])
                setResult(null)
              }}
            >
              + Add crop
            </button>

            <button
              className="btn"
              disabled={
                loading || sequence.some(crop => !crop)
              }
            >

              {loading ? 'Evaluating...' : 'Evaluate rotation'}

            </button>

          </div>

        </form>

      </section>


      {result && (

        <>

          <section className="card">

            <h2 className="mb-4">Evaluation summary</h2>

            <p className="font-medium text-green-900">

              {result.crop_sequence.join(' → ')}

            </p>

            <div className="mt-5 grid grid-cols-3 gap-3">

              {[
                ['Recommendations', 'recommendation'],
                ['Warnings', 'warning'],
                ['Unknown', 'unknown']
              ].map(([label, key]) => (

                <div
                  key={key}
                  className="rounded-lg bg-slate-50 p-4"
                >

                  <p className="text-sm text-slate-500">
                    {label}
                  </p>

                  <p className="mt-2 text-2xl font-bold">
                    {result.summary[key]}
                  </p>

                </div>

              ))}

            </div>

          </section>


          <section className="space-y-4">

            {result.results.map((pair, index) => (

              <div key={index} className="card">

                <h2>

                  {pair.previous_crop} → {pair.next_crop}

                </h2>

                <span className={`mt-3 inline-block rounded-full px-3 py-1 text-sm font-semibold ${
                  pair.status === 'warning'
                    ? 'bg-amber-100 text-amber-800'
                    : pair.status === 'recommendation'
                      ? 'bg-green-100 text-green-800'
                      : 'bg-slate-100 text-slate-700'
                }`}>

                  {pair.status}

                </span>


                {pair.rules.length === 0 ? (

                  <p className="mt-4 text-sm text-slate-500">

                    No matching rule is stored for this crop pair.

                  </p>

                ) : (

                  pair.rules.map(rule => (

                    <div key={rule.rule_id} className="mt-4">

                      <p>{rule.rule_description}</p>

                      <p className="mt-2 text-sm text-slate-500">
                        Severity: {rule.severity}
                      </p>

                      <p className="text-sm text-slate-500">
                        Source: {rule.source_note || 'Not provided'}
                      </p>

                    </div>

                  ))

                )}

              </div>

            ))}

          </section>

          <p className="text-sm text-slate-500">

            Rule evaluations are based on stored data and do not
            guarantee agricultural suitability.

          </p>

        </>

      )}

    </div>

  )

}