# Suzuki Woodland on GitHub Pages

The files in this ZIP are ready for static hosting. The game runs without
configuration, and shows device scores until a shared leaderboard is connected.

## Connect the shared leaderboard

1. Create a Supabase project. Open SQL Editor, paste the contents of
   `leaderboard-setup.sql`, and click Run. This sets up a score table and the
   two narrowly scoped API functions. Rerunning this setup preserves scores.
2. In Supabase, open Connect and copy the Project URL and publishable key
   (it starts with `sb_publishable_`). Put them into the corresponding quoted
   fields in `config.js`. Use a publishable key in this public repository.
   Keep secret and service-role keys private.
3. Create a public GitHub repository such as `suzuki-woodland`. Upload the
   **extracted files** to the repository root and commit to `main`. The root
   should show `index.html`, `config.js` and the other files beside each other.
4. Open the repository's Settings → Pages. Set Source to Deploy from a
   branch, select `main` and `/ (root)`, and save.
5. Open the published Pages link. The Leaderboard should say Shared
   leaderboard. Submit a valid lap and check that it appears in another
   browser using the same link.

## Updating the game

Keep the same Supabase project and the same settings in `config.js` when
publishing new game files. Supabase stores the times independently of
GitHub Pages. The app displays up to 50 ranked riders per bike and can
look up your personal best by rider name even outside those ranks.

The leaderboard is public and intended for a playtest. It validates score
fields and keeps the fastest time for a nickname and bike. It has no sign-in
or server-side replay verification. Existing times from the old Python
file or a device leaderboard do not transfer automatically.
