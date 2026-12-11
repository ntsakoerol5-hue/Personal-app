# NTSAKO AI

An independent AI assistant project with a static GitHub Pages frontend and a server-side Cloudflare Worker API.

## Current architecture
- Frontend: `index.html`, hosted on GitHub Pages.
- Backend: `worker/src/index.js`, hosted on Cloudflare Workers.
- Model: Gemini API (`gemini-3.5-flash-lite`).
- Provider credentials are stored as Cloudflare Worker secrets, never in browser code.

## Deploy the AI backend

1. Sign in to Cloudflare and open **Workers & Pages**.
2. Choose **Create application** → **Connect to Git** (or GitHub).
3. Authorize GitHub if prompted and select `ntsakoerol5-hue/Personal-app`.
4. Set the Worker name to `ntasko-ai-api` and the root directory to `worker`.
5. Use `npx wrangler deploy` as the deploy command. There is no build command required.
6. Deploy the Worker. Cloudflare will provide a URL similar to `https://ntasko-ai-api.YOUR-SUBDOMAIN.workers.dev`.

### Add the Gemini API key securely

1. Create a Gemini API key in [Google AI Studio](https://aistudio.google.com/apikey).
2. In Cloudflare, open the deployed Worker → **Settings** → **Variables and Secrets**.
3. Add a variable with type **Secret**, name `GEMINI_API_KEY`, and paste the key as its value.
4. Save and deploy. Never put this key in `index.html`, GitHub, or a public message.

## Connect the website to the Worker

1. Open `index.html` in this repository and find the `API_URL` setting near the start of the script.
2. Replace `https://ntasko-ai-api.YOUR-SUBDOMAIN.workers.dev` with the exact Worker URL Cloudflare gave you (do not add a trailing slash).
3. Commit the change. GitHub Pages will publish the updated frontend.
4. Open the website and send a test message.

The Worker currently accepts requests only from `https://ntsakoerol5-hue.github.io`. If the frontend is moved to another domain, update the Worker's CORS origin allow-list before testing.

## Local development and secrets

Install Wrangler, then from the `worker` folder run:

```bash
npm install --save-dev wrangler
npx wrangler dev
```

For local testing, create a `.dev.vars` file in `worker` containing:

```ini
GEMINI_API_KEY="your-key-here"
```

The `.gitignore` excludes local secret files. Do not commit `.dev.vars`.

## Security and limits
- The Gemini key is read only by the Worker from its encrypted secret binding.
- The API validates request format, message count and message length.
- Do not send passwords, financial details, identity numbers, or other sensitive information.
- Gemini free-tier availability and quotas are controlled by Google and can change. Google may use content submitted on its free tier to improve its products; review Google's current terms before using it for sensitive data.
- This starter backend does not yet include user accounts, persistent chat history, per-user quotas, abuse monitoring, or payments. Add these before opening it to public high-volume use.

## Project status
The chat UI and secure backend source are committed. The live AI connection becomes operational after the Worker is deployed, the secret is added, and the frontend API URL is updated.
