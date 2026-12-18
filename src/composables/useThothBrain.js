// Thothcraft brain client for the website chat.
//
// Two backends, selected by sign-in state:
//  - Edge brain: the visitor's local Thothcraft brain (default
//    http://127.0.0.1:18000). Sign-in is Google OAuth through the cloud
//    brain's broker (v1/auth/authorize + PKCE -> v1/auth/token), then the
//    returned Google id_token is exchanged for a Firebase ID token via
//    Identity Toolkit. POST v2/messages with that token drives the agent
//    (server/edge.py + server/firebase_auth.py contract — same as the
//    desktop app).
//  - Cloud brain: https://api.thothcraft.com — its /v1/chat endpoint
//    proxies OpenAI cloud. The website calls it through the same-origin
//    /api/chat serverless proxy so credentials stay server-side.

import { ref, computed } from 'vue'

const CLOUD_BRAIN = 'https://api.thothcraft.com'
const SESSION_KEY = 'thoth_edge_session'
const OAUTH_PENDING_KEY = 'thoth_oauth_pending'
const OAUTH_RESULT_KEY = 'thoth_oauth_result'
const OAUTH_MESSAGE_TYPE = 'thoth-google-auth'
const POPUP_TIMEOUT_MS = 5 * 60 * 1000

export const DEFAULT_EDGE_ENDPOINT = 'http://127.0.0.1:18000'

// Firebase web config for the Thothcraft project — public client config,
// same key the Thothcraft apps ship (thothcraft-companion firebase.js).
const FIREBASE_API_KEY = import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyBJnUnXUCvujOiqzFynSxH3jeYTXJBEd-I'

export class EdgeBrainError extends Error {
  constructor(kind, message) {
    super(message)
    this.name = 'EdgeBrainError'
    this.kind = kind // credentials | malformed | unavailable | network | cancelled
  }
}

// https anywhere, http only on loopback. No credentials, query or fragment.
export function normalizeEndpoint(raw) {
  if (typeof raw !== 'string' || !raw.trim()) {
    throw new EdgeBrainError('malformed', 'Enter the edge brain address')
  }
  let url
  try {
    url = new URL(raw.trim().replace(/\/+$/, ''))
  } catch {
    throw new EdgeBrainError('malformed', 'The edge brain address is not a valid URL')
  }
  const loopback = ['localhost', '127.0.0.1', '::1'].includes(url.hostname)
  const secure = url.protocol === 'https:' || (url.protocol === 'http:' && loopback)
  if (!secure || url.username || url.password || url.search || url.hash || !url.hostname) {
    throw new EdgeBrainError('malformed', 'Use https://host or http://localhost — no credentials, query or fragment')
  }
  return url.origin
}

function loadSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (parsed && parsed.endpoint && parsed.refreshToken) return parsed
  } catch { /* ignore */ }
  return null
}

const stored = loadSession()
const endpoint = ref(stored?.endpoint || DEFAULT_EDGE_ENDPOINT)
const refreshToken = ref(stored?.refreshToken || null)
const idToken = ref(stored?.idToken || null)
const idTokenExpiresAt = ref(stored?.idTokenExpiresAt || 0)
const accountEmail = ref(stored?.email || '')

const persist = () => {
  try {
    if (refreshToken.value) {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify({
        endpoint: endpoint.value,
        refreshToken: refreshToken.value,
        idToken: idToken.value,
        idTokenExpiresAt: idTokenExpiresAt.value,
        email: accountEmail.value,
      }))
    } else {
      sessionStorage.removeItem(SESSION_KEY)
    }
  } catch { /* private mode etc. */ }
}

// ── Google OAuth via the cloud-brain broker ────────────────────────────────

function randomToken(bytes = 48) {
  const buf = new Uint8Array(bytes)
  crypto.getRandomValues(buf)
  return btoa(String.fromCharCode(...buf)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

async function pkceChallenge(verifier) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  return btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

// Exchange the broker auth code for the Google id_token. Routed through
// the same-origin /api/auth-token proxy because api.thothcraft.com does
// not allow CORS from this site's origin.
async function exchangeAuthCode(code, codeVerifier) {
  let res
  try {
    res = await fetch('/api/auth-token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        grant_type: 'authorization_code',
        code,
        redirect_uri: `${window.location.origin}/auth/callback`,
        code_verifier: codeVerifier,
      }),
    })
  } catch (err) {
    throw new EdgeBrainError('network', `Sign-in service unreachable: ${err.message}`)
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok || !data.id_token) {
    throw new EdgeBrainError('credentials', data.detail || 'Google sign-in exchange failed')
  }
  return data.id_token
}

