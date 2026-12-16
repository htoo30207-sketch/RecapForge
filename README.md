# RecapForge
RecapForge is an AI-powered movie recap production studio. Create professional movie recap videos with AI story analysis, scene detection, Burmese translation, voice generation, subtitle editing, video editing, and TikTok/YouTube export tools.

## Private single-user access

The app supports one owner password. No public registration or multi-user accounts are required.

Set these variables on the backend hosting service:

- `ADMIN_PASSWORD`: your private login password. Keep it only in backend environment variables.
- `SESSION_SECRET`: a random secret of at least 32 characters. Do not reuse your Gemini API key.
- `FRONTEND_URL`: the exact deployed frontend origin, for example `https://your-app.vercel.app`.

Set this variable on the frontend hosting service:

- `VITE_API_URL`: the backend base URL, for example `https://your-api.example.com`.

The login uses a signed, HttpOnly session cookie. API routes for projects, history, and original-script extraction require a valid session. The Gemini API key remains on the backend as `GEMINI_API_KEY`.

After adding or changing backend variables, restart/redeploy the backend. Do not commit real passwords, session secrets, or API keys to GitHub.

## Project and history persistence

Project metadata and project history are stored in a JSON state file at `DATA_DIR/recapforge-state.json`. Set `DATA_DIR` to a mounted persistent disk path on the backend host. For example, on a Render service with a persistent disk mounted at `/var/data`, set `DATA_DIR=/var/data`. Without a persistent disk, the host may erase this file when the instance is replaced or redeployed. Video uploads and in-progress extraction jobs are temporary and are not restored after a server restart.

The app writes the state file atomically after project/history changes. Keep backups of the mounted data directory. This JSON-file storage is intended for this single-owner app and one backend instance; do not run multiple backend replicas against the same file.

Script Studio translations, Original Script items, and Scene Detector data are also retained in the current browser's local storage per project (with automatic migration from older tab-session storage). This browser-side data does not sync between devices and can be removed if the browser's site data is cleared. Source videos used for extraction and export are streamed to temporary storage and are removed after processing; generated exports are downloaded by the browser and are not retained as persistent project assets.

## Myanmar voice generation

The authenticated `POST /api/voice/generate` endpoint uses the `node-edge-tts` Node package and Microsoft Edge Read Aloud to return an MP3 stream for `my-MM-ThihaNeural` and `my-MM-NilarNeural`. It accepts `voice`, `rate`, `pitch`, `volume`, and Burmese `text`, and limits each request to 12,000 characters. Long scripts are split into smaller sentence-based synthesis requests and concatenated into one MP3 response. Voice Studio can play the returned audio and download the MP3.

Important: this is an unofficial integration with the Edge Read Aloud service, not the Azure Speech API. It has no guaranteed uptime, quota, or free-use entitlement. The service may rate-limit, block, or change its protocol. The first deployment must be tested with both Myanmar voices before relying on them for production. If the provider rejects a request, the app reports an error rather than pretending an audio file was created.

## Approved recap script styles

The Script Studio uses these 11 selectable styles:

1. Storytelling Style
2. Direct Narration Style
3. Action Style
4. Emotional Style
5. Mystery & Suspense Style
6. Comedy Style
7. Epic Fantasy Style
8. Revenge & Dark Style
9. Fast-Paced TikTok Style
10. Movie Recap Style
11. Story Recap Style

The selected style controls narration and translation wording only. It must never authorize adding events or changing facts from the verified Original Script. Original Script and Burmese translation remain separate. Script Studio can copy a style-aware ChatGPT translation prompt containing the extracted source items.

## FFmpeg video export

The authenticated `POST /api/projects/:id/export` endpoint accepts the original video as a streamed request body and renders a downloadable MP4 (H.264/AAC) or WebM (VP9/Opus). It supports 1–10 minute output limits, 720p/1080p, YouTube 16:9 and TikTok/Shorts 9:16 center-crop presets, and standard/high quality settings. The source video's original audio is retained.

**The backend host must have the FFmpeg executable installed and available on PATH.** This repository does not bundle a system FFmpeg binary. If FFmpeg is absent, the endpoint returns HTTP 503 with a clear setup error. Confirm the host's request-body size limit supports the 2GB upload cap and long-running requests; a hosting proxy may impose a lower limit.

The renderer can burn in prepared SRT subtitles, mix a generated Myanmar TTS MP3 with source audio, loop optional background music, and duck BGM while narration is present. It also applies brightness, contrast, saturation, blur, rotation, flips, zoom, position X/Y, a text watermark, and the newly added image-file logo overlay (PNG/JPEG/WebP). Scene-by-scene TTS alignment and every editor mask/crop control are not yet complete. Image-logo rendering and the full export flow still require end-to-end verification on the deployed backend with a real movie file.

## Cloudflare Pages frontend

The frontend is designed to run on Cloudflare Pages while the existing Node/Express + FFmpeg backend stays on its current host. The Pages Function in `functions/api/[[path]].js` proxies same-origin `/api/*` requests to the backend, including streaming video uploads and downloads.

### Deploy from GitHub without Cloudflare Dashboard

This repository uses the existing Cloudflare Pages Git integration. Pushes to the Pages project's configured production branch trigger production deployments automatically; pushes to other enabled branches create preview deployments. GitHub's commit checks show the Cloudflare Pages build/deployment status.

- Keep the existing Git integration; do not switch this project to Direct Upload or add a Wrangler deployment workflow.
- Use the Cloudflare Pages check on the relevant GitHub commit as the deployment status.
- The Pages build settings are Vite, `npm run build`, output directory `dist`, root directory `/`, and Node.js 24.
- Keep `VITE_API_URL` unset/empty so the browser uses the same-origin `/api` proxy.
- The Pages runtime variable `BACKEND_ORIGIN` must be set to the existing backend HTTPS origin. The backend `FRONTEND_URL` must include the exact Pages site origin. These runtime settings are not stored in GitHub and must already exist in the Cloudflare project for authenticated API features to work.

See [Cloudflare Pages deployment setup](docs/CLOUDFLARE_PAGES_SETUP.md) for the complete frontend/backend configuration. No Cloudflare API token or password is required for deployments through the already-connected Git integration.
