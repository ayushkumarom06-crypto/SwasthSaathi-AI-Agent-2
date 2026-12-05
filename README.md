# SwasthSaathi — Multilingual AI Health-Guidance Companion

> **Hackathon Theme 12: Agents for Social Good**  
> **Core Principle:** SwasthSaathi explains and guides in simple, everyday language — it **never diagnoses, prescribes, or changes medicine doses**. Always consult a qualified doctor.

---

## 1. Problem Statement & Target Community

Millions of families in low-income, rural, and semi-urban communities face compounding barriers when navigating healthcare:
- **Confusing lab reports & handwritten/printed prescriptions** full of English medical jargon.
- **Uncertainty about which type of doctor or public facility** (PHC, CHC, District Hospital, or specialist) to visit.
- **Missed public health scheme benefits** (such as AB PM-JAY, Jan Aushadhi generic pharmacies, maternal/newborn benefits, or dialysis programs) due to lack of awareness of eligibility and required documents.
- **Forgotten daily medicines** and difficulty coordinating care for elderly parents.
- **Language & literacy barriers** — most digital health resources are English-only and text-heavy.

---

## 2. Solution Overview

**SwasthSaathi** accepts **voice**, **photos/PDFs** (lab reports, prescriptions, medicine strips), and **typed text** in Indian regional languages and English. It turns complex health paperwork into clear, safe, actionable guidance using an **8-agent AI team** backed by Zod-validated tools and curated health knowledge bases.

### Priority 0 — Core Health Features (The Product)
- **Report Explainer**: Upload/snap a lab report → verify/edit **"Here is what I understood"** → receive color-coded + icon-labeled value cards (`In Range`, `Borderline`, `Outside Range`) with plain-language meaning and **Questions to ask your doctor**.
- **Prescription Explainer**: Plain-language medicine purpose, general safety precautions, pharmacist reminders, and a **printable medicine schedule**.
- **Care Navigator**: Recommends the appropriate doctor/facility type, provides a nearby-care visit checklist, and matches **16 curated public health schemes** with eligibility and document checklists.
- **Medicine Tracker**: Daily dose schedule, reminders, animated adherence ring, printable view, and a **Caregiver View** toggle.
- **First-Aid Guide**: Voice-first topic lookup with step-by-step instructions, "What NOT to do" warnings, read-aloud TTS, and immediate `108 / 112` emergency triggers.
- **Wellbeing Check-in**: Gentle, non-clinical support encouraging trusted family/community contact and Tele-MANAS (`14416`).
- **Multilingual Voice & Text**: Auto-detects language, supports 10 languages in UI + Web Speech API speech-to-text & text-to-speech with typed fallback.

### Priority 1 — Supporting Engagement Features
- **Modular Companion Rig**: One shared SVG rig rendered from config objects for 10 original companions (`Saathi the Owl`, `Bolt the Robot`, `Mitti the Cat`, plus 7 config-only variants), with live customization and strict **Serious/Care Mode** (never jokes during pain, illness, distress, or emergencies).
- **Brain Boost**: Daily 5-question general science & health-literacy quiz (105 seeded curated questions across 7 categories + AI-generated questions fact-checked by the Reviewer Agent), XP, levels, streaks, and badges.
- **Opt-In Leaderboard**: Privacy-safe community board (default private) showing only `(nickname, companion avatar, XP, league)` with profanity filtering.

---

## 3. Multi-Agent Architecture

```mermaid
flowchart TD
    U["User Input (Voice / Photo / PDF / Text)"] --> ST["1. Safety Triage Agent (Red-Flag Gate)"]
    ST -- "Emergency Detected" --> EM["Immediate Emergency Guidance + Disable Fun"]
    ST -- "Safe to Proceed" --> IN["2. Intake Agent (Structured JSON + Edit Confirmation)"]
    IN --> OR["3. Orchestrator Agent (Intent + Language + Distress Check)"]
    OR -- "report_explain / prescription_explain / wellbeing" --> EX["4. Explainer Agent (Function Calling: Reference Ranges & Medicines)"]
    OR -- "care_navigation / first_aid" --> CN["5. Care Navigator Agent (Function Calling: Schemes & First Aid)"]
    EX --> RV["6. Reviewer Agent (Safety, No-Diagnosis & Clarity Critique)"]
    CN --> RV
    RV -- "Revision Needed (max 2 rounds, 6 total turns)" --> EX
    RV -- "Approved" --> CM["7. Companion Agent (Fun vs Serious Tone)"]
    CM --> UI["Final Response + Value/Medicine Cards + Agent Trace Panel"]
    QZ["8. Quiz Master Agent (Brain Boost)"] --> RV
```

