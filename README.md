# Days Off & Remote Tracker

A personal iPhone app (installable web app / PWA) for tracking day offs and remote days.
No App Store, no developer account, nothing expires. Data stays on the phone.

## Rules

- Day offs are counted from **1 Jan 2027**, starting with **1** carried-over regular day.
- **Regular**: 25 per year, 25/12 ≈ 2.08 added on the 1st of every month.
  The balance so far (carryover + accrued − taken) must not go below **−10** (shown as a warning).
- **Carryover**: up to **5** unused regular days move to the next year. A deficit moves too.
- **Floating**: 1 per year. **Sick**: 10 per year. Both are available from 1 Jan and never carry over.
- **Remote**: at most **30** days in any rolling **365-day** window (the window ends on the chosen date).
- Every calendar day counts, weekends included. Half days count as 0.5.
- Balances "on a date" only count days on or before that date.

These are the defaults. Every number can be changed in the app under **Settings**
(saved with your data and included in backups). Defaults: `DEFAULT_RULES` in [src/logic.ts](src/logic.ts).

## Develop

```sh
npm install
npm run dev      # http://localhost:5173 (also reachable from the phone on the same Wi-Fi)
npm test         # rule tests
npm run build    # production build in dist/
```

## Install on iPhone

1. Push to `main` on GitHub. In the repo: **Settings → Pages → Source: GitHub Actions**.
2. When the workflow finishes, open `https://<user>.github.io/<repo>/` in **Safari** on the iPhone.
3. Tap **Share → Add to Home Screen**.

Updates: push to `main`. The app picks up the new version the next time it is opened
(sometimes it takes a second open). No reinstall needed.

## Backup

Data is stored only in the app on the phone. Deleting the home-screen icon deletes it.
Use **Backup → Export backup** now and then and save the file to iCloud Drive;
**Import backup** restores it.
