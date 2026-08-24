# Fearless Falcons ScorePad

> **Start Fast. Score Fast. Sync Live.**

A production-oriented cricket scoring app for local, club, school and
tournament cricket — built with Expo, React Native, TypeScript, Expo Router,
Supabase (PostgreSQL + Realtime) and offline-first local persistence.

## Features

- **Fast match creation** — teams → format → playing XI → toss → start
- **One-tap live scoring** — runs, extras, wickets with contextual bottom sheets
- **Pure scoring engine** (`src/engine/scoring.ts`) — strike rotation, extras,
  fall of wickets, partnerships, targets and results; fully deterministic so
  undo = replaying the delivery log
- **Offline-first** — every delivery persists locally first; an ordered queue
  syncs idempotently to Supabase when connectivity returns
- **Realtime** — other devices follow live matches via Supabase Realtime with
  LIVE / SYNCING / OFFLINE status
- **Professional scorecard** — batting, bowling, extras, FOW, partnerships
- **PDF export** — A4 scorecard via `expo-print` (branding slots reserved for
  authorised logos, e.g. a governing body mark)
- **Player profiles, career stats, trends, rankings, achievement badges**
- **Teams & tournaments** — squads, points table with NRR

## Project layout

```
supabase/migrations/   SQL schema + policies + realtime publication
lib/supabase.ts        Existing Supabase client (source of truth)
src/engine/            Pure cricket scoring engine (no UI imports)
src/services/          Data access, sync queue, stats, badges
src/hooks/             Live-match controller + data hooks
src/app/               Expo Router screens ((tabs) + stack routes)
src/components/        UI components (scoring, scorecard, pdf, ui)
```

## Setup

1. Install dependencies

   ```bash
   npm install
   ```

2. Configure environment — copy `.env.example` to `.env` and fill in:

   ```
   EXPO_PUBLIC_SUPABASE_URL=...
   EXPO_PUBLIC_SUPABASE_ANON_KEY=...
   ```

3. Create the database schema (one time):

   Open **supabase/migrations/0001_initial_schema.sql** in the Supabase SQL
   Editor and run it. This creates all tables, RLS policies (public read,
   open writes until auth is enabled), enables Realtime on match tables and
   seeds the badge catalog.

4. Start the app

   ```bash
   npx expo start
   ```

## Verification

```bash
npx tsc --noEmit   # type check
npx eslint src     # lint
```
