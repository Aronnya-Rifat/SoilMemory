let csrfToken = null

export async function api(path, options = {}) {

  const method = options.method || 'GET'

  const unsafe = !['GET', 'HEAD', 'OPTIONS'].includes(method)

  if (unsafe && !csrfToken) {

    const data = await api('/api/auth/csrf/')

    csrfToken = data.csrf_token

  }

  const headers = {}

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }

  if (unsafe && csrfToken) {
    headers['X-CSRFToken'] = csrfToken
  }

  const response = await fetch(path, {

    method,

    credentials: 'same-origin',

    headers,

    body: options.body !== undefined
      ? JSON.stringify(options.body)
      : undefined

  })

  const data = await response.json().catch(() => ({}))

  if (!response.ok) {

    if (
      response.status === 401 &&
      path !== '/api/auth/login/' &&
      path !== '/api/auth/me/'
    ) {
      window.dispatchEvent(
        new Event('soilmemory:unauthorized')
      )
    }

    const error = new Error(
      data.error || `Request failed (${response.status})`
    )

    error.status = response.status

    throw error

  }

  if (data.csrf_token) {
    csrfToken = data.csrf_token
  }

  return data

}