# Inventory & Sales System (white-label)

Next.js + Supabase. One codebase, rebranded per client by editing a single file.

## 1. Run it locally
1. Create a free project at supabase.com.
2. Supabase > SQL Editor: run `supabase/schema.sql` (then optionally `supabase/seed.sql` for sample items).
3. Supabase > Authentication > Users > Add user (email + password). This is the store login. In Authentication > Providers > Email, turn off "Allow new users to sign up" so only users you create can log in.
4. Copy `.env.example` to `.env.local` and fill in the Project URL and anon key (Settings > API).
5. `npm install` then `npm run dev` and open http://localhost:3000

## 2. Rebrand for a new client
Edit **`brand.config.ts`**: name, tagline, currency, colors, fonts (any Google Font name), corner radius.
Replace **`public/logo.svg`** with the client's logo (or change `logo` to another file name).

## 3. Deploy a new client (recommended: one Supabase project + one Vercel project per client)
1. Copy this folder (or make a git branch) and edit `brand.config.ts` + logo.
2. Create a new Supabase project for that client and run `schema.sql`.
3. Push to GitHub, import to vercel.com, and add the two env variables.
Each client then has fully separate data and their own web address.
