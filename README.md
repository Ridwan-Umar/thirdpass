# ThirdPass

ThirdPass schedules judging at hackathons and project expos. Organizers enter a team roster and each judge’s availability. Judges and teams follow their own schedules through private links.

[Live app](https://thirdpass.vercel.app/) · [Interactive demo](https://thirdpass.vercel.app/#demo) · [Schedule builder](https://thirdpass.vercel.app/#builder) · [Video walkthrough](docs/thirdpass-demo.webm)

## What happens when a judge leaves early?

In the [demo](https://thirdpass.vercel.app/#demo), eight teams each need three different judges. Asha leaves at 14:15 with three visits left. Assigning the first available judge to each open visit leaves Prism one review short.

Why move **four** visits when Asha only had three left? Select **Preview repair** and look at Orbit. Moving its visit from Noor at 14:20 to Dev at 14:30 frees Noor to review Bluebird at 14:20 and Prism at 14:30. All 24 visits fit, and the 12 completed reviews stay in place.

![The repaired timetable highlights the four reassigned visits and shows all eight teams covered.](docs/images/repaired.png)

Use **Apply demo repair**, then switch to **Judge** or **Participant** to see the updated itinerary. The demo runs without an account.

## How it works

| Component | Implementation |
| --- | --- |
| [Schedule generation](src/event-schedule.mjs) | Select available judge and time pairs, using maximum flow if the first pass falls short. Assign teams by edge coloring so a team never meets the same judge twice or has two visits at once. |
| [Schedule repair](src/recovery.mjs) | Keep earlier, ongoing and completed visits fixed. If direct replacements leave gaps, solve an integer program with HiGHS in a Node.js worker. Prioritize fitting more visits, then minimize changes. |
| [Publishing](src/recovery-api.mjs) | Check the preview against the current schedule inside a PostgreSQL transaction. Reject a stale preview if a judge has updated a visit. |
| [Live updates](src/live.mjs) | Notify connected screens over WebSockets. Each screen fetches its own updated data from the Express API. |

The frontend uses React and JavaScript, bundled with esbuild. Vercel serves the frontend, Railway runs Node.js and Express, and Neon hosts PostgreSQL. See [architecture and trade-offs](docs/engineering.md).

<details>
<summary>Judge and participant screens</summary>

<p>
  <img src="docs/images/judge.png" width="280" alt="A judge records a visit at Team 1’s table">
  <img src="docs/images/participant.png" width="280" alt="Prism sees its next judge after the repair">
</p>
</details>

## Run locally

With Node.js 20.19+ and npm installed, run these commands from the repository root.

```sh
npm ci
npm start
```

Open [ThirdPass locally](http://127.0.0.1:4317/). The demo and schedule builder work without a database.

To save events, set `DATABASE_URL` in a local `.env` file to a dedicated PostgreSQL database and restart the server. Open [Events](http://127.0.0.1:4317/#events) and create an organizer account. The API initializes the tables on first use. See [database setup and CSV import](docs/operations.md#save-a-judging-event).

## Tests and results

- `npm test` runs the Node.js tests. The scheduler is checked against exhaustive search on [1,944 small configurations](test/event-schedule.test.mjs). Set `THIRDPASS_TEST_DATABASE_URL` to include the database tests.
- `npm run test:ui` runs the [Playwright tests](e2e) in Chrome. See [browser setup](docs/engineering.md#browser-tests) for Chromium and local database options.
- `npm run benchmark` compares two repair strategies across 114 synthetic judge departures. ThirdPass scheduled every requested visit in **110 cases**, compared with **107** for first available. Both methods covered all 72 cases in the largest fixture, with 180 teams and 24 judges.

[Benchmark breakdown](docs/engineering.md#reproducing-the-measurements) · [Local pilot with 12 simulated clients](docs/operations.md#run-an-automated-pilot) · [Deployment guide](docs/operations.md#deploy-the-full-app)
