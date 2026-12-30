import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'

const ELEMENTAL = 'Elemental NPK, mass percent'
const UNKNOWN = 'Unknown or non-elemental basis'

const emptyProduct = {
  product_name: '',
  product_type: 'Fertiliser',
  nitrogen_pct: '',
  phosphorus_pct: '',
  potassium_pct: '',
  composition_basis: ELEMENTAL,
  supplier_or_source: ''
}

const emptyApplication = {
  product_id: '',
  applied_quantity: '',
  quantity_unit: 'kg',
  application_date: ''
}

export default function Applications({ user }) {

  const [plots, setPlots] = useState([])
  const [cycles, setCycles] = useState([])
  const [products, setProducts] = useState([])
  const [records, setRecords] = useState([])

  const [plotId, setPlotId] = useState('')
  const [cycleId, setCycleId] = useState('')

  const [productForm, setProductForm] = useState(emptyProduct)

  const [applicationForm, setApplicationForm] =
    useState(emptyApplication)

  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(false)
  const [revision, setRevision] = useState(0)

  const isAdmin = user.user_role === 'system_admin'

  const selectedPlot = plots.find(
    plot => String(plot.plot_id) === plotId
  )

  const selectedCycle = cycles.find(
    cycle => String(cycle.cycle_id) === cycleId
  )

  const selectedProduct = products.find(
    product =>
      String(product.product_id) === applicationForm.product_id
  )

  const canRecord =
    user.user_role === 'farmer' &&
    selectedPlot?.plot_status === 'active' &&
    selectedPlot?.farm_status === 'active' &&
    ['active', 'completed'].includes(
      selectedCycle?.cycle_status
    )

  useEffect(() => {

    api('/api/crop-history/plots/')

      .then(data => {

        setPlots(data.plots)

        if (data.plots.length > 0) {
          setPlotId(String(data.plots[0].plot_id))
        }

      })

      .catch(err => setError(err.message))

  }, [])

  useEffect(() => {

    let ignore = false

    api('/api/input-products/')

      .then(data => {

        if (!ignore) {
          setProducts(data.products)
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
    setRecords([])

    if (!plotId) return

    let ignore = false

    api(`/api/plots/${plotId}/crop-cycles/`)

      .then(data => {

        if (!ignore) {

          setCycles(data.cycles)

          if (data.cycles.length > 0) {
            setCycleId(String(data.cycles[0].cycle_id))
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

    setRecords([])

    if (!cycleId) {
      setLoading(false)
      return
    }

    let ignore = false

    setLoading(true)

    api(`/api/crop-cycles/${cycleId}/applications/`)

      .then(data => {

        if (!ignore) {
          setRecords(data.applications)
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

  function updateProduct(event) {

    const { name, value } = event.target

    setProductForm(previous => ({

      ...previous,
      [name]: value,

      ...(name === 'composition_basis' && value === UNKNOWN
        ? {
            nitrogen_pct: '',
            phosphorus_pct: '',
            potassium_pct: ''
          }
        : {})

    }))

  }

  function updateApplication(event) {

    const { name, value } = event.target

    setApplicationForm(previous => ({
      ...previous,
      [name]: value
    }))

  }

  async function saveProduct(event) {

    event.preventDefault()

    setBusy(true)
    setError('')
    setSuccess('')

    try {

      const result = await api('/api/input-products/', {

        method: 'POST',
        body: productForm

      })

      setProductForm(emptyProduct)
      setSuccess(result.message)
      setRevision(previous => previous + 1)

    } catch (err) {

      setError(err.message)

    } finally {

      setBusy(false)

    }

  }

  async function saveApplication(event) {

    event.preventDefault()

    setBusy(true)
    setError('')
    setSuccess('')

    try {

      const result = await api(
        `/api/crop-cycles/${cycleId}/applications/`,
        {
          method: 'POST',

          body: {
            ...applicationForm,
            product_id: Number(applicationForm.product_id)
          }
        }
      )

      setApplicationForm(emptyApplication)
      setSuccess(result.message)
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

        <h1>Fertilizer & Amendment Applications</h1>

        <p className="mt-2 text-slate-500">
          Manage agricultural inputs and their application history.
        </p>

      </div>

      {error && <div className="error">{error}</div>}

      {success && <div className="success">{success}</div>}

      {isAdmin && (

        <section className="card">

          <h2 className="mb-5">Register Input Product</h2>

          <form
            className="grid gap-4 md:grid-cols-2"
            onSubmit={saveProduct}
          >

            <label className="field">

              Product name

              <input
                className="control"
                name="product_name"
                value={productForm.product_name}
                onChange={updateProduct}
                maxLength={150}
                required
              />

            </label>

            <label className="field">

              Product type

              <select
                className="control"
                name="product_type"
                value={productForm.product_type}
                onChange={updateProduct}
              >

                <option value="Fertiliser">
                  Fertilizer
                </option>

                <option value="Organic amendment">
                  Organic amendment
                </option>

              </select>

            </label>

            <label className="field">

              Composition basis

              <select
                className="control"
                name="composition_basis"
                value={productForm.composition_basis}
                onChange={updateProduct}
              >

                <option value={ELEMENTAL}>
                  Elemental NPK mass percentage
                </option>

                <option value={UNKNOWN}>
                  Unknown or non-elemental composition
                </option>

              </select>

            </label>

            <label className="field">

              Supplier or source

              <input
                className="control"
                name="supplier_or_source"
                value={productForm.supplier_or_source}
                onChange={updateProduct}
                maxLength={150}
              />

            </label>

            {productForm.composition_basis === ELEMENTAL && (

              <>

                {[
                  ['nitrogen_pct', 'Nitrogen (N) %'],
                  ['phosphorus_pct', 'Phosphorus (P) %'],
                  ['potassium_pct', 'Potassium (K) %']
                ].map(([name, label]) => (

                  <label className="field" key={name}>

                    {label}

                    <input
                      className="control"
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      name={name}
                      value={productForm[name]}
                      onChange={updateProduct}
                      placeholder="Blank if unknown"
                    />

                  </label>

                ))}

              </>

            )}

            <div className="md:col-span-2">

              <p className="mb-4 text-sm text-slate-500">
                Enter only verified elemental mass percentages.
                Blank values represent unknown composition.
              </p>

              <button className="btn" disabled={busy}>
                Register product
              </button>

            </div>

          </form>

        </section>

      )}

      <section className="card">

        <h2 className="mb-4">Input Product Catalogue</h2>

        <div className="overflow-x-auto">

          <table className="data-table">

            <thead>

              <tr>
                <th>Product</th>
                <th>Type</th>
                <th>N %</th>
                <th>P %</th>
                <th>K %</th>
                <th>Composition basis</th>
                <th>Source</th>
              </tr>

            </thead>

            <tbody>

              {products.map(product => (

                <tr key={product.product_id}>

                  <td>{product.product_name}</td>

                  <td>{product.product_type}</td>

                  <td>{product.nitrogen_pct ?? 'Unknown'}</td>

                  <td>{product.phosphorus_pct ?? 'Unknown'}</td>

                  <td>{product.potassium_pct ?? 'Unknown'}</td>

                  <td>{product.composition_basis}</td>

                  <td>{product.supplier_or_source || '—'}</td>

                </tr>

              ))}

            </tbody>

          </table>

        </div>

      </section>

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
                setApplicationForm(emptyApplication)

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
                setApplicationForm(emptyApplication)

              }}
            >

              <option value="">Select crop cycle</option>

              {cycles.map(cycle => (

                <option
                  key={cycle.cycle_id}
                  value={cycle.cycle_id}
                >

                  {cycle.crop_name} —{' '}
                  {cycle.season_name || 'No season'} —{' '}
                  {cycle.cycle_status}

                </option>

              ))}

            </select>

          </label>

        </div>

      </section>

      {canRecord && (

        <section className="card">

          <h2 className="mb-5">Record Application</h2>

          <form
            className="grid gap-4 md:grid-cols-2"
            onSubmit={saveApplication}
          >

            <label className="field">

              Input product

              <select
                className="control"
                name="product_id"
                value={applicationForm.product_id}
                onChange={updateApplication}
                required
              >

                <option value="">Select product</option>

                {products.map(product => (

                  <option
                    key={product.product_id}
                    value={product.product_id}
                  >
                    {product.product_name}
                  </option>

                ))}

              </select>

            </label>

            <label className="field">

              Application date

              <input
                className="control"
                type="date"
                name="application_date"
                min={selectedCycle.planting_date}
                max={
                  selectedCycle.cycle_status === 'completed'
                    ? selectedCycle.harvest_date || undefined
                    : undefined
                }
                value={applicationForm.application_date}
                onChange={updateApplication}
                required
              />

            </label>

            <label className="field">

              Applied quantity

              <input
                className="control"
                type="number"
                min="0.0001"
                step="0.0001"
                name="applied_quantity"
                value={applicationForm.applied_quantity}
                onChange={updateApplication}
                required
              />

            </label>

            <label className="field">

              Quantity unit

              <select
                className="control"
                name="quantity_unit"
                value={applicationForm.quantity_unit}
                onChange={updateApplication}
              >

                <option value="g">Grams (g)</option>
                <option value="kg">Kilograms (kg)</option>
                <option value="t">Tonnes (t)</option>

              </select>

            </label>

            {selectedProduct && (

              <div className="rounded-lg bg-green-50 p-4 md:col-span-2">

                <p className="font-semibold">
                  {selectedProduct.product_name}
                </p>

                <p className="mt-2 text-sm">

                  N: {selectedProduct.nitrogen_pct ?? 'Unknown'}%

                  {' · '}

                  P: {selectedProduct.phosphorus_pct ?? 'Unknown'}%

                  {' · '}

                  K: {selectedProduct.potassium_pct ?? 'Unknown'}%

                </p>

              </div>

            )}

            <div>

              <button
                className="btn"
                disabled={busy || loading}
              >
                Record application
              </button>

            </div>

          </form>

        </section>

      )}

      {cycleId && (

        <section className="card">

          <h2 className="mb-4">Application History</h2>

          {loading ? (

            <p>Loading applications...</p>

          ) : records.length === 0 ? (

            <p className="text-slate-500">
              No applications recorded for this crop cycle.
            </p>

          ) : (

            <div className="overflow-x-auto">

              <table className="data-table">

                <thead>

                  <tr>
                    <th>Date</th>
                    <th>Product</th>
                    <th>Type</th>
                    <th>Quantity</th>
                    <th>Unit</th>
                    <th>Recorded by</th>
                  </tr>

                </thead>

                <tbody>

                  {records.map(record => (

                    <tr key={record.application_id}>

                      <td>{record.application_date}</td>

                      <td>{record.product_name}</td>

                      <td>{record.product_type}</td>

                      <td>{record.applied_quantity}</td>

                      <td>{record.quantity_unit}</td>

                      <td>{record.recorded_by_name}</td>

                    </tr>

                  ))}

                </tbody>

              </table>

            </div>

          )}

          <div className="mt-5">

            <Link
              to="/nutrients"
              className="btn-secondary"
            >
              Open nutrient calculations
            </Link>

          </div>

        </section>

      )}

    </div>

  )

}