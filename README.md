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

Script Studio translations, Original Script items, and Scene Detector data are also retained in the current browser's local storage per project (with automatic migration from older tab-session storage). This browser-side data does not sync between devices and can be removed if the browser's site data is cleared. Uploaded video files and generated MP4 files are not yet stored as persistent project assets.

## Voice generation status

The Voice Studio currently prepares the Burmese script and voice/rate/pitch/volume settings, but an audio-generation backend is not yet included. The listed Myanmar voice IDs are Edge TTS voice identifiers; their availability, free usage terms, and ability to generate downloadable audio must be verified in the deployment environment before claiming TTS is operational.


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
