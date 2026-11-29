// Masar Copilot proxy (Cloudflare Worker).
// Holds the OpenAI key as a Worker secret so the public page never contains it.
// Forwards only Responses API calls the Copilot makes, with caps on model, size and rate.

const ALLOWED_ORIGINS = [
  'https://m40aha.github.io',
  'http://localhost:8000',
  'http://127.0.0.1:8000',
];
const MODELS = ['gpt-6.2-sol'];          // models the page may use
const MAX_BODY = 200_000;                // bytes per request (tool results are included)
const MAX_OUT = 1200;                    // output tokens per call
const FIELDS = ['model', 'instructions', 'input', 'tools', 'previous_response_id', 'max_output_tokens'];

function cors(origin) {
  const ok = ALLOWED_ORIGINS.includes(origin);
  return {
    'access-control-allow-origin': ok ? origin : ALLOWED_ORIGINS[0],
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': 'content-type',
    'access-control-max-age': '86400',
    vary: 'origin',
  };
}
const err = (status, message, h) =>
  new Response(JSON.stringify({ error: { message } }), { status, headers: { ...h, 'content-type': 'application/json' } });

export default {
  async fetch(req, env) {
    const origin = req.headers.get('origin') || '';
    const h = cors(origin);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    if (req.method !== 'POST') return err(405, 'POST only', h);
    if (!ALLOWED_ORIGINS.includes(origin)) return err(403, 'Origin not allowed', h);
    if (!env.OPENAI_API_KEY) return err(500, 'Proxy has no key configured', h);

    // Per-IP rate limit (binding defined in wrangler.toml).
    if (env.RL) {
      const ip = req.headers.get('cf-connecting-ip') || 'unknown';
      const { success } = await env.RL.limit({ key: ip });
      if (!success) return err(429, 'Too many requests, try again in a minute', h);
    }

    const raw = await req.text();
    if (raw.length > MAX_BODY) return err(413, 'Request too large', h);
    let b;
    try { b = JSON.parse(raw); } catch { return err(400, 'Invalid JSON', h); }

    const body = {};
    for (const k of FIELDS) if (b[k] !== undefined) body[k] = b[k];
    if (!MODELS.includes(body.model)) body.model = MODELS[0];
    body.max_output_tokens = Math.min(Number(body.max_output_tokens) || MAX_OUT, MAX_OUT);

    const r = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${env.OPENAI_API_KEY}` },
      body: JSON.stringify(body),
    });
    return new Response(r.body, { status: r.status, headers: { ...h, 'content-type': 'application/json' } });
  },
};
