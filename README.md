# Task board

React, TypeScript, Vite, dnd-kit and Supabase.

## Run locally
1. Create a free Supabase project.
2. Run `supabase/schema.sql` in the SQL Editor.
3. In Authentication settings, enable anonymous sign-ins.
4. Copy `.env.example` to `.env.local` and add the project URL and anon (public) key.
5. `npm install && npm run dev`

## Deploy (Vercel)
Import the GitHub repo, add the two variables from `.env.example`, deploy.
