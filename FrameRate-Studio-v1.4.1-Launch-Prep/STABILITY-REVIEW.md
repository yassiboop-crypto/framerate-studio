# December 2026 stability update
This is a review build, not a production deployment.

## Changes
- Reset the review workspace when choosing a different film, while preserving the same-film draft and restoration.
- Prevent older asynchronous results from writing into a different account. Synchronize explicit collection resets with deletion markers; merge against the latest local edits. Cloud writes use an optimistic compare-and-update version check with bounded retries. No database migration is needed for the existing updated_at column. Older clients that still unconditionally upsert are not covered by the new concurrency protection.
- Preserve non-Latin film titles, distinguish remakes, correctly match literal tags, and replace invented personal fit percentages with general discovery until there are useful taste signals. Optional starter ratings are local to a browser profile, alongside imported library data.
- Clarify the distinction between local browser data, signed-in Supabase sync and optional AI requests.
- Bundle and pin browser libraries, compile Tailwind ahead of time, and replace inline executable handlers with an explicit UI action registry. Add CSP and response headers for Cloudflare static assets and Netlify; include movie data provider credits.

## Verification
- npm run check: 33 passing tests, including 23 added regression tests.
- npm audit: zero known dependency vulnerabilities at review time.
- Isolated headless Chromium with strict CSP: selected Blade Runner 2049, set rating to 1.0 and entered a craft note, selected Parasite; verified empty note and restored default 4.0 rating. Taste Lab displayed 12 starter films, accepted five ratings and applied them. No JavaScript or CSP errors observed in these flows.
- CI builds pinned vendor/CSS assets and checks for mismatches.

## Before merging or deploying
- Test two signed-in sessions against an isolated Supabase project with realistic account data, including concurrent edits, resets and account changes. Do not use production data in this test.
- Confirm the hosting configuration serves the new headers and that search, AI, trailer playback, import/export, and sign-in work with the intended provider configuration.
- Complete and review the legal drafts with the actual operator identity, privacy contact, retention/deletion process, jurisdiction and age policy. Do not publish them as final policies before owner review.
