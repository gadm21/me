// Serverless chat proxy for signed-out visitors.
//
// Primary path: Thothcraft cloud brain POST /v1/chat — the context-grounded
// assistant that calls OpenAI cloud server-side (api.thothcraft.com requires
// Bearer auth, so the service token lives here, not in the browser bundle).
// Fallback: direct OpenAI call when a server-side key is configured.

const CLOUD_BASE = (process.env.THOTH_CLOUD_URL || 'https://api.thothcraft.com').replace(/\/+$/, '')

function sanitizeHistory(history) {
  if (!Array.isArray(history)) return []
  return history
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .slice(-12)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }))
}

// /v1/chat has no slot for site context — prepend it to the message so the
// model still answers about Gad. Bounded to keep the prompt small.
function buildMessage(query, context) {
  if (!context || typeof context !== 'object') return query
  const json = JSON.stringify(context).slice(0, 6000)
  return `[context about the site owner — use it to answer about Gad, his work and Thothcraft]\n${json}\n\nvisitor asks: ${query}`
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' })
  }

  const { query, history, context } = req.body || {}
  if (!query || typeof query !== 'string' || !query.trim()) {
    return res.status(400).json({ success: false, error: 'query is required' })
  }

  const message = buildMessage(query.trim(), context)
  const messages = sanitizeHistory(history)

  // 1) Thothcraft cloud brain → OpenAI cloud.
  const cloudToken = process.env.THOTH_CHAT_API_TOKEN
  if (cloudToken) {
    try {
      const resp = await fetch(`${CLOUD_BASE}/v1/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cloudToken}`,
        },
        body: JSON.stringify({
          message,
          history: messages,
          include_context: false,
          model: 'standard',
        }),
      })
      const data = await resp.json().catch(() => ({}))
      if (resp.ok && data && data.answer) {
        return res.status(200).json({ success: true, response: data.answer })
      }
      console.error('Cloud brain chat failed:', resp.status, data && data.detail)
    } catch (err) {
      console.error('Cloud brain unreachable:', err.message)
    }
  }

  // 2) Direct OpenAI fallback (server-side key only).
  const openaiKey = process.env.OPENAI_API_KEY || process.env.VITE_OPENAI_API_KEY
  if (openaiKey) {
    try {
      const resp = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model: process.env.OPENAI_MODEL || process.env.VITE_OPENAI_MODEL || 'gpt-4o-mini',
          messages: [
            {
              role: 'system',
              content:
                'You are the Thothcraft assistant on gadmohamed.com, the personal site of Gad Mohamed — founder of Thothcraft. Answer questions about him, his work, research and Thothcraft concisely and helpfully. Use the site context when provided. Be conversational, limit to 3-4 sentences unless detail is asked for.',
            },
            ...messages,
            { role: 'user', content: message },
          ],
          max_tokens: 300,
          temperature: 0.7,
        }),
      })
      const data = await resp.json().catch(() => ({}))
      const answer = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content
      if (resp.ok && answer) {
        return res.status(200).json({ success: true, response: answer })
      }
      console.error('OpenAI fallback failed:', resp.status, data && data.error)
    } catch (err) {
      console.error('OpenAI fallback unreachable:', err.message)
    }
  }

  return res.status(503).json({
    success: false,
    error: 'Chat backend is not configured. Set THOTH_CHAT_API_TOKEN (cloud brain) or OPENAI_API_KEY.',
  })
}