### Why Splitting Work Across Specialized Agents Improves Quality
1. **Fail-Safe Triage Isolation**: Running the `Safety Triage Agent` first (with deterministic red-flag pattern backup) guarantees emergencies immediately override downstream explanations and disable playful elements.
2. **Human-in-the-Loop Verification (`Intake Agent`)**: Extracting OCR/voice transcripts into an editable **"Here is what I understood"** card prevents misread lab numbers or medicine names from propagating into explanations.
3. **Grounded Tool Use (`Explainer` & `Care Navigator`)**: Each specialist uses Zod-validated model function calling (`lookupReferenceRange`, `lookupMedicineInfo`, `searchHealthSchemes`, `getFirstAid`) and cites exact knowledge-base entries rather than guessing.
4. **Independent Safety Gate (`Reviewer Agent`)**: Separating drafting from auditing catches diagnostic phrasing, dose-change suggestions, or confusing jargon before the user sees it (bounded to max 2 revision rounds and max 6 total turns).
5. **Full Observability**: Every agent turn (`agent_runs`) and tool invocation (`tool_calls`) is logged with inputs, outputs, status, and millisecond timings, and displayed in the UI's expandable **Multi-Agent Trace** panel.

---

## 4. Safety, Prompt-Injection Defense & Privacy

