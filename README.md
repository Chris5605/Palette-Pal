# Palette Pal

Palette Pal is a mobile-friendly outfit color matcher for people with color vision deficiency. The first version supports an outfit photo (including mobile camera capture) or a manually selected clothing color, with suggestions tailored to the selected color vision profile. It does not yet include a live camera color identifier.

The closet is managed on its own **My Closet** page and lets users save item names, categories, approximate colors, and notes. Signed-in users can sync closet entries and a color vision profile through Supabase. The current browser also keeps a local copy for use when signed out or before account synchronization completes. The matcher has three modes: use an outfit photo, pick a color, or choose up to eight closet pieces. Closet-only matching does not require a separate base color. Selected item details are sent to Anthropic only with the match request. Optional photo color sampling estimates the color at the center of an image in the browser, then discards the source photo without saving or uploading it.

## Run locally

Requirements: Node.js 20.6 or later, an Anthropic API key with access to Claude, and a Supabase project for account sync.

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env`. Set `ANTHROPIC_API_KEY` to a private server-side key, and set `SUPABASE_URL` and `SUPABASE_ANON_KEY` to the public values for your Supabase project.
3. Start the app with `npm start`.
4. Open `http://localhost:3000`.

The API key is only read by the server; do not add it to browser code or commit `.env`. The default model is configured by `ANTHROPIC_MODEL` and can be changed to any Claude model enabled for your Anthropic account. For mobile camera capture, access the app over HTTPS when testing from a phone; browsers generally restrict camera/file capture features on insecure network origins.

## Supabase setup

Apply `supabase/migrations/20261205170812_account_data.sql` to the Supabase project through the SQL editor or Supabase CLI. The migration creates user-owned `closet_items` and `color_profiles` tables and enables Row Level Security so authenticated users can manage only their own rows.

In the Supabase dashboard:

1. Enable the Email authentication provider.
2. Set the local Site URL to `http://localhost:3000`.
3. Add `http://localhost:3000/**` to Redirect URLs.
4. Add the deployed Site URL and redirect URL after creating the Vercel deployment.

Users sign in with an email magic link. The app merges the browser-local closet with the account closet and removes duplicates by matching item name, category, color, and notes.

## Deploy to Vercel

Connect this repository to a Vercel project and deploy it as a Node.js app. Vercel detects the Express app in `server.js`; static pages and browser assets are in `public/`. The `postinstall` script copies the locally installed Markdown and sanitization browser bundles into `public/vendor/`, which is generated during deployment and is not committed. Configure `ANTHROPIC_API_KEY` as a server-side Vercel environment variable for the deployment environments where matching should be available. Do not prefix it with `VITE_`, `NEXT_PUBLIC_`, or another browser-exposed variable prefix.

On Vercel, configure `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `SUPABASE_URL`, and `SUPABASE_ANON_KEY` as server-side environment variables. Never configure or expose the Supabase service-role key in this browser app.

Closets saved in browser `localStorage` remain a local fallback. When a user signs in, the app synchronizes that local copy with the signed-in account. Items also remain in the account database after they leave one browser. Add the deployed origin to Supabase's Site URL and Redirect URLs before testing magic-link sign-in.

## Photo privacy

Photos stay in the browser until the user submits the form and checks the consent box. Before sending, the browser resizes and converts the selected image to JPEG. The app sends it to the server in memory, and the server forwards it to the Anthropic Claude API for analysis without writing it to disk. Anthropic processes API data under its own policies; review those policies before sharing personal photos. The app does not save photos or retain generated suggestions.

## Test

Claude returns three color suggestions with names, approximate hex codes, and short pairing reasons using Anthropic's structured JSON output. Palette Pal displays them as color swatches alongside Markdown-formatted advice, rendered with locally served Markdown and HTML-sanitization libraries; no third-party CDN is used.

Run `npm test` to exercise the app route, input validation, photo consent requirement, Markdown/sanitizer asset serving, and missing-key behavior. Tests do not call the Anthropic API.