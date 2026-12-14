# BO

Group web app: smoke less, move the money into new hobbies, compete with friends.

- `app/` — React + TypeScript (Vite). `npm run dev` in `app/`; `?demo` runs on sample data.
- `supabase/migrations/` — database schema, allowance engine, RPCs (project `bo`, Mumbai).
- `supabase/functions/` — `quick-log` (Shortcut logging), `cal-feed` (calendar subscription), `push-send` (web push).
- Deploys to GitHub Pages on every push to `main`.
