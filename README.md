# StudentConnect: Student Well-being Support, Coordinated

A full-stack prototype turning a single student well-being request into one coordinated multi-department journey—with transparent, deterministic rules (`server/rules/`), checked urgency fairness, score-blind crisis care, per-department consent toggles, dependency-aware escalation, and a soft neumorphic interface.

> **Disclaimer:** Prototype with sample data. Not a medical or clinical service. In an emergency, contact the campus emergency number.

## Tech Stack
- **Frontend**: React (Vite), React Router, Axios, Recharts, Tailwind CSS
- **Backend**: Node.js, Express, Mongoose (MongoDB / embedded `mongodb-memory-server` fallback), JWT auth, `bcryptjs`, `node-cron`, `cors`, `dotenv`
- **Rules Engine**: Strictly deterministic JavaScript/TypeScript conditionals (`if/else`, keyword arrays, lookup tables, arithmetic) in `server/rules/` — zero AI/NLP/external APIs.

## Setup & Run
1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure `.env` (optional; defaults to `DEMO_MODE=true` and in-memory MongoDB if `MONGODB_URI` is unset):
   ```bash
   cp .env.example .env
   ```
3. Seed demo data:
   ```bash
   npm run seed
   ```
4. Start development server (serves both Express `/api/*` and Vite SPA on port `3000`):
   ```bash
   npm run dev
   ```
5. Run deterministic rules tests:
   ```bash
   npx tsx --test server/rules/rules.test.ts
   ```

## Fictional Demo Accounts (`Demo@2026`)
- **Students**: `ravi@studentconnect.edu`, `meena@studentconnect.edu`
- **Department Staff**: `counseling@studentconnect.edu`, `health@studentconnect.edu`, `residence@studentconnect.edu`, `affairs@studentconnect.edu`, `advising@studentconnect.edu`, `wellness@studentconnect.edu`, `security@studentconnect.edu`
- **Coordinator (Case Owner)**: `owner@studentconnect.edu`
- **Admin**: `admin@studentconnect.edu`
