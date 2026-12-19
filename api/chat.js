// Serverless chat proxy for signed-out visitors.
//
// Path: site → Thothcraft cloud brain relay → the owner's edge brain agent.
// POST /v1/nodes/{device_id}/api forwards {method,path,body} down the edge
// brain's WSS tunnel; the edge answers POST /v2/messages with `\n\n`-delimited
// frames whose terminal `done:` frame carries base64 JSON {id, text}.
// Auth is an `x-api-key` automation key with device:control scope.

const CLOUD_BASE = (process.env.THOTH_CLOUD_URL || 'https://api.thothcraft.com').replace(/\/+$/, '')
const NODE_ID = process.env.THOTH_EDGE_NODE_ID || ''
const RELAY_KEY = process.env.THOTH_CHAT_API_TOKEN || ''

// /v2/messages has no slot for site context — prepend it to the message so
// the model still answers about Gad. Bounded to keep the prompt small.
function buildMessage(query, context) {
  if (!context || typeof context !== 'object') return query
  const json = JSON.stringify(context).slice(0, 6000)
  return `[context about the site owner — use it to answer about Gad, his work and Thothcraft]\n${json}\n\nvisitor asks: ${query}`
}

// Parse the edge's `\n\n`-delimited frame stream: `done:` frames carry base64
// JSON, `error:` frames carry raw JSON, everything else is streaming text.
function parseMessageStream(raw) {
  let answer = ''
  let failure = null
  for (const frame of String(raw).split('\n\n')) {
    const line = frame.trim()
    if (!line) continue
    if (line.startsWith('done:')) {
      try {
        const payload = JSON.parse(Buffer.from(line.slice(5).trim(), 'base64').toString('utf8'))
        if (payload && payload.text) answer = payload.text
      } catch { /* keep best-effort */ }
    } else if (line.startsWith('error:')) {
      try {
        const payload = JSON.parse(line.slice(6).trim())
        failure = (payload && (payload.message || payload.detail)) || 'chat is unavailable'
      } catch {
        failure = 'chat is unavailable'
      }
    }
  }
  return { answer, failure }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' })
  }

  const { query, context } = req.body || {}
  if (!query || typeof query !== 'string' || !query.trim()) {
    return res.status(400).json({ success: false, error: 'query is required' })
  }
  if (!RELAY_KEY || !NODE_ID) {
    return res.status(503).json({
      success: false,
      error: 'Chat relay is not configured. Set THOTH_CHAT_API_TOKEN and THOTH_EDGE_NODE_ID.',
    })
  }

  try {
    const sessionId = `web-${Date.now().toString(36)}`
    const resp = await fetch(
      `${CLOUD_BASE}/v1/nodes/${encodeURIComponent(NODE_ID)}/api`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': RELAY_KEY,
          'x-thoth-source': 'gadmohamed.com',
        },
        body: JSON.stringify({
          method: 'POST',
          path: `/v2/messages?chat_session_id=${sessionId}`,
          body: { text: buildMessage(query.trim(), context) },
        }),
      },
    )

    const raw = await resp.text()
    if (!resp.ok) {
      let detail = raw
      try { detail = (JSON.parse(raw) || {}).detail || raw } catch { /* raw text */ }
      console.error('Edge relay failed:', resp.status, detail)
      return res.status(resp.status === 404 ? 502 : resp.status).json({
        success: false,
        error: typeof detail === 'string' ? detail : 'Edge brain unreachable via cloud relay',
      })
    }

    const { answer, failure } = parseMessageStream(raw)
    if (answer) {
      return res.status(200).json({ success: true, response: answer })
    }
    console.error('Edge chat produced no answer:', failure || raw.slice(0, 200))
    return res.status(502).json({
      success: false,
      error: failure || 'The edge brain did not answer',
    })
  } catch (err) {
    console.error('Cloud relay unreachable:', err.message)
    return res.status(503).json({ success: false, error: 'Thothcraft cloud is unreachable' })
  }
}
