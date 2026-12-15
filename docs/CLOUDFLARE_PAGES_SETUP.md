# Deploy RecapForge frontend on Cloudflare Pages

This repository is prepared to use Cloudflare Pages for the frontend while keeping the existing Node/Express + FFmpeg backend on its current host. The Pages Function proxies `/api/*` to the backend on the server side. The browser therefore uses a same-origin API URL and does not need a cross-site backend cookie.

## Cloudflare Pages project settings

Connect the existing GitHub repository `htoo30207-sketch/RecapForge` and select branch `feature/private-password-lock` while testing this draft. Do not switch the production branch until the preview has passed the checks below.

- Framework preset: **Vite**
- Build command: `npm run build`
- Build output directory: `dist`
- Root directory: `/`
- Node.js build version: **24**
- Build environment variable: leave `VITE_API_URL` unset or set it to an empty value. The app then calls the same-origin `/api` routes.

## Pages runtime variable

In **Settings → Variables and Secrets → Production** (and Preview, if testing previews), add:

- `BACKEND_ORIGIN`: the HTTPS origin of the existing backend only, for example `https://your-existing-api.example.com`. Do not add a path or trailing API route.

The proxy is implemented in `functions/api/[[path]].js`. It forwards API requests and streaming request/response bodies, including video uploads and exported video downloads. It also forwards the backend's session cookie so login stays on the Pages hostname.

## Existing backend settings

Keep the backend on its current host; do not move FFmpeg rendering into Pages. Set:

- `FRONTEND_URL`: the exact Cloudflare Pages site origin, such as `https://your-project.pages.dev`. For multiple allowed preview/production origins, separate exact origins with commas.
- Keep existing `ADMIN_PASSWORD`, `SESSION_SECRET` (at least 32 random characters), `GEMINI_API_KEY`, and persistent `DATA_DIR` settings unchanged.

After changing `FRONTEND_URL`, restart/redeploy the backend. Do not put backend secrets in frontend build variables or GitHub files.

## Verification before switching production

1. Open the Cloudflare Pages preview URL over HTTPS.
2. Confirm the login screen loads and a valid owner password creates a session.
3. Refresh the page and confirm the session remains authenticated; then test logout.
4. Create/open a project and test a small video upload and preview.
5. Test one short export with subtitles, TTS, BGM and watermark; separately test image-logo overlay.
6. Only after these pass, consider changing the production frontend URL and backend `FRONTEND_URL`.

Cloudflare Pages removes the Vercel frontend build-rate-limit dependency, but it does not remove backend limits. The existing backend still needs FFmpeg/FFprobe, enough upload/request time and size limits, and persistent storage. A Pages deployment cannot be completed until a Cloudflare account/project is created and `BACKEND_ORIGIN` is set there.
