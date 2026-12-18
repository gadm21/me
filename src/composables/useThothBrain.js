// Thothcraft brain client for the website chat.
//
// Two backends, selected by sign-in state:
//  - Edge brain: the visitor's local Thothcraft brain (default
//    http://127.0.0.1:18000). POST v1/edge/session exchanges the edge
//    access key for a bearer token; POST v2/messages drives the agent.
//    Contract mirrors thothcraft-apps web/extension edge-client.js
//    (server/edge.py + server/v1).
//  - Cloud brain: https://api.thothcraft.com — its /v1/chat endpoint
//    proxies OpenAI cloud. The website calls it through the same-origin
//    /api/chat serverless proxy so credentials stay server-side.

import { ref, computed } from 'vue'

const SESSION_KEY = 'thoth_edge_session'
export const DEFAULT_EDGE_ENDPOINT = 'http://127.0.0.1:18000'

export class EdgeBrainError extends Error {
  constructor(kind, message) {
    super(message)
    this.name = 'EdgeBrainError'
    this.kind = kind // credentials | malformed | unavailable | network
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
    if (parsed && parsed.endpoint && parsed.token) return parsed
  } catch { /* ignore */ }
  return null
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

const stored = loadSession()
const endpoint = ref(stored?.endpoint || '')
const token = ref(stored?.token || null)

const persist = () => {
  try {
    if (token.value && endpoint.value) {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify({ endpoint: endpoint.value, token: token.value }))
    } else {
      sessionStorage.removeItem(SESSION_KEY)
    }
  } catch { /* private mode etc. */ }
}

export function useThothBrain() {
  const signedIn = computed(() => Boolean(token.value))

  async function signIn(endpointRaw, secret) {
    const ep = normalizeEndpoint(endpointRaw)
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 10_000)
    let res
    try {
      res = await fetch(`${ep}/v1/edge/session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ secret }),
        signal: controller.signal,
      })
    } catch (err) {
      throw new EdgeBrainError('network', `Edge brain unreachable: ${err.message}`)
    } finally {
      clearTimeout(timer)
    }
    if (res.status === 401 || res.status === 403) {
      throw new EdgeBrainError('credentials', 'Wrong access key')
    }
    if (!res.ok) {
      throw new EdgeBrainError('unavailable', `Edge brain returned ${res.status}`)
    }
    const data = await res.json()
    if (!data.access_token) {
      throw new EdgeBrainError('malformed', 'Edge brain returned no token')
    }
    endpoint.value = ep
    token.value = data.access_token
    persist()
  }

  function signOut() {
    token.value = null
    persist()
  }

  async function edgeChat(text, { chatSessionId = 'website', context } = {}) {
    if (!token.value || !endpoint.value) {
      throw new EdgeBrainError('credentials', 'Not signed in to an edge brain')
    }
    const params = new URLSearchParams({ chat_session_id: chatSessionId })
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 190_000)
    let res
    try {
      res = await fetch(`${endpoint.value}/v2/messages?${params}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token.value}`,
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

  return { endpoint, token, signedIn, signIn, signOut, edgeChat }
}
