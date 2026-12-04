# Static demo site

A clickable, read-only copy of ThreatScan with sample data for a fictional company (Northwind), built as plain
files for GitHub Pages. The real interface runs in the browser and answers its `/api` calls from a recording of the
real app (`capture.json`), so there is no server, no AI calls and nothing can be saved.

Published at https://bhatisunil2706.github.io/threatscan/ from this repository's `gh-pages` branch, which holds only
the built site and the tour video.

## Updating the demo

1. Start the app with a fresh database and the demo data:

   ```bash
   # a clean database, migrated (npx prisma migrate deploy)
   # then the demo users (the first one is the Admin who owns the demo projects):
   #   maya@northwind.example (Admin), arjun@ (Security Champion), priya@ (Policy Manager),
   #   lena@ and tom@ (Developers), sara@ (Read Only), all with the password Demo-ThreatScan-2026!
   SEED_ADMIN_EMAIL=maya@northwind.example npm run seed:demo
   npm run build && npm start
   ```

   Add sample integrations in Dashboard → Integrations (an AI provider, GitHub with the org `northwind`, Jira and
   Slack). Use made-up values: the API masks them, and the demo never calls them. Generate or add one or two
   architecture diagrams so the Diagrams page isn't empty.

2. Record it (signs in as the demo Admin and visits every page, project, threat model and tab; about a minute):

   ```bash
   python demo/capture.py demo/capture.json --base http://localhost:3000
   ```

3. Build the site: `python demo/build.py demo/capture.json /tmp/site --base-path /threatscan`
   (needs `npm ci` first).

4. Replace the contents of the `gh-pages` branch with `/tmp/site`, keep `threatscan-demo.mp4`, and push. GitHub
   Pages republishes within a minute or two.

Check `capture.json` before publishing: it must contain only demo data. The build replaces `localhost` links with a
sample address and leaves out the CSRF token. Dates in the recording are fixed, so "2 days ago" slowly becomes
"3 months ago"; re-record every month or two.

## How it works

- `files/shim.tsx` replaces `fetch` for `/api/...`: GET requests are answered from `demo-data/` (an exact recording
  of the same path and query, or any recording of the same path), and every change is refused with "This is a
  read-only demo". Signing out just returns to the dashboard.
- `files/extra.json` adds responses the recording can't make, such as the GitHub repository list (the demo token is
  not real).
- `files/next.config.ts` switches the build to a static export under the base path (`/threatscan`).
- `build.py` copies the app, removes server-only parts (API routes, `proxy.ts`, registration and password pages),
  adds `generateStaticParams` for each recorded project and threat model, and builds into the output folder.

## Tour video

`threatscan-demo.mp4` (on the `gh-pages` branch) and `docs/images/video-poster.jpg` are made from the demo site:
`python demo/video.py /tmp/site OUT_DIR` records a scripted walk through the demo and adds captions.
