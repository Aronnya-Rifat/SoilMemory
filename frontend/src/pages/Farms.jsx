import { useState, useEffect } from 'react'

import { api } from '../api'


const emptyFarm = {
  farm_name: '',
  location: '',
  status: 'active'
}

const emptyPlot = {
  plot_code: '',
  area_hectares: '',
  soil_type: '',
  location_description: '',
  status: 'active'
}


export default function Farms({ user }) {

  const canEdit = user.user_role === 'farmer'

  const [farms, setFarms] = useState([])
  const [plots, setPlots] = useState([])

  const [farmId, setFarmId] = useState('')

  const [farmForm, setFarmForm] = useState(emptyFarm)
  const [plotForm, setPlotForm] = useState(emptyPlot)

  const [farmEdit, setFarmEdit] = useState(null)
  const [plotEdit, setPlotEdit] = useState(null)

  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)

  const selectedFarm = farms.find(
    farm => String(farm.farm_id) === farmId
  )


  async function loadFarms(preferredId) {

    const data = await api('/api/farms/')

    setFarms(data.farms)

    setFarmId(current => {

      const preferred = String(preferredId ?? current)

      if (data.farms.some(
        farm => String(farm.farm_id) === preferred
      )) {
        return preferred
      }

      return String(data.farms[0]?.farm_id || '')

    })

  }


  async function loadPlots(id) {

    const data = await api(`/api/farms/${id}/plots/`)

    setPlots(data.plots)

  }


  useEffect(() => {

    loadFarms().catch(err => setError(err.message))

  }, [])


  useEffect(() => {

    setPlots([])
    setPlotEdit(null)
    setPlotForm(emptyPlot)

    if (farmId) {

      let active = true

      api(`/api/farms/${farmId}/plots/`)
        .then(data => {
          if (active) setPlots(data.plots)
        })
        .catch(err => {
          if (active) setError(err.message)
        })

      return () => { active = false }

    }

  }, [farmId])


  async function saveFarm(event) {

    event.preventDefault()

    setError('')
    setMessage('')
    setSaving(true)

    try {

      const result = await api(
        farmEdit
          ? `/api/farms/${farmEdit}/`
          : '/api/farms/',
        {
          method: farmEdit ? 'PUT' : 'POST',
          body: farmForm
        }
      )

      await loadFarms(result.farm.farm_id)

      setMessage(result.message)
      setFarmForm(emptyFarm)
      setFarmEdit(null)

    } catch (err) {

      setError(err.message)

    } finally {

      setSaving(false)

    }

  }


  async function savePlot(event) {

    event.preventDefault()

    setError('')
    setMessage('')
    setSaving(true)

    try {

      const result = await api(
        plotEdit
          ? `/api/plots/${plotEdit}/`
          : `/api/farms/${farmId}/plots/`,
        {
          method: plotEdit ? 'PUT' : 'POST',
          body: plotForm
        }
      )

      await loadPlots(farmId)

      setMessage(result.message)
      setPlotForm(emptyPlot)
      setPlotEdit(null)

    } catch (err) {

      setError(err.message)

    } finally {

      setSaving(false)

    }

  }


  return (

    <div className="space-y-6">

      <div>

        <h1>Farms & Plots</h1>

        <p className="mt-2 text-slate-500">
          Register and maintain agricultural land records.
        </p>

      </div>

      {error && <div className="error">{error}</div>}

      {message && <div className="success">{message}</div>}


      <div className="grid gap-5 lg:grid-cols-2">

        <section className="card">

          <h2 className="mb-4">Registered farms</h2>

          <label className="field">

            Select a farm

            <select
              className="control"
              value={farmId}
              onChange={e => {
                setFarmId(e.target.value)
                setFarmEdit(null)
                setFarmForm(emptyFarm)
              }}
            >

              <option value="">Select farm</option>

              {farms.map(farm => (

                <option
                  key={farm.farm_id}
                  value={farm.farm_id}
                >
                  {farm.farm_name}
                </option>

              ))}

            </select>

          </label>


          {selectedFarm && (

            <div className="mt-5 rounded-lg bg-green-50 p-4">

              <h2>{selectedFarm.farm_name}</h2>

              <p className="mt-2 text-sm">
                {selectedFarm.location}
              </p>

              <p className="mt-2 text-sm capitalize">
                Status: {selectedFarm.status}
              </p>

              {canEdit && (

                <button
                  className="btn-secondary mt-4"
                  onClick={() => {

                    setFarmEdit(selectedFarm.farm_id)

                    setFarmForm({
                      farm_name: selectedFarm.farm_name,
                      location: selectedFarm.location,
                      status: selectedFarm.status
                    })

                  }}
                >
                  Edit farm
                </button>

              )}

            </div>

          )}

        </section>


        {canEdit && (

          <section className="card">

            <h2 className="mb-4">
              {farmEdit ? 'Edit farm' : 'Register farm'}
            </h2>

            <form
              onSubmit={saveFarm}
              className="space-y-4"
            >

              <label className="field">

                Farm name

                <input
                  className="control"
                  required
                  maxLength={150}
                  value={farmForm.farm_name}
                  onChange={e => setFarmForm({
                    ...farmForm,
                    farm_name: e.target.value
                  })}
                />

              </label>

              <label className="field">

                Location

                <input
                  className="control"
                  required
                  maxLength={500}
                  value={farmForm.location}
                  onChange={e => setFarmForm({
                    ...farmForm,
                    location: e.target.value
                  })}
                />

              </label>

              {farmEdit && (

                <label className="field">

                  Status

                  <select
                    className="control"
                    value={farmForm.status}
                    onChange={e => setFarmForm({
                      ...farmForm,
                      status: e.target.value
                    })}
                  >

                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>

                  </select>

                </label>

              )}

              <div className="flex gap-2">

                <button className="btn" disabled={saving}>
                  {farmEdit ? 'Save changes' : 'Register farm'}
                </button>

                {farmEdit && (

                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      setFarmEdit(null)
                      setFarmForm(emptyFarm)
                    }}
                  >
                    Cancel
                  </button>

                )}

              </div>

            </form>

          </section>

        )}

      </div>


      {selectedFarm && (

        <section className="card">

          <h2 className="mb-4">
            Plots — {selectedFarm.farm_name}
          </h2>

          <div className="overflow-x-auto">

            <table className="data-table">

              <thead>

                <tr>

                  <th>Plot code</th>
                  <th>Area (ha)</th>
                  <th>Soil type</th>
                  <th>Location</th>
                  <th>Status</th>

                  {canEdit && <th>Action</th>}

                </tr>

              </thead>

              <tbody>

                {plots.map(plot => (

                  <tr key={plot.plot_id}>

                    <td>{plot.plot_code}</td>
                    <td>{plot.area_hectares}</td>
                    <td>{plot.soil_type || '—'}</td>
                    <td>{plot.location_description || '—'}</td>
                    <td className="capitalize">{plot.status}</td>

                    {canEdit && (

                      <td>

                        <button
                          className="btn-secondary"
                          onClick={() => {

                            setPlotEdit(plot.plot_id)

                            setPlotForm({
                              plot_code: plot.plot_code,
                              area_hectares: plot.area_hectares,
                              soil_type: plot.soil_type || '',
                              location_description:
                                plot.location_description || '',
                              status: plot.status
                            })

                          }}
                        >
                          Edit
                        </button>

                      </td>

                    )}

                  </tr>

                ))}

              </tbody>

            </table>

          </div>

          {!plots.length && (

            <p className="mt-4 text-sm text-slate-500">
              No plots registered.
            </p>

          )}

        </section>

      )}


      {canEdit && selectedFarm &&
        (selectedFarm.status === 'active' || plotEdit) && (

        <section className="card">

          <h2 className="mb-4">
            {plotEdit ? 'Edit plot' : 'Register plot'}
          </h2>

          <form
            className="grid gap-4 md:grid-cols-2"
            onSubmit={savePlot}
          >

            <label className="field">

              Plot code

              <input
                className="control"
                required
                maxLength={50}
                value={plotForm.plot_code}
                onChange={e => setPlotForm({
                  ...plotForm,
                  plot_code: e.target.value
                })}
              />

            </label>

            <label className="field">

              Area (hectares)

              <input
                className="control"
                type="number"
                min="0.0001"
                step="0.0001"
                required
                value={plotForm.area_hectares}
                onChange={e => setPlotForm({
                  ...plotForm,
                  area_hectares: e.target.value
                })}
              />

            </label>

            <label className="field">

              Soil type

              <input
                className="control"
                maxLength={100}
                value={plotForm.soil_type}
                onChange={e => setPlotForm({
                  ...plotForm,
                  soil_type: e.target.value
                })}
              />

            </label>

            <label className="field">

              Location description

              <input
                className="control"
                maxLength={500}
                value={plotForm.location_description}
                onChange={e => setPlotForm({
                  ...plotForm,
                  location_description: e.target.value
                })}
              />

            </label>

            {plotEdit && (

              <label className="field">

                Status

                <select
                  className="control"
                  value={plotForm.status}
                  onChange={e => setPlotForm({
                    ...plotForm,
                    status: e.target.value
                  })}
                >

                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>

                </select>

              </label>

            )}

            <div className="flex gap-2 md:col-span-2">

              <button className="btn" disabled={saving}>
                {plotEdit ? 'Save changes' : 'Register plot'}
              </button>

              {plotEdit && (

                <button
                  className="btn-secondary"
                  type="button"
                  onClick={() => {
                    setPlotEdit(null)
                    setPlotForm(emptyPlot)
                  }}
                >
                  Cancel
                </button>

              )}

            </div>

          </form>

        </section>

      )}

    </div>

  )

}