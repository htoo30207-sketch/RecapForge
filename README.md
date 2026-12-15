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
