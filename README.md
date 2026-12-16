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

The authenticated `POST /api/voice/generate` endpoint returns an MP3 for six voices:

- `my-MM-ThihaNeural` (Thiha) and `my-MM-NilarNeural` (Nilar) continue using the existing Microsoft Edge Read Aloud integration. Their provider path is kept separate from Gemini and their existing voice IDs remain unchanged.
- `Charon`, `Kore`, `Fenrir`, and `Puck` use Google Cloud Vertex AI Gemini 3.8 Flash TTS (`gemini-3.8-flash-tts`). Gemini returns 24 kHz mono PCM WAV; the backend combines chunk audio and uses FFmpeg/libmp3lame to create a 192 kbps MP3.

### Enable Gemini TTS on Render

Gemini 3.8 Flash TTS is called through Vertex AI with Google Cloud OAuth credentials; the existing `GEMINI_API_KEY` alone is not sufficient for this model. In the Google Cloud project:

1. Enable the Vertex AI API.
2. Create a service account and grant it the Vertex AI User role (`roles/aiplatform.user`).
3. Create a JSON key for that service account and store the entire JSON securely as a Render environment variable. Never commit it to GitHub or paste it into chat.

Set these backend environment variables on Render:

- `GOOGLE_SERVICE_ACCOUNT_JSON`: the complete service-account JSON contents (or its base64-encoded contents).
- `GOOGLE_CLOUD_PROJECT`: the Google Cloud project ID. This can be omitted if the service-account JSON includes `project_id`.
- `GOOGLE_TTS_LOCATION`: optional; `us` by default. Supported values are `us`, `eu`, and `global`.

The backend obtains and caches short-lived OAuth access tokens using the service-account key. The key remains server-side. The authenticated `GET /api/voice/status` endpoint reports whether the Gemini configuration is present without exposing credential values. After setting variables, redeploy the Render backend and check that endpoint. Then generate a short Burmese test with each of the four Gemini voices and verify the returned MP3 by listening to it.

The Gemini endpoint splits long scripts into small requests, joins their PCM audio, and converts the result to MP3. Voice rate, pitch, and intensity are sent as natural-language speech direction; Gemini may interpret these approximately rather than as exact numeric prosody controls. The service requires an active Google Cloud project with Vertex AI access and may incur Google Cloud charges. If credentials or permissions are missing, the API returns a clear error rather than falling back silently to another voice.

The Edge Read Aloud integration is unofficial, not the Azure Speech API, and has no guaranteed uptime, quota, or free-use entitlement. Thiha and Nilar remain on their original Edge TTS route.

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


## Cloudflare Pages frontend option

The frontend can be hosted on Cloudflare Pages while the existing Node/Express + FFmpeg backend stays on its current host. A same-origin Pages Function proxy forwards `/api/*` requests to the backend, including streaming video uploads and downloads, and avoids relying on third-party session cookies in the browser.

See [Cloudflare Pages deployment setup](docs/CLOUDFLARE_PAGES_SETUP.md) for the Pages build settings, `BACKEND_ORIGIN` variable, and required backend `FRONTEND_URL` update. This is a prepared deployment path; it is not live until a Cloudflare Pages project is created and configured.
