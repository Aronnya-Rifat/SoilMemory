import { useEffect, useState } from 'react'
import { api } from '../api'

const names = {
  N: 'Nitrogen',
  P: 'Phosphorus',
  K: 'Potassium'
}

function emptyCrop() {

  return {
    crop_id: '',
    planned_season: '',
    planned_start: '',
    planned_end: '',
    harvest_kg: '',
    input_n: '',
    input_p: '',
    input_k: ''
  }

}

function amount(value) {

  if (value === null || value === undefined || value === '') {
    return 'Unknown'
  }

  return `${Number(value).toLocaleString(undefined, {
    maximumFractionDigits: 4
  })} kg`

}

function Balance({ value }) {

  if (value === null || value === undefined) {
    return <span className="text-slate-500">Unknown</span>
  }

  return (

    <span className={
      Number(value) < 0
        ? 'font-semibold text-red-700'
        : 'font-semibold text-green-700'
    }>

      {Number(value) > 0 ? '+' : ''}
      {amount(value)}

    </span>

  )

}

export default function Scenarios({ user }) {

  const [plots, setPlots] = useState([])
  const [crops, setCrops] = useState([])
  const [cycles, setCycles] = useState([])
  const [scenarios, setScenarios] = useState([])

  const [plotId, setPlotId] = useState('')
  const [scenarioId, setScenarioId] = useState('')

  const [name, setName] = useState('')
  const [baselineId, setBaselineId] = useState('')

  const [plans, setPlans] = useState([
    emptyCrop(),
    emptyCrop()
  ])

  const [report, setReport] = useState(null)

  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [busy, setBusy] = useState(false)
  const [revision, setRevision] = useState(0)

  const selectedPlot = plots.find(
    plot => String(plot.plot_id) === plotId
  )

  const canCreate =
    user.user_role === 'farmer' &&
    selectedPlot?.plot_status === 'active' &&
    selectedPlot?.farm_status === 'active'

  const metadata = report?.metadata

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

    setCycles([])
    setBaselineId('')
    setScenarioId('')
    setReport(null)

    if (!plotId) return

    let ignore = false

    api(`/api/plots/${plotId}/crop-cycles/`)

      .then(data => {

        if (!ignore) {
          setCycles(data.cycles)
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

    setScenarios([])

    if (!plotId) return

    let ignore = false

    api(`/api/plots/${plotId}/scenarios/`)

      .then(data => {

        if (!ignore) {
          setScenarios(data.scenarios)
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

  useEffect(() => {

    setReport(null)

    if (!scenarioId) return

    let ignore = false

    api(`/api/scenarios/${scenarioId}/`)

      .then(data => {

        if (!ignore) {
          setReport(data)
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

  }, [scenarioId])

  function updatePlan(index, field, value) {

    setPlans(previous =>

      previous.map((plan, position) =>

        position === index

          ? { ...plan, [field]: value }

          : plan

      )

    )

  }

  async function evaluateScenario(event) {

    event.preventDefault()

    setBusy(true)
    setError('')
    setSuccess('')

    try {

      const data = await api(

        `/api/plots/${plotId}/scenarios/`,

        {
          method: 'POST',

          body: {

            scenario_name: name,

            baseline_cycle_id: baselineId
              ? Number(baselineId)
              : null,

            crops: plans.map(plan => ({

              ...plan,

              crop_id: Number(plan.crop_id)

            }))

          }
        }

      )

      setSuccess(data.message)
      setScenarioId(String(data.scenario_id))
      setRevision(previous => previous + 1)

    } catch (err) {

      setError(err.message)

    } finally {

      setBusy(false)

    }

  }

  function downloadReport() {

    if (!report || !metadata) return

    const lines = [

      'SOILMEMORY SCENARIO REPORT',

      `Scenario: ${report.scenario.scenario_name}`,

      `Farm: ${report.scenario.farm_name}`,

      `Plot: ${report.scenario.plot_code}`,

      `Created: ${report.scenario.created_at}`,

      '',

      'RECORDED ROTATION',

      metadata.recorded_rotation.sequence.join(' -> '),

      '',

      'PROPOSED ROTATION',

      metadata.proposed_rotation.sequence.join(' -> '),

      '',

      'ROTATION FINDINGS'

    ]

    metadata.proposed_rotation.results.forEach(result => {

      lines.push(

        `${result.previous_crop} -> ${result.next_crop}: ${result.status}`

      )

      result.rules.forEach(rule => {

        lines.push(
          `  ${rule.severity}: ${rule.rule_description}`
        )

        lines.push(
          `  Source: ${rule.source_note || 'Not specified'}`
        )

      })

    })

    lines.push('', 'PLANNED CROP ASSUMPTIONS')

    metadata.plans.forEach(plan => {

      lines.push(

        '',

        `${plan.sequence_number}. ${plan.crop_name}`,

        `Season: ${plan.planned_season || 'Unknown'}`,

        `Start: ${plan.planned_start || 'Unknown'}`,

        `End: ${plan.planned_end || 'Unknown'}`,

        `Expected harvest: ${amount(plan.harvest_kg)}`

      )

      Object.keys(names).forEach(code => {

        const details = plan.removal_details[code]

        lines.push(

          `${code} input: ${amount(plan.inputs[code])}`,

          `${code} removal: ${amount(details.estimated_removal_kg)}`,

          `${code} coefficient: ${
            details.coefficient?.coefficient_value ?? 'Unknown'
          }`,

          `Coefficient source: ${
            details.coefficient?.source_reference || 'Unknown'
          }`,

          `Coefficient version: ${
            details.coefficient?.version_date || 'Unknown'
          }`

        )

      })

    })

    lines.push('', 'NUTRIENT BALANCE COMPARISON')

    Object.entries(metadata.projections).forEach(
      ([code, values]) => {

        lines.push(

          '',

          names[code],

          `Projected input: ${amount(values.estimated_input_kg)}`,

          `Projected removal: ${amount(values.estimated_removal_kg)}`,

          `Projected balance: ${amount(values.net_balance_kg)}`,

          `Baseline balance: ${amount(
            metadata.baseline?.budget.nutrients[code].net_balance_kg
          )}`

        )

      }
    )

    lines.push('', 'LIMITATIONS', metadata.note)

    const blob = new Blob(
      [lines.join('\n')],
      { type: 'text/plain;charset=utf-8' }
    )

    const url = URL.createObjectURL(blob)

    const anchor = document.createElement('a')

    anchor.href = url

    anchor.download =
      `SoilMemory_Scenario_${report.scenario.scenario_id}.txt`

    document.body.appendChild(anchor)

    anchor.click()

    anchor.remove()

    setTimeout(() => URL.revokeObjectURL(url), 1000)

  }

  return (

    <div className="space-y-6">

      <div>

        <h1>What-if Scenarios</h1>

        <p className="mt-2 text-slate-500">

          Compare alternative crop sequences without
          changing actual agricultural records.

        </p>

      </div>

      {error && <div className="error">{error}</div>}

      {success && <div className="success">{success}</div>}

      <section className="card">

        <label className="field">

          Select plot

          <select
            className="control"
            value={plotId}
            disabled={busy}
            onChange={event => {

              setPlotId(event.target.value)
              setScenarioId('')
              setBaselineId('')
              setReport(null)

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

      </section>

      <section className="card">

        <h2 className="mb-4">Recorded Crop History</h2>

        <div className="overflow-x-auto">

          <table className="data-table">

            <thead>

              <tr>

                <th>Crop</th>
                <th>Season</th>
                <th>Planting</th>
                <th>Harvest</th>
                <th>Status</th>

              </tr>

            </thead>

            <tbody>

              {cycles.map(cycle => (

                <tr key={cycle.cycle_id}>

                  <td>{cycle.crop_name}</td>

                  <td>{cycle.season_name || '—'}</td>

                  <td>{cycle.planting_date}</td>

                  <td>{cycle.harvest_date || '—'}</td>

                  <td>{cycle.cycle_status}</td>

                </tr>

              ))}

            </tbody>

          </table>

        </div>

      </section>

      {canCreate && (

        <section className="card">

          <h2 className="mb-5">Create Scenario</h2>

          <form
            className="space-y-5"
            onSubmit={evaluateScenario}
          >

            <div className="grid gap-4 md:grid-cols-2">

              <label className="field">

                Scenario name

                <input
                  className="control"
                  value={name}
                  onChange={event => setName(event.target.value)}
                  maxLength={150}
                  required
                />

              </label>

              <label className="field">

                Previous crop cycle / baseline

                <select
                  className="control"
                  value={baselineId}
                  onChange={event => setBaselineId(event.target.value)}
                >

                  <option value="">No baseline</option>

                  {cycles.filter(
                    cycle => cycle.cycle_status === 'completed'
                  ).map(cycle => (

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

            {plans.map((plan, index) => (

              <div
                key={index}
                className="rounded-xl border border-slate-200 p-4"
              >

                <div className="mb-4 flex items-center justify-between">

                  <h2>Planned Crop {index + 1}</h2>

                  {plans.length > 1 && (

                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => setPlans(previous =>
                        previous.filter((_, position) =>
                          position !== index
                        )
                      )}
                    >

                      Remove

                    </button>

                  )}

                </div>

                <div className="grid gap-4 md:grid-cols-2">

                  <label className="field">

                    Crop

                    <select
                      className="control"
                      value={plan.crop_id}
                      onChange={event =>
                        updatePlan(index, 'crop_id', event.target.value)
                      }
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

                    Planned season

                    <input
                      className="control"
                      value={plan.planned_season}
                      onChange={event =>
                        updatePlan(
                          index,
                          'planned_season',
                          event.target.value
                        )
                      }
                      maxLength={100}
                    />

                  </label>

                  {[
                    ['planned_start', 'Planned start'],
                    ['planned_end', 'Planned end']
                  ].map(([field, label]) => (

                    <label className="field" key={field}>

                      {label}

                      <input
                        className="control"
                        type="date"
                        value={plan[field]}
                        onChange={event =>
                          updatePlan(index, field, event.target.value)
                        }
                      />

                    </label>

                  ))}

                  {[
                    ['harvest_kg', 'Expected harvest (kg)'],
                    ['input_n', 'Expected nitrogen input (kg)'],
                    ['input_p', 'Expected phosphorus input (kg)'],
                    ['input_k', 'Expected potassium input (kg)']
                  ].map(([field, label]) => (

                    <label className="field" key={field}>

                      {label}

                      <input
                        className="control"
                        type="number"
                        min="0"
                        step="0.0001"
                        value={plan[field]}
                        placeholder="Optional"
                        onChange={event =>
                          updatePlan(index, field, event.target.value)
                        }
                      />

                    </label>

                  ))}

                </div>

              </div>

            ))}

            <p className="text-sm text-slate-500">

              Enter total elemental nutrient inputs for the
              entire plot. Leave unknown assumptions blank.

            </p>

            <div className="flex flex-wrap gap-3">

              <button
                type="button"
                className="btn-secondary"
                disabled={plans.length >= 10 || busy}
                onClick={() =>
                  setPlans(previous => [...previous, emptyCrop()])
                }
              >

                Add crop

              </button>

              <button className="btn" disabled={busy}>

                {busy ? 'Evaluating...' : 'Evaluate and save scenario'}

              </button>

            </div>

          </form>

        </section>

      )}

      <section className="card">

        <h2 className="mb-4">Saved Scenarios</h2>

        {scenarios.length === 0 && (

          <p className="text-slate-500">
            No scenarios recorded for this plot.
          </p>

        )}

        <div className="overflow-x-auto">

          <table className="data-table">

            <thead>

              <tr>

                <th>Scenario</th>
                <th>Date</th>
                <th>Status</th>
                <th>Action</th>

              </tr>

            </thead>

            <tbody>

              {scenarios.map(scenario => (

                <tr key={scenario.scenario_id}>

                  <td>{scenario.scenario_name}</td>

                  <td>

                    {new Date(
                      scenario.created_at
                    ).toLocaleDateString()}

                  </td>

                  <td>{scenario.status}</td>

                  <td>

                    <button
                      className="btn-secondary"
                      onClick={() =>
                        setScenarioId(String(scenario.scenario_id))
                      }
                    >

                      View report

                    </button>

                  </td>

                </tr>

              ))}

            </tbody>

          </table>

        </div>

      </section>

      {report && (

        <section className="card space-y-5">

          <div className="flex flex-wrap items-center justify-between gap-3">

            <h2>{report.scenario.scenario_name}</h2>

            {metadata && (

              <button
                className="btn-secondary"
                onClick={downloadReport}
              >

                Download report

              </button>

            )}

          </div>

          <p className="text-sm text-slate-500">

            {report.scenario.farm_name} —{' '}
            {report.scenario.plot_code}

          </p>

          <h2>Planned Crop Sequence</h2>

          <div className="flex flex-wrap gap-2">

            {report.crops.map(crop => (

              <span
                key={crop.scenario_crop_id}
                className="rounded-lg bg-green-50 px-3 py-2 text-green-900"
              >

                {crop.sequence_number}. {crop.crop_name}

              </span>

            ))}

          </div>

          {!metadata && (

            <>

              {report.results.length === 0 && (

                <p>This saved draft has not been evaluated.</p>

              )}

              {report.results.map(result => (

                <div key={result.scenario_result_id}>

                  <p>{result.warnings_summary}</p>
                  <p>{result.assumptions_note}</p>

                  {result.nutrient_code && (

                    <p>

                      {result.nutrient_code}:{' '}

                      <Balance value={result.net_estimated_balance} />

                    </p>

                  )}

                </div>

              ))}

            </>

          )}

          {metadata && (

            <>

              <h2>Rotation Comparison</h2>

              <p>

                <strong>Recorded sequence:</strong>{' '}

                {metadata.recorded_rotation.sequence.join(' → ')
                  || 'No completed crop history'}

              </p>

              <p>

                <strong>Proposed sequence:</strong>{' '}

                {metadata.proposed_rotation.sequence.join(' → ')}

              </p>

              <div className="grid gap-3 md:grid-cols-3">

                {[
                  ['recommendation', 'Recommendations'],
                  ['warning', 'Warnings'],
                  ['unknown', 'Unknown transitions']
                ].map(([key, label]) => (

                  <div
                    key={key}
                    className="rounded-lg border p-4"
                  >

                    <p className="text-sm text-slate-500">{label}</p>

                    <p className="mt-2 text-2xl font-semibold">

                      {metadata.proposed_rotation.summary[key]}

                    </p>

                    <p className="text-xs text-slate-500">

                      Recorded sequence:{' '}
                      {metadata.recorded_rotation.summary[key]}

                    </p>

                  </div>

                ))}

              </div>

              <h2>Rotation Findings</h2>

              {metadata.proposed_rotation.results.map(
                (result, index) => (

                  <div
                    key={index}
                    className="rounded-lg border p-4"
                  >

                    <p className="font-semibold">

                      {result.previous_crop} → {result.next_crop}

                    </p>

                    <p className={
                      result.status === 'warning'
                        ? 'mt-2 text-amber-700'
                        : 'mt-2 text-slate-600'
                    }>

                      {result.status}

                    </p>

                    {result.rules.map(rule => (

                      <div
                        key={rule.rule_id}
                        className="mt-3 text-sm"
                      >

                        <p>{rule.rule_description}</p>

                        <p className="text-slate-500">

                          Severity: {rule.severity}

                        </p>

                        <p className="text-slate-500">

                          Source: {rule.source_note || 'Not specified'}

                        </p>

                      </div>

                    ))}

                  </div>

                )
              )}

              <h2>Projected Nutrient Balance</h2>

              {metadata.baseline && (

                <p className="text-sm text-slate-500">

                  Baseline: {metadata.baseline.cycle.crop_name}
                  {' — '}
                  {metadata.baseline.cycle.season_name}

                </p>

              )}

              <div className="overflow-x-auto">

                <table className="data-table">

                  <thead>

                    <tr>

                      <th>Nutrient</th>
                      <th>Projected input</th>
                      <th>Projected removal</th>
                      <th>Projected balance</th>
                      <th>Baseline balance</th>

                    </tr>

                  </thead>

                  <tbody>

                    {Object.entries(metadata.projections).map(
                      ([code, values]) => (

                        <tr key={code}>

                          <td>{names[code]}</td>

                          <td>{amount(values.estimated_input_kg)}</td>

                          <td>{amount(values.estimated_removal_kg)}</td>

                          <td>

                            <Balance value={values.net_balance_kg} />

                          </td>

                          <td>

                            <Balance value={
                              metadata.baseline?.budget
                                .nutrients[code].net_balance_kg
                            } />

                          </td>

                        </tr>

                      )
                    )}

                  </tbody>

                </table>

              </div>

              <h2>Evaluation Assumptions</h2>

              {metadata.plans.map(plan => (

                <div
                  key={plan.sequence_number}
                  className="rounded-lg border p-4"
                >

                  <p className="font-semibold">

                    {plan.sequence_number}. {plan.crop_name}

                  </p>

                  <p className="mt-2 text-sm">

                    Expected harvest: {amount(plan.harvest_kg)}

                  </p>

                  <div className="mt-3 overflow-x-auto">

                    <table className="data-table">

                      <thead>

                        <tr>

                          <th>Nutrient</th>
                          <th>Input assumption</th>
                          <th>Coefficient</th>
                          <th>Version</th>
                          <th>Source</th>

                        </tr>

                      </thead>

                      <tbody>

                        {Object.keys(names).map(code => {

                          const coefficient =
                            plan.removal_details[code].coefficient

                          return (

                            <tr key={code}>

                              <td>{code}</td>

                              <td>{amount(plan.inputs[code])}</td>

                              <td>
                                {coefficient?.coefficient_value ?? 'Unknown'}
                              </td>

                              <td>{coefficient?.version_date || '—'}</td>

                              <td>{coefficient?.source_reference || '—'}</td>

                            </tr>

                          )

                        })}

                      </tbody>

                    </table>

                  </div>

                </div>

              ))}

              <p className="text-sm text-slate-500">

                {metadata.note}

              </p>

            </>

          )}

        </section>

      )}

    </div>

  )

}