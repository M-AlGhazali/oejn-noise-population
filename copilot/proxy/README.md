# Masar Copilot proxy

Lets anyone use the Copilot on GitHub Pages without entering a key.
The OpenAI key lives only as a Cloudflare Worker secret. It is never in this repository or the page.

Why not put the key in the page: the repo and site are public. A key in the code can be copied by any visitor,
and keys pushed to public GitHub repositories are detected by secret scanning and revoked by OpenAI.

## Deploy (about 5 minutes, free Cloudflare account)

```bash
cd copilot/proxy
npx wrangler login
npx wrangler secret put OPENAI_API_KEY     # paste the key when prompted
npx wrangler deploy                        # prints https://masar-copilot.<you>.workers.dev
```

Then:

1. In `copilot/site/index.html`, set `const TEAM_PROXY='https://masar-copilot.<you>.workers.dev';`
2. Run `python3 copilot/build/build_map2.py`, then copy `copilot/map2` to `map2-copilot/`, commit and push.

## Protections

- Only requests from `https://m40aha.github.io` (and localhost for testing) are accepted.
- Only the Responses API fields the Copilot uses are forwarded; model fixed to `gpt-6.2-sol`; output capped at 1,200 tokens per call.
- 20 requests per minute per IP.
- Set a monthly budget limit on the OpenAI project that owns the key (platform.openai.com → Settings → Limits). The origin check can be spoofed outside a browser, so the budget limit is the real cap on cost.

Order of providers on the page: Claude on claude.ai → a visitor's own key in settings → this proxy.
