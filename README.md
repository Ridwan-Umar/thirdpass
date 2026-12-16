# ThirdPass

ThirdPass schedules judging at hackathons and project expos. If a judge leaves early, organizers can preview which visits need to move. Judges and teams get the revised timetable through their existing private links.

[Live site](https://thirdpass.vercel.app/) · [Try the demo](https://thirdpass.vercel.app/#demo) · [Watch the 35-second walkthrough](https://thirdpass.vercel.app/thirdpass-demo.webm) · [Build a schedule](https://thirdpass.vercel.app/#builder)

[![ThirdPass homepage with the animated stopwatch and links to the demo and schedule builder](docs/images/home.png)](https://thirdpass.vercel.app/)

## Why move four visits when only three need a new judge?

In the [sample event](https://thirdpass.vercel.app/#demo), eight teams each need three different judges. Asha leaves at 14:15 with three visits left. Assigning the first available judge to each open visit leaves Prism one review short.

Select **Preview repair**. Moving Orbit from Noor at 14:20 to Dev at 14:30 frees Noor to review Bluebird at 14:20. Noor can then see Prism at 14:30. All 24 visits fit, and the 12 completed reviews stay in place.

![The repaired schedule highlights four changed visits and shows all eight teams covered](docs/images/repaired.png)

Select **Apply demo repair**, then **See Prism’s visits**. Switch to **Judge** to see the same change on Noor’s timetable. You can try this without an account.

<details>
<summary>Organizer screens and the original schedule</summary>

![Organizer sign-in](docs/images/sign-in.png)

![Organizer dashboard with a saved event in progress](docs/images/events.png)

![Original timetable with Asha’s three affected visits highlighted](docs/images/schedule.png)

</details>

<details>
<summary>Event roles and mobile timetables</summary>

![Organizer, judge and participant views on the landing page](docs/images/roles.png)

<p>
  <img src="docs/images/judge.png" width="280" alt="A judge can mark a table visit complete or report a delay">
  <img src="docs/images/participant.png" width="280" alt="Prism’s next judge is Dev, followed by Noor">
</p>

</details>

## How it works

| Component | Implementation |
| --- | --- |
| [Schedule generation](src/event-schedule.mjs) | Select available judge and time pairs, using Dinic’s maximum flow algorithm if the first pass falls short. Assign teams by edge coloring so a team never meets the same judge twice or has two visits at once. |
| [Schedule repair](src/recovery.mjs) | Keep earlier, ongoing and completed visits fixed. If direct replacements leave gaps, solve an integer program with HiGHS in a Node.js worker. Prioritize fitting more visits, then minimize changes. |
| [Publishing](src/recovery-api.mjs) | Check the preview against the current schedule inside a PostgreSQL transaction. Reject a stale preview if a judge has updated a visit. |
| [Live updates](src/live.mjs) | Notify connected screens over WebSockets. Each screen fetches its own updated data from the Express API. |

The React frontend loads the Three.js animation separately. The [stopwatch](web/stopwatch.js) sits above [metallic sheets animated with shaders](web/kinetic.js). Visitors can turn motion off, and the page uses a still image when WebGL is unavailable.

Vercel serves the frontend, Railway runs Node.js and Express, and Neon hosts PostgreSQL. See [architecture and trade-offs](docs/engineering.md).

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
- `npm run benchmark` compares two repair strategies across 114 synthetic judge departures. ThirdPass scheduled every requested visit in **110 cases**, compared with **107** for first available. Both methods covered all 72 cases in the largest fixture, with 180 teams, 24 judges and 540 requested reviews in two hours.

[Benchmark breakdown](docs/engineering.md#reproducing-the-measurements) · [Local pilot with 12 simulated clients](docs/operations.md#run-an-automated-pilot) · [Deployment guide](docs/operations.md#deploy-the-full-app)
