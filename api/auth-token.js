// Serverless proxy for the cloud brain's OAuth token exchange.
//
// api.thothcraft.com does not allow CORS requests from gadmohamed.com, so
// the browser calls this same-origin endpoint and we forward server-side:
// POST /v1/auth/token {grant_type, code, redirect_uri, code_verifier}
// -> {id_token, access_token, ...}. PKCE means no client secret crosses
// the wire, so forwarding the public exchange body is safe.

const CLOUD_BASE = (process.env.THOTH_CLOUD_URL || 'https://api.thothcraft.com').replace(/\/+$/, '')

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ detail: 'Method not allowed' })
  }

  const { grant_type, code, redirect_uri, code_verifier } = req.body || {}
  if (grant_type !== 'authorization_code' || typeof code !== 'string' || !code
    || typeof code_verifier !== 'string' || !code_verifier) {
    return res.status(400).json({ detail: 'grant_type, code and code_verifier are required' })
  }
  const redirect = typeof redirect_uri === 'string' && redirect_uri.startsWith('http')
    ? redirect_uri.slice(0, 512)
    : ''

  try {
    const resp = await fetch(`${CLOUD_BASE}/v1/auth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code: code.slice(0, 4096),
        redirect_uri: redirect,
        code_verifier: code_verifier.slice(0, 256),
      }),
    })
    const data = await resp.json().catch(() => ({}))
    return res.status(resp.status).json(data)
  } catch (err) {
    return res.status(502).json({ detail: `Sign-in service unreachable: ${err.message}` })
  }
}
