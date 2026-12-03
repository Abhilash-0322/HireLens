# HireLens

A local interview workspace with account login, private MongoDB transcript storage, a technical rubric, suggested follow-up questions, and timestamped quote highlights.

## Run locally

Requires Node.js 22.12+, a local MongoDB service, and Chrome or Edge for tab audio. Install with `npm ci`, then launch with `npm run dev` and open [localhost:4173](http://localhost:4173). Create an account or sign in to view the demo interview and your saved scorecards.

The server connects to the local MongoDB instance at `mongodb://127.0.0.1:27017/hirelens` by default. Create an account on the sign-in screen. For live interviews, set `GEMINI_API_KEY` in the server environment. To enter the key without recording it in shell history, run the following from this directory in Bash:

```bash
read -rs -p 'Gemini API key: ' GEMINI_API_KEY
printf '\n'
export GEMINI_API_KEY
npm run dev
```

The server listens on loopback. It reads an optional ignored `.env` file for local configuration. For the production build, use `npm run build` followed by `npm start`.

## Interview flow

1. Start a new interview and allow microphone access. The app labels this source **Interviewer**.
2. Select **Browser tab** in the interview room. Choose the call tab and enable **Share tab audio**. The app labels this stream **Candidate**.
3. Select a finalized transcript row or a phrase within it and pin it with **Strong Signal** or **Red Flag**. Click a rubric evidence icon or a saved highlight to find the corresponding transcript segment.
4. End the interview to save the scorecard to your MongoDB account. Use **Export scorecard** for a Markdown file.

Gemini 3.5 Transcribe Live receives audio through the local backend. Gemini 3.5 Flash-Lite reads finalized candidate segments with recent interview context and proposes rubric updates and follow-ups. Interviewers can override the rubric boxes. Accounts use scrypt password hashes and HttpOnly cookies. Interview documents are scoped by account in MongoDB. Set `MONGODB_URI` to use another database, `SESSION_SECRET` for a stable signing key across restarts and server instances, and `COOKIE_SECURE=true` when serving over HTTPS.

## Checks

- `npm test` checks evidence attribution, manual rubric overrides, exact quote export, speech boundaries, and MongoDB account isolation with registration, login, and logout.
- `npm run test:browser` uses an installed Chrome to check transcript highlighting and export, simulated microphone and tab inputs with mocked provider events, scorecard persistence, and the mobile layout.
- `npm run build` builds the production client.
