# Edu-Lib Nexus agent instructions

## Repository shape

- The main application is a React 18 + TypeScript + Vite frontend under `src/`.
- Use `@/` for imports from `src/`; keep route declarations in `src/App.tsx` and navigation metadata in `src/lib/navigation.ts`.
- Put reusable UI in `src/components/`, reusable state in `src/contexts/` or `src/hooks/`, and Supabase data access in `src/lib/services/`.
- The frontend uses TanStack Query for server-state caching and shadcn/ui-style Radix components from `src/components/ui/`.
- `backend/` is a separate Express service that receives RFID scans and publishes server-sent events. `bridge/` is a separate Node service that reads an Arduino serial port and posts scans to the backend.
- `supabase/`, `scripts/`, SQL dumps/migrations, and generated `dist/` output are operational or generated assets; do not modify them unless the task explicitly concerns them.

## Implementation conventions

- Preserve the existing TypeScript/React style and use functional components and hooks.
- Prefer an existing service module over adding direct Supabase queries in a page. If a service does not exist, add the smallest focused function to the appropriate file under `src/lib/services/`.
- Reuse the shared database interfaces and union types in `src/lib/supabase.ts`; do not duplicate table shapes in page components.
- Use `useAuth()` for role, user, and branch context. Admin data must remain branch-scoped unless the current user is the super admin; do not trust a client-selected branch for a normal admin.
- Preserve the three supported roles (`admin`, `student`, and `faculty`) and the existing protected-route behavior. Faculty currently shares the student route surface, so verify role behavior before changing routing or navigation.
- Use TanStack Query invalidation after mutations and follow the existing query-key conventions. Surface user-facing failures with the existing toast components rather than leaving errors only in the console.
- Use the existing Tailwind theme and shared UI primitives before introducing new CSS or dependencies. Keep responsive behavior consistent with the existing dashboard layout.
- Keep RFID event handling compatible with the backend SSE event types (`connected`, `scan`, `login`, `logout`, and `unregistered`) and preserve branch filtering.

## Security and configuration

- Never commit `.env` values, Supabase service-role keys, API secrets, credentials, or real user data. Frontend variables must use the existing `VITE_` convention; service-only secrets belong in the relevant service environment.
- Treat Supabase row-level security and server-side authorization as security boundaries. Do not weaken RLS or expose service-role credentials to browser code.
- Validate IDs, branch ownership, and mutation inputs at the boundary. Avoid logging tokens, passwords, service keys, or sensitive personal data.
- Do not hard-code new production URLs or credentials. Preserve the existing local defaults only when they are already part of the component/service contract.

## Verification

- Install frontend dependencies at the repository root with `npm install` and run the frontend with `npm run dev`.
- Run `npm run lint`, `npm run test`, and `npm run build` for frontend changes when practical; at minimum run the focused test plus lint/build for behavior or type changes.
- Backend dependencies are managed separately in `backend/`; run it with `npm start` from that directory. The RFID bridge is managed separately in `bridge/` and runs with `npm start` there.
- Add or update focused tests under `src/**/*.{test,spec}.{ts,tsx}` for behavior changes. Vitest uses the jsdom environment and `src/test/setup.ts`.
- Before finishing, inspect the diff and avoid overwriting unrelated user changes. Do not commit unless explicitly asked.
