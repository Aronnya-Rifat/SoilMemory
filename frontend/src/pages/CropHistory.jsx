import { useEffect, useState } from 'react'
import { api } from '../api'

const emptyCycle = {
  crop_id: '',
  season_name: '',
  planting_date: '',
  cycle_status: 'planned'
}

const emptyHarvest = {
  harvested_quantity: '',
  quantity_unit: 'kg',
  harvest_date: ''
}

export default function CropHistory({ user }) {

  const [plots, setPlots] = useState([])
  const [crops, setCrops] = useState([])

  const [plotId, setPlotId] = useState('')
  const [cycleId, setCycleId] = useState('')

  const [history, setHistory] = useState(null)

  const [cycleForm, setCycleForm] = useState(emptyCycle)
  const [harvestForm, setHarvestForm] = useState(emptyHarvest)

  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(false)
  const [revision, setRevision] = useState(0)

  const cycles = history?.cycles || []

  const selectedPlot = plots.find(
    plot => String(plot.plot_id) === plotId
  )

  const selectedCycle = cycles.find(
    cycle => String(cycle.cycle_id) === cycleId
  )

  const canEdit =
    user.user_role === 'farmer' &&
    selectedPlot?.plot_status === 'active' &&
    selectedPlot?.farm_status === 'active'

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

    if (!plotId) {
      setHistory(null)
      return
    }

    let ignore = false

    setLoading(true)
    setHistory(null)

    api(`/api/plots/${plotId}/crop-history/`)

      .then(data => {

        if (!ignore) {
          setHistory(data)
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

  }, [plotId, revision])

  function updateCycle(event) {

    setCycleForm(previous => ({
      ...previous,
      [event.target.name]: event.target.value
    }))

  }

  function updateHarvest(event) {

    setHarvestForm(previous => ({
      ...previous,
      [event.target.name]: event.target.value
    }))

  }

  async function submit(path, body, onSuccess) {

    setError('')
    setSuccess('')
    setBusy(true)

    try {

      const result = await api(path, {
        method: 'POST',
        body
      })

      setSuccess(result.message)

      if (onSuccess) {
        onSuccess(result)
      }

      setRevision(previous => previous + 1)

    } catch (err) {

      setError(err.message)

    } finally {

      setBusy(false)

    }

  }

  function createCycle(event) {

    event.preventDefault()

    submit(
      `/api/plots/${plotId}/crop-history/`,
      {
        ...cycleForm,
        crop_id: Number(cycleForm.crop_id)
      },
      result => {
        setCycleForm(emptyCycle)
        setCycleId(String(result.cycle.cycle_id))
      }
    )

  }

  function createHarvest(event) {

    event.preventDefault()

    submit(
      `/api/crop-cycles/${cycleId}/harvests/`,
      harvestForm,
      () => setHarvestForm(emptyHarvest)
    )

  }

  function changeStatus(status) {

    if (
      !window.confirm(`Change crop cycle status to ${status}?`)
    ) {
      return
    }

    submit(
      `/api/crop-cycles/${cycleId}/status/`,
      { cycle_status: status }
    )

  }

  return (

    <div className="space-y-6">

      <div>

        <h1>Crop & Harvest History</h1>

        <p className="mt-2 text-slate-500">
          Track crop seasons, planting dates and harvested quantities.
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
              setCycleId('')
              setHarvestForm(emptyHarvest)
              setError('')
              setSuccess('')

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

        {selectedPlot && !canEdit && (

          <p className="mt-3 text-sm text-slate-500">
            This plot is available in read-only mode.
          </p>

        )}

      </section>

      {canEdit && (

        <section className="card">

          <h2 className="mb-5">Register Crop Cycle</h2>

          <form
            onSubmit={createCycle}
            className="grid gap-4 md:grid-cols-2"
          >

            <label className="field">

              Crop

              <select
                className="control"
                name="crop_id"
                value={cycleForm.crop_id}
                onChange={updateCycle}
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

              Season

              <input
                className="control"
                name="season_name"
                value={cycleForm.season_name}
                onChange={updateCycle}
                placeholder="e.g. Rabi 2026"
                maxLength={100}
              />

            </label>

            <label className="field">

              Planting date

              <input
                className="control"
                type="date"
                name="planting_date"
                value={cycleForm.planting_date}
                onChange={updateCycle}
                required
              />

            </label>

            <label className="field">

              Status

              <select
                className="control"
                name="cycle_status"
                value={cycleForm.cycle_status}
                onChange={updateCycle}
              >

                <option value="planned">Planned</option>
                <option value="active">Active</option>

              </select>

            </label>

            <div>

              <button
                className="btn"
                disabled={busy || loading}
              >
                Register cycle
              </button>

            </div>

          </form>

        </section>

      )}

      <section className="card">

        <h2 className="mb-4">Crop Cycle History</h2>

        {loading ? (

          <p>Loading crop history...</p>

        ) : cycles.length === 0 ? (

          <p className="text-slate-500">
            No crop cycles recorded.
          </p>

        ) : (

          <div className="overflow-x-auto">

            <table className="data-table">

              <thead>

                <tr>
                  <th>Crop</th>
                  <th>Season</th>
                  <th>Planting</th>
                  <th>Last harvest</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>

              </thead>

              <tbody>

                {cycles.map(cycle => (

                  <tr key={cycle.cycle_id}>

                    <td>{cycle.crop_name}</td>

                    <td>{cycle.season_name || '—'}</td>

                    <td>{cycle.planting_date}</td>

                    <td>{cycle.harvest_date || '—'}</td>

                    <td className="capitalize">
                      {cycle.cycle_status}
                    </td>

                    <td>

                      <button
                        className="btn-secondary"
                        disabled={busy}
                        onClick={() => {

                          setCycleId(String(cycle.cycle_id))
                          setHarvestForm(emptyHarvest)

                        }}
                      >

                        {cycleId === String(cycle.cycle_id)
                          ? 'Selected'
                          : 'View'}

                      </button>

                    </td>

                  </tr>

                ))}

              </tbody>

            </table>

          </div>

        )}

      </section>

      {selectedCycle && (

        <section className="card space-y-5">

          <div>

            <h2>{selectedCycle.crop_name}</h2>

            <p className="mt-2 text-sm text-slate-500">

              Cycle #{selectedCycle.cycle_id} ·{' '}
              {selectedCycle.season_name || 'No season'} ·{' '}
              {selectedCycle.cycle_status}

            </p>

          </div>

          {canEdit && (

            <div className="flex flex-wrap gap-3">

              {selectedCycle.cycle_status === 'planned' && (

                <button
                  className="btn"
                  disabled={busy}
                  onClick={() => changeStatus('active')}
                >
                  Start cycle
                </button>

              )}

              {selectedCycle.cycle_status === 'active' && (

                <button
                  className="btn"
                  disabled={
                    busy ||
                    selectedCycle.harvests.length === 0
                  }
                  onClick={() => changeStatus('completed')}
                >
                  Complete cycle
                </button>

              )}

              {['planned', 'active'].includes(
                selectedCycle.cycle_status
              ) && (

                <button
                  className="btn-secondary"
                  disabled={busy}
                  onClick={() => changeStatus('cancelled')}
                >
                  Cancel cycle
                </button>

              )}

            </div>

          )}

          <h2>Harvest Records</h2>

          {selectedCycle.harvests.length === 0 ? (

            <p className="text-slate-500">
              No harvest quantities recorded.
            </p>

          ) : (

            <div className="overflow-x-auto">

              <table className="data-table">

                <thead>

                  <tr>
                    <th>Harvest date</th>
                    <th>Quantity</th>
                    <th>Unit</th>
                    <th>Recorded by</th>
                  </tr>

                </thead>

                <tbody>

                  {selectedCycle.harvests.map(harvest => (

                    <tr key={harvest.harvest_id}>

                      <td>{harvest.harvest_date}</td>

                      <td>{harvest.harvested_quantity}</td>

                      <td>{harvest.quantity_unit}</td>

                      <td>{harvest.recorded_by_name}</td>

                    </tr>

                  ))}

                </tbody>

              </table>

            </div>

          )}

          {canEdit && ['active', 'completed'].includes(
            selectedCycle.cycle_status
          ) && (

            <form
              onSubmit={createHarvest}
              className="grid gap-4 border-t pt-5 md:grid-cols-3"
            >

              <label className="field">

                Harvest quantity

                <input
                  className="control"
                  type="number"
                  name="harvested_quantity"
                  min="0.0001"
                  step="0.0001"
                  value={harvestForm.harvested_quantity}
                  onChange={updateHarvest}
                  required
                />

              </label>

              <label className="field">

                Unit

                <select
                  className="control"
                  name="quantity_unit"
                  value={harvestForm.quantity_unit}
                  onChange={updateHarvest}
                >

                  <option value="g">Grams (g)</option>
                  <option value="kg">Kilograms (kg)</option>
                  <option value="t">Tonnes (t)</option>

                </select>

              </label>

              <label className="field">

                Harvest date

                <input
                  className="control"
                  type="date"
                  name="harvest_date"
                  min={selectedCycle.planting_date}
                  max={
                    selectedCycle.cycle_status === 'completed'
                      ? selectedCycle.harvest_date || undefined
                      : undefined
                  }
                  value={harvestForm.harvest_date}
                  onChange={updateHarvest}
                  required
                />

              </label>

              <div>

                <button
                  className="btn"
                  disabled={busy || loading}
                >
                  Record harvest
                </button>

              </div>

            </form>

          )}

        </section>

      )}

    </div>

  )

}