- **Zero Diagnosis / Zero Prescribing**: System prompts, tool schemas, and the `Reviewer Agent` enforce non-diagnostic, non-prescriptive explanations and always remind users to confirm with a doctor or pharmacist.
- **Emergency Escalation**: Red-flag symptoms (chest pain, breathing difficulty, stroke signs, severe bleeding, suicidal thoughts, poisoning, snakebite) trigger immediate emergency care guidance and helpline numbers (`108 / 112`, Tele-MANAS `14416`).
- **Prompt-Injection Protection**: All user text and extracted file contents are stripped of nested delimiters and wrapped in `<USER_DATA>` / `<DOCUMENT_DATA>` tags; agents are instructed to treat them strictly as untrusted data and never reveal system prompts or API keys.
- **Privacy & Supabase RLS**:
  - Every table enables **Row Level Security (`user_id = auth.uid()`)**.
  - Secrets (`LLM_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) live **only on the backend**; the browser uses only the Supabase anon key.
  - Uploaded medical files live in a private Supabase Storage bucket accessed via short-lived **signed URLs**.
  - `health_notes` require explicit user consent (`consentConfirmed: true`) and can be viewed, edited, or deleted anytime on **My Data**, alongside a one-click **Delete All My Data** purge (`DELETE /api/data/all`).
  - API rate limiting (`express-rate-limit`), security headers (`helmet`), and strict Multer file validation (JPEG/PNG/WebP/PDF, max 10 MB).

---

## 5. Local Setup & Running

### Prerequisites
- Node.js 20+ and npm 10+
- A Google Gemini API key (or OpenAI-compatible key)
- A Supabase project (optional for quick local preview; required for cloud auth, RLS persistence, and Storage)

### 1. Install All Dependencies
```bash
npm run install:all
```

### 2. Configure Environment Variables
```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```
Fill in `backend/.env`:
- `LLM_PROVIDER=gemini`
- `LLM_API_KEY=...`
- `LLM_MODEL=gemini-2.5-flash`
- `SUPABASE_URL=...`, `SUPABASE_ANON_KEY=...`, `SUPABASE_SERVICE_ROLE_KEY=...`

Fill in `frontend/.env`:
- `VITE_API_URL=http://localhost:4000`
- `VITE_SUPABASE_URL=...`, `VITE_SUPABASE_ANON_KEY=...`

### 3. Set Up Supabase Schema & Seed Data
In the Supabase SQL Editor (or Supabase CLI), run in order:
1. `supabase/migrations/001_initial_schema.sql`
2. `supabase/migrations/002_rls_and_views.sql`
3. `supabase/migrations/003_delete_all_data_and_triggers.sql`
4. `supabase/migrations/004_grants.sql`
5. `supabase/seed.sql` (seeds badges and 105 Brain Boost quiz questions)

To also create the Hackathon Demo User (`demo@swasthsaathi.local`) with dummy-only sample records:
```bash
npm run seed
```

### 4. Run Locally & Verify
Start both backend (`:4000`) and frontend (`:5173`):
```bash
npm run dev
```
Run the automated verification suites and production build:
```bash
npm run test:all
npm run build
```

---

## 6. Cloud Deployment Guide

### A. Supabase Cloud
1. Create a Supabase project, run the 3 migrations in `/supabase/migrations/` and `/supabase/seed.sql`.
2. Run `npm run seed` locally once (pointing `.env` at your cloud Supabase) to create the Demo User.

### B. Backend (Render or Railway)
1. Create a Web Service pointing to `/backend` (or root with `npm --prefix backend install` & `npm --prefix backend start`).
2. Set environment variables: `PORT=4000`, `NODE_ENV=production`, `FRONTEND_URL=https://your-frontend.vercel.app`, `LLM_PROVIDER`, `LLM_API_KEY`, `LLM_MODEL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.

### C. Frontend (Vercel or Netlify)
1. Set root directory to `frontend`, build command `npm run build`, output directory `dist`.
2. Set environment variables: `VITE_API_URL=https://your-backend.onrender.com`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, plus optional `VITE_DEMO_USER_EMAIL` / `VITE_DEMO_USER_PASSWORD`.

---

## 7. Hackathon Demo Script (3–5 Minutes)

1. **[0:00–0:45] Onboarding & Multilingual Home**
   - Open SwasthSaathi, show the persistent medical disclaimer banner and switch language to **हिन्दी (Hindi)** (or run through the 3-step Onboarding Wizard).
   - Point out the health-first Home Dashboard quick-action tiles and today's medicine reminders.
2. **[0:45–1:45] Hindi Voice + Lab Report Photo Intake & Editable Confirmation**
   - Go to **Ask**, click **Speak** (Web Speech API) and say in Hindi: *"मेरे पिताजी की शुगर और हीमोग्लोबिन की रिपोर्ट समझाइए और उनकी Metformin 500mg दवाई के बारे में बताइए"* (or type/speak alongside uploading a sample lab-report photo).
   - Click **Analyze Input**. Show the **"Here is what I understood"** (`UnderstoodInputCard`) where the user can inspect and edit any extracted lab value or medicine name before continuing.
3. **[1:45–2:45] Plain-Language Explanation, Value Cards & Agent Trace**
   - Click **Confirm & Explain**.
   - Show the simple Hindi explanation + click **Listen** for text-to-speech playback.
   - Highlight the accessible color-coded **Value Cards** (`In Range`, `Borderline`, `Outside Range` with icons + labels), the printable **Medicine Schedule**, and **Questions to ask your doctor**.
   - Expand **Multi-Agent Trace** to show judges each agent turn (`safety_triage`, `orchestrator`, `explainer`, `reviewer`, `companion`), the Zod-validated tool calls (`lookupReferenceRange`, `lookupMedicineInfo`), and timings.
4. **[2:45–3:30] Care Navigator & Medicine Tracker**
   - Open **Care Navigator**, search `"diabetes & senior care"`, and show the recommended facility type, visit checklist, and matching schemes (like **AB PM-JAY** and **PMBJP Jan Aushadhi**) with required documents and official verification notes.
   - Open **Medicine Tracker**, add a reminder, mark a dose taken to animate the **Adherence Progress Ring**, and toggle **Caregiver View**.
5. **[3:30–4:15] Companion, Brain Boost & Privacy Vault**
   - Briefly show **My Data** (explicit consent for health notes + **Delete All My Data**).
   - Click the floating **Companion** (demonstrating it stays in calm Care Mode on health screens, and customize its accessories/voice).
   - Open **Brain Boost**, answer one Daily Challenge question to show instant explanation + XP/streak, and show the opt-in privacy-safe **Leaderboard**.
