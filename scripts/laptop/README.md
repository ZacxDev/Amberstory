# Optional loopback mirror

For a laptop that already uses an SSH tunnel, keep its browser origin even when the workstation sleeps. The game, campaign checkpoints and artwork live on local disk. The workstation owns the room database. Solo saves stay in the browser.

Use Node 24, rsync on both machines and a known, authenticated SSH host. Copy `static-files.ts` and `scripts/laptop/` into a private installation directory, retaining the same paths. Run both programs with this directory as their working directory. Use a dedicated account directory and one sync process at a time. The SSH transport uses the system's normal host key database and ignores client configuration files.

1. Run `npm run build` on the workstation. Point `AMBER_SOURCE` to its public build directory, e.g. `user@host:games/amberstory/dist/`. Include the trailing slash.
2. Run `node scripts/laptop/sync.mjs` once before starting the server. Schedule the same command with a user timer. A 15-minute interval is sufficient. NetworkManager connections reported as metered defer the entire check.
3. For network features, forward loopback port 15174 to the workstation server with `ssh -NT -L 127.0.0.1:15174:127.0.0.1:5174 user@host`. The SSH session and local server run independently.
4. Run `node scripts/laptop/serve.mjs` as a user service. The defaults are `PORT=5174` and `AMBER_TUNNEL=15174`. Test on a free port first. Stop the original tunnel on 5174 only when it has no active sessions.
5. Check the title, `/api/config`, Atlas and a disposable solo profile. Stop only the upstream tunnel to check offline access. Multiplayer requires a live connection.

The updater verifies the file list and each file before atomically replacing `active.json`. It retains one previous generation and retries incomplete downloads at the next check. A fresh sync repairs missing or damaged files. A failed sync leaves the current release active. To return to a tunnel-only setup, stop the mirror and its timer and restore the original forward on the same address and port. Close all game tabs before testing a version change. Avoid clearing site data, which includes real saves.
