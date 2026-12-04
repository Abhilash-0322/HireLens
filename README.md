# HireLens

**Live interview intelligence in the browser** — no install. Record from your microphone or a shared meeting tab, stream a labeled transcript, mark moments as you go, and share structured notes and AI evaluation reports when the interview ends.

Public landing page: [`/`](http://localhost:3000/) · Workspace: [`/app`](http://localhost:3000/app)

---

## Problem

Hiring panels and team leads run **back-to-back calls**. Notes end up scattered, debriefs start from memory, and there is rarely time to produce something shareable before the next candidate.

Typical pain points:

- Typing in a doc **pulls attention away** from the conversation  
- **Mic and video-call audio** never land in one timeline  
- **Decisions and action items** are delayed until someone rewrites messy notes  
- Stakeholders need a **durable record** without joining another tool or installing software  

### User story

> As a team lead on back-to-back interviews, I want to open a link, hit record, and get **clean notes I can share** before my next meeting starts.

---

## What HireLens solves

HireLens is a **browser app** (desktop **Chrome** and **Edge**) that:

1. **Captures audio** from the interviewer microphone and/or **shared tab audio** from the video call (`getDisplayMedia` / Web Audio).  
2. **Streams speech to text** over WebSockets with **speaker labels and timestamps** on each segment.  
3. Lets interviewers **mark evidence live** (strong signals, red flags, and timestamp bookmarks) against a **custom or AI-generated rubric**.  
4. Produces **scorecards and AI candidate reports** when recording stops, with **PDF exports** and **persisted Q&amp;A** over saved transcripts.  

Accounts, interviews, and chat threads are stored in **MongoDB** per user — suitable for private team use, not anonymous public links (shareable read-only notes can be added as a stretch).

---

## Features

### Capture & transcript

| Capability | Description |
|------------|-------------|
| **Microphone** | Interviewer audio from the browser |
| **Browser tab** | Candidate / call audio via tab share |
| **Live transcript** | Interviewer vs candidate labels, timestamps, interim “draft” lines while speaking |
| **Interview room** | Starts **empty**; demo session available under **Past interviews** |

### During the interview

| Capability | Description |
|------------|-------------|
| **Skill rubric** | Default or AI-generated criteria; live coverage from Gemini + manual overrides |
| **Strong Signal / Red Flag** | Pin quotes from transcript lines into **Highlights** |
| **Mark moment** | One-click **live bookmark** at the current clock time; jump back later from Highlights |
| **Follow-up suggestions** | AI-proposed question from rubric gaps |
| **Autosave** | Logged-in users: transcript, pins, and reports sync to MongoDB during and after live sessions |

### After the interview

| Capability | Description |
|------------|-------------|
| **Past interviews** | Reopen saved scorecards |
| **Export transcript PDF** | Rubric, highlights, follow-up, and full transcript (same content as the legacy scorecard export) |
| **Generate report** | Structured **LLM evaluation** (summary, scores, recommendation, rubric assessment) |
| **Download Markdown / Download report PDF** | AI report exports |
| **Candidate report page** | Full report UI with evidence links into the transcript |

### Ask AI

| Capability | Description |
|------------|-------------|
| **Interview Q&amp;A** | Questions grounded in **one interview’s transcript** (full-context, not vector RAG) |
| **Citations** | Answers link to candidate utterances |
| **Chat history** | Multiple threads per interview, auto-saved after each turn |
| **Context** | Transcript, rubric, pins, and optional evaluation report |

### Product shell

| Capability | Description |
|------------|-------------|
| **Marketing landing** | Problem → solution story, feature overview, CTA to workspace (`/`) |
| **Auth** | Register / sign in, scrypt passwords, HttpOnly session cookies |
| **Navigation** | Home, Interview room, Candidate report, Past interviews, Ask AI |

---

## Stack

| Layer | Choices |
|-------|---------|
| **Frontend** | React 19, Next.js 15 (App Router), Lucide, `@react-pdf/renderer` |
| **Backend** | Next.js route handlers, Vercel WebSocket upgrade on `/api/transcribe`, **Gemini** |
| **Data** | MongoDB (Mongoose) — users, interviews, chat threads |
| **Speech / LLM** | `GEMINI_API_KEY` — live transcribe, rubric/evidence, reports, streaming Q&amp;A |

---

## Run locally

**Requirements:** Node.js **22.12+**, **MongoDB** (set `MONGODB_URI` in `.env`, or default `mongodb://127.0.0.1:27017/hirelens`), **Chrome or Edge** for capture.

```bash
npm ci
cp .env.example .env   # optional: set GEMINI_API_KEY, MONGODB_URI, etc.
npm run dev
```

- Landing: [http://localhost:3000/](http://localhost:3000/)  
- Workspace: [http://localhost:3000/app](http://localhost:3000/app)  

Create an account on first visit to the app. For live transcription and AI features, set `GEMINI_API_KEY` (see `.env.example`).

`npm run dev` runs a custom server; live audio uses **`/hirelens-ws/transcribe`** locally (production/Vercel uses **`/api/transcribe`**). Plain `next dev` will not stream transcription.

**Production build**

```bash
npm run build
npm start
```

### Environment

| Variable | Purpose |
|----------|---------|
| `GEMINI_API_KEY` | Live STT, rubric analysis, reports, Ask AI |
| `MONGODB_URI` | MongoDB connection string (see `.env.example`) |
| `SESSION_SECRET` | Cookie signing — required on Vercel/production |
| `COOKIE_SECURE` | Set `true` behind HTTPS (auto when `VERCEL` is set) |
| `PORT` | `next dev` port (default `3000`) |

---

## Typical flow

1. Open **`/app`**, sign in, click **Start live interview** (candidate name, role, question, rubric).  
2. Connect **Microphone** and **Browser tab** (share tab audio).  
3. Use **Mark moment**, **Strong Signal**, and **Red Flag** as the conversation runs.  
4. **End interview** — session saves for your account.  
5. **Generate report**, export **transcript PDF** or **report PDF**, or open **Ask AI** on the saved interview.

---

## Tests

```bash
npm test              # unit tests (evidence, reports, chat, speech, …)
npm run test:browser  # Playwright (landing, workspace, auth mocks, mobile layout)
npm run build         # Next.js production build
```

`npm run test:api` runs MongoDB auth/isolation tests (requires a local MongoDB instance).

---

## Repository branches

**`v9`** is the Next.js / Vercel branch. **`v8`** is the archived Vite + Express line.

---

## License

Private project — see repository owner for terms.