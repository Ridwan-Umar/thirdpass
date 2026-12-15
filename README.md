# ThirdPass

ThirdPass schedules judging visits at hackathons and project expos. When a judge leaves, the organizer can preview a repair, protect work already in progress and publish the changes to judge and team screens.

**[Open ThirdPass](https://thirdpass.vercel.app/)** · [Try a repair](https://thirdpass.vercel.app/#demo) · [Organizer sign-in](https://thirdpass.vercel.app/#events) · [Watch the short demo](docs/thirdpass-demo.webm)

![A repaired schedule for eight teams. Four visits moved and the twelve completed visits stayed in place.](docs/images/repaired.png)

## Try the demo

Open [Schedule repair](https://thirdpass.vercel.app/#demo), select **Preview repair**, then **Apply demo repair**. Four visits move when Asha leaves. Check the **Judge** and **Participant** views to see the updated itineraries. The 12 completed reviews stay in place.

Enter your counts in the [schedule builder](https://thirdpass.vercel.app/#builder) to preview up to 180 teams and 24 judges. Choose **Open full schedule** to adjust the time window. Select any team in the grid or list to see its itinerary. The examples use sample data and require no login.

## Run locally

[Setup and operations](docs/operations.md) · [Architecture and benchmarks](docs/engineering.md)

To run locally with Node.js 20.19+ and npm, run the following commands in the repository root.

```sh
npm ci
npm start
```

Open [Demo](http://127.0.0.1:4317/#demo). This example uses synthetic data and works without PostgreSQL.

1. Asha leaves at 14:15 with three visits left. Choose **Preview repair** to see why four visits need to move.
2. Choose **Apply demo repair**. Orbit moves from Noor to Dev, which frees Noor to see Bluebird. The grid marks the four changed visits.
3. Choose **See Prism’s visits**. Dev is now next at 14:20, followed by Noor at 14:30. Switch to **Judge** to see Noor’s itinerary.

The role previews are read-only. Demo changes leave saved events untouched. Switch from **Schedule repair** to [Final round](http://127.0.0.1:4317/#demo/final-round) inside **Demo** to see why a free judge may be ineligible for a team's last review.

## Run a saved event

Configure [local PostgreSQL](docs/operations.md#save-a-judging-event), then open [Events](http://127.0.0.1:4317/#events). Choose **Create account** or sign in. Create an event, import a CSV roster or enter teams and judges, and generate the schedule.

| Role | What the person can do |
| --- | --- |
| Organizer | Check coverage, filter the timetable, compare departures, preview repairs and publish changes |
| Judge | See the next table, report delays, start a visit and mark it complete |
| Participant | See the next judge, time, table number and progress toward the review target |

<p>
  <img src="docs/images/judge.png" width="280" alt="Judge screen during a visit">
  <img src="docs/images/participant.png" width="280" alt="Participant itinerary after a repair">
</p>

Organizers can only open their own events. See [account setup and older events](docs/operations.md#organizer-accounts) for migration instructions. Treat each private event link like a credential. The [private Windows release](docs/operations.md#deploy-privately-on-windows) runs the organizer and role portals on separate ports.

## How scheduling works

- **Generate** — Choose judge and time pairs with a chronological pass and a maximum-flow fallback. Assign teams using bipartite edge coloring and balance the review counts.
- **Repair** — Protect earlier, started and completed visits. Try the first eligible free slots, then use a HiGHS integer program in a worker thread when the easy pass falls short. Maximize scheduled reviews, then preserve as many existing assignments as possible.
- **Publish** — Check the schedule version and apply changes inside a PostgreSQL transaction. WebSocket messages prompt each client to fetch its own updated view.

## Measured results

| Reproducible check | Result |
| --- | --- |
| Single-judge departure simulations | All teams covered in **110 of 114** cases with ThirdPass and **107 of 114** with first available |
| Largest synthetic schedule | 180 teams, 24 judges and 540 visits over two hours |
| Automated local pilot | 12 connected portal clients, 24 visits completed, 4 visits moved, state preserved after restart |

These are synthetic tests. Coverage means every requested visit has a slot. The pilot separately checks completion. See [the fixtures, limitations and commands](docs/engineering.md#reproducing-the-measurements).

## Cloud deployment

The [deployment guide](docs/operations.md#deploy-the-full-app) covers the Vercel frontend, Railway API and Neon database. Open `/#demo` on the Vercel domain for a walkthrough without an account and `/#events` for the organizer workspace.

## Development

```sh
npm test
npm run benchmark
npm run benchmark:portal
npm run pilot
npm run test:ui
```

The PostgreSQL integration suite requires `THIRDPASS_TEST_DATABASE_URL`. The portal benchmark and pilot use a local database or a dedicated test URL. Browser tests default to installed Google Chrome. See [test setup](docs/engineering.md#browser-tests) for details.

The app uses React, JavaScript, esbuild, Express, PostgreSQL, WebSockets and HiGHS. [Server entry point](server.mjs) · [Database schema](db/events.sql) · [Organizer screens](web/events.jsx) · [Automated pilot](scripts/pilot.mjs)