// Google id_token -> Firebase ID token (Identity Toolkit signInWithIdp,
// the same call the Firebase SDK's signInWithCredential issues).
async function firebaseSignIn(googleIdToken) {
  let res
  try {
    res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=${FIREBASE_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestUri: `${window.location.origin}/auth/callback`,
          postBody: `id_token=${encodeURIComponent(googleIdToken)}&providerId=google.com`,
          returnSecureToken: true,
          returnIdpCredential: true,
        }),
      },
    )
  } catch (err) {
    throw new EdgeBrainError('network', `Sign-in service unreachable: ${err.message}`)
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok || !data.idToken) {
    const reason = data.error?.message || 'Google sign-in failed'
    throw new EdgeBrainError('credentials', reason === 'OPERATION_NOT_ALLOWED' || reason === 'ADMIN_ONLY_OPERATION'
      ? 'Google sign-in is not enabled on the Thothcraft account'
      : reason)
  }
  idToken.value = data.idToken
  refreshToken.value = data.refreshToken
  idTokenExpiresAt.value = Date.now() + Number(data.expiresIn || 3600) * 1000
  accountEmail.value = data.email || ''
  persist()
}

// Refresh the Firebase ID token (~1h lifetime).
async function ensureIdToken() {
  if (!refreshToken.value) {
    throw new EdgeBrainError('credentials', 'Not signed in')
  }
  if (idToken.value && Date.now() < idTokenExpiresAt.value - 60_000) {
    return idToken.value
  }
  let res
  try {
    res = await fetch(
      `https://securetoken.googleapis.com/v1/token?key=${FIREBASE_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ grant_type: 'refresh_token', refresh_token: refreshToken.value }),
      },
    )
  } catch (err) {
    throw new EdgeBrainError('network', `Token refresh failed: ${err.message}`)
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok || !data.id_token) {
    refreshToken.value = null
    idToken.value = null
    persist()
    throw new EdgeBrainError('credentials', 'Your session expired — sign in again')
  }
  idToken.value = data.id_token
  refreshToken.value = data.refresh_token || refreshToken.value
  idTokenExpiresAt.value = Date.now() + Number(data.expires_in || 3600) * 1000
  persist()
  return idToken.value
}

function decodeBase64(value) {
  if (typeof atob === 'function') {
    const binary = atob(value)
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0))
    return new TextDecoder().decode(bytes)
  }
  return Buffer.from(value, 'base64').toString('utf-8')
}

// Edge models can leak chat-ml scaffolding; keep the user-facing part.
function stripControlMarkers(text) {
  const s = String(text)
  if (!s.includes('<|')) {
    return s
      .replace(/^assistantfinal\s*answer(?![a-z])[>}\s]*/, '')
      .replace(/^assistantfinal(?![a-z])[>}\s]*/, '')
      .replace(/^[a-z|]*final[>}]/, '')
      .trim()
  }
  const OPEN_RE = /<\|(?:message|start)\b[a-zA-Z|]*[>}]?/g
  let m
  let end = -1
  while ((m = OPEN_RE.exec(s))) end = m.index + m[0].length
  return (end >= 0 ? s.slice(end) : s)
    .replace(/<\|[a-zA-Z|]*[>}]?/g, '')
    .replace(/^assistant\s*final\s*answer(?=[>}\sA-Z"]|$)/i, '')
    .replace(/^assistant\s*final(?=[>}\sA-Z"]|$)/i, '')
    .replace(/^[>}\s]+/, '')
    .trim()
}

// /v2/messages answers with \n\n-delimited frames; the terminal done: frame
// carries base64 JSON, error: frames carry raw JSON.
function parseMessageStream(raw) {
  let answer = null
  let failure = null
  for (const frame of String(raw).split('\n\n')) {
    const line = frame.trim()
    if (!line) continue
    const sep = line.indexOf(':')
    const kind = sep === -1 ? line : line.slice(0, sep)
    const payload = sep === -1 ? '' : line.slice(sep + 1).trim()
    if (kind === 'done') {
      try {
        answer = JSON.parse(decodeBase64(payload))
      } catch {
        try { answer = JSON.parse(payload) } catch { /* keep looking */ }
      }
    } else if (kind === 'error') {
      try {
        failure = JSON.parse(payload)
      } catch {
        failure = { message: payload || 'chat is unavailable' }
      }
    }
  }
  if (answer) {
    return { id: answer.id, text: stripControlMarkers(answer.text || ''), sender: answer.sender || 'ai' }
  }
  if (failure) {
    throw new EdgeBrainError('unavailable', failure.message || 'chat is unavailable')
  }
  throw new EdgeBrainError('unavailable', 'Edge brain returned no answer')
}

export function useThothBrain() {
  const signedIn = computed(() => Boolean(refreshToken.value))

  // Popup-based Google sign-in. The callback page posts the auth code back
  // via postMessage (and localStorage as a fallback for blocked messaging).
  async function signInWithGoogle(endpointRaw) {
    const ep = normalizeEndpoint(endpointRaw)
    const verifier = randomToken(48)
    const challenge = await pkceChallenge(verifier)
    const state = randomToken(24)
    const redirectUri = `${window.location.origin}/auth/callback`
    try {
      sessionStorage.setItem(OAUTH_PENDING_KEY, JSON.stringify({ verifier, state, t: Date.now() }))
      localStorage.removeItem(OAUTH_RESULT_KEY)
    } catch { /* ignore */ }

    const params = new URLSearchParams({
      provider: 'google',
      redirect_uri: redirectUri,
      state,
      code_challenge: challenge,
      code_challenge_method: 'S256',
    })
    const url = `${CLOUD_BRAIN}/v1/auth/authorize?${params}`
    const popup = window.open(url, 'thoth-google-signin', 'width=520,height=680,menubar=no,toolbar=no')
    if (!popup) {
      throw new EdgeBrainError('cancelled', 'The sign-in popup was blocked — allow popups and retry')
    }

    const result = await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => cleanup(new EdgeBrainError('cancelled', 'Sign-in timed out')), POPUP_TIMEOUT_MS)
      const poll = setInterval(() => {
        try {
          const raw = localStorage.getItem(OAUTH_RESULT_KEY)
          if (raw) {
            localStorage.removeItem(OAUTH_RESULT_KEY)
            const data = JSON.parse(raw)
            if (data && data.state === state) return cleanup(null, data)
          }
        } catch { /* ignore */ }
        if (popup.closed) return cleanup(new EdgeBrainError('cancelled', 'Sign-in was cancelled'))
      }, 400)
      const onMessage = (event) => {
        if (event.origin !== window.location.origin) return
        const data = event.data
        if (data && data.type === OAUTH_MESSAGE_TYPE && data.state === state) cleanup(null, data)
      }
      window.addEventListener('message', onMessage)
      const cleanup = (err, data) => {
        clearTimeout(timeout)
        clearInterval(poll)
        window.removeEventListener('message', onMessage)
        try { popup.close() } catch { /* already closed */ }
        err ? reject(err) : resolve(data)
      }
    })

    sessionStorage.removeItem(OAUTH_PENDING_KEY)
    if (result.error) {
      throw new EdgeBrainError('credentials', String(result.error))
    }
    endpoint.value = ep
    const googleIdToken = await exchangeAuthCode(result.code, verifier)
    await firebaseSignIn(googleIdToken)
  }

  function signOut() {
    refreshToken.value = null
    idToken.value = null
    idTokenExpiresAt.value = 0
    accountEmail.value = ''
    persist()
  }

  async function edgeChat(text, { chatSessionId = 'website', context } = {}) {
    if (!signedIn.value) {
      throw new EdgeBrainError('credentials', 'Not signed in')
    }
    const bearer = await ensureIdToken()
    const params = new URLSearchParams({ chat_session_id: chatSessionId })
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 190_000)
    let res
    try {
      res = await fetch(`${endpoint.value}/v2/messages?${params}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearer}`,
        },
        body: JSON.stringify({ text, ...(context ? { context } : {}) }),
        signal: controller.signal,
      })
    } catch (err) {
      throw new EdgeBrainError('network', err.name === 'AbortError' ? 'request timed out' : err.message)
    } finally {
      clearTimeout(timer)
    }
    if (res.status === 401 || res.status === 403) {
      throw new EdgeBrainError('credentials', 'Sign in to the edge brain again')
    }
    if (!res.ok) {
      throw new EdgeBrainError('unavailable', `Edge brain returned ${res.status}`)
    }
    return parseMessageStream(await res.text())
  }

  return { endpoint, accountEmail, signedIn, signInWithGoogle, signOut, edgeChat }
}

// The /auth/callback view calls this: verifies state, notifies the opener
// via postMessage + localStorage, and reports whether it worked.
export function completeOAuthCallback(search) {
  const params = new URLSearchParams(search)
  const data = {
    type: OAUTH_MESSAGE_TYPE,
    code: params.get('code'),
    state: params.get('state'),
    error: params.get('error'),
  }
  let pending = null
  try {
    pending = JSON.parse(sessionStorage.getItem(OAUTH_PENDING_KEY) || 'null')
    sessionStorage.removeItem(OAUTH_PENDING_KEY)
  } catch { /* ignore */ }
  if (!data.state || (pending && pending.state !== data.state)) {
    return { ok: false, reason: 'expired' }
  }
  const target = window.location.origin
  if (window.opener && !window.opener.closed) {
    try { window.opener.postMessage(data, target) } catch { /* ignore */ }
  }
  try {
    localStorage.setItem(OAUTH_RESULT_KEY, JSON.stringify(data))
  } catch { /* ignore */ }
  return { ok: true, error: data.error || null }
}
