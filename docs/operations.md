# ThirdPass setup and operations

ThirdPass helps hackathon organizers set judging hours, manage rosters, and rehearse judge assignments. The Events workspace saves your own events in PostgreSQL. Demo offers two eight-team scenarios and a custom scheduler.

## Deploy the full app

Use a private GitHub repository. Keep the laptop database, local .env and organizer records on the laptop. The cloud app starts with a fresh database. Only the canonical production frontend is allowed to change events or subscribe to live updates.

1. Create a Neon Free project with an empty PostgreSQL database. Use the pooled TLS connection string from **Connect**. Store it only in the Railway service's `DATABASE_URL`.
2. Create a free Railway service for the private repository. Generate a public domain in Networking, and set `FRONTEND_ORIGIN` to the canonical Vercel HTTPS origin. If Vercel has not assigned the domain, use `https://pending.invalid` temporarily. Railway supplies `RAILWAY_PUBLIC_DOMAIN`, `RAILWAY_SERVICE_ID` and `PORT`. Deploy after the variables and domain are set. [railway.json](../railway.json) starts the API and checks database readiness. If the trial restricts outbound connections, check the workspace's GitHub verification status before retrying.
3. Import the same private repo at its root on Vercel Hobby. Use **Other** for the framework. [vercel.json](../vercel.json) runs the static build, routes portal navigation to React and proxies API requests. If the Railway host changes, update both the API rewrite and the WebSocket host in the security policy. The frontend build reads the public address from this file. Never add a database URL to the frontend.
4. Set `FRONTEND_ORIGIN` on Railway to the final Vercel origin, including `https://` and no path. Redeploy after changing it. This origin appears in judge and participant links. Serving previews from other domains does not authorize them to use production sessions.
5. Check `/healthz` and `/readyz` on Railway. The first is a process check. The second creates the schema on first use and verifies database access. Confirm the frontend returns 401 for a signed-out request to `/api/events`. Try `/#demo` in a fresh browser. Register a test organizer, generate a schedule, open a judge link in a separate session and confirm a completed visit appears on the organizer screen. Sign out and verify the session is invalid.

The frontend includes the synthetic walkthrough, which works while the API sleeps. The first visit to Events after inactivity can take longer. The free service runs one process with in-memory WebSocket subscriptions. Hosted requests allow two parallel optimizer jobs and limit events to 500 teams, 64 judges and 10 reviews per team. These are resource limits. Monitor free quotas, check the account plan when the trial ends and keep billing upgrades disabled. Git-linked production builds follow the main branch.

## Deploy privately on Windows

For a local event rehearsal with Node.js 20.19+ and PostgreSQL installed, run these commands in PowerShell from the repository root.

```powershell
npm ci
.\scripts\start-local-db.ps1
npm run release:local
npm run serve:local
```

The release command builds the UI, copies runtime files into a new folder under `.local/releases`, installs locked production packages and runs the [automated pilot](#run-an-automated-pilot) against that copy. A failed pilot leaves the last successful release selected. The connection string stays outside the release. The launcher reads the repository's `.env`. Use the local database script only with the bundled local setup.

Open [Events](http://127.0.0.1:4317/#events) on this computer. The private launcher binds the organizer to `127.0.0.1:4317` and the role portals to `127.0.0.1:4318`. It overrides any LAN listener settings. Use the links in a saved event for the correct role. Both addresses stay on this device. Keep the organizer port private. Sign in to access events.

After a reboot, start local PostgreSQL and run `npm run serve:local`. For an update, build the next release, stop the old server with Ctrl+C and launch the new one. A development server on port 4317 must also be stopped first. To start the preceding successful build, use `npm run serve:local -- --previous`. This switches application code only. Both versions use the same saved database. Releases older than organizer sign-in are blocked by the launcher.

Both listeners return `200` at `/healthz` while running. [Readiness](http://127.0.0.1:4317/readyz) checks the database and built dashboard and returns `503` when unavailable.

## Run the organizer dashboard for development

From the repository root with Node.js 20.19+ and npm installed, run:

```sh
npm ci
npm start
```

Open **Demo** and select [Schedule repair](http://127.0.0.1:4317/#demo) to walk through a judge departure or [Final round](http://127.0.0.1:4317/#demo/final-round) to explore matching. Both work without a database. Earlier `#rehearsal` links open Final round.

Choose a judge to simulate an absence. Compare the original plan with a five-minute extension, or rehearse swapping the second visits for teams 04 and 08 before judging starts. Each scenario shows the judge and time for every final visit.

## Organizer accounts

With PostgreSQL running, open [Events](http://127.0.0.1:4317/#events) and select **Create account**. Enter your name, email and a unique password of 12 to 128 characters. Save the password in a password manager. The local app does not send email or offer password recovery. Use **Sign out** when sharing a computer. A judge or participant opens their private link without an organizer account.

Older events have no owner and stay hidden until the local operator assigns them. On a laptop previously used by a single organizer, register that organizer and run the following in the repository root. Replace the sample email with the registered address. This assigns **all** unassigned events to that account. It leaves every assigned event unchanged. Refresh **Events** afterwards.

```powershell
npm run claim:local -- organizer@example.com
```

## Build a standalone demo

Run `npm run build:demo` and serve only `.local/showcase` at a static web root. The build runs the sample repair once with the optimizer. Visitors can preview it and switch roles. Final-round matching and custom scheduling run in the browser. No organizer API, access tokens or database are required. Keep the repository, local configuration and live event server separate from that web root.

## Save a judging event

On Windows with PostgreSQL installed under Program Files, run the following from PowerShell before starting the dashboard:

```powershell
.\scripts\start-local-db.ps1
npm start
```

The script initializes a separate PostgreSQL cluster in `.local/pgdata`, listens on loopback port 55437 and writes its generated connection string to `.env`. Run the same script after a reboot to start that cluster again. Both paths are Git-ignored.

Alternatively, set `DATABASE_URL` in the environment or in a project-root `.env` to a dedicated PostgreSQL database. The application creates its tables on the first request to the events API. Restart the app after changing the connection string.

Sign in and select **Create event**, set the date, judging window, minutes per visit, and reviews per team. Add roster rows manually or use the downloadable CSV template. The file uses a header of `type,name,from,until`. Team rows leave both time fields empty. Judge rows accept a single availability window on the event date in 24-hour local time. A blank limit uses the corresponding event boundary.

Review the roster before saving. A bad import leaves the draft roster intact. The event and roster are committed together, and the event has its own link for reopening after a refresh or restart.

## Generate the event schedule

Open a saved event and select **Generate schedule**. The timetable shows the start and end of every visit, its team, its judge, and which visit it is for that team. Filter by team to follow its path. When the roster cannot cover all requested visits, expand the shortfall summary to see which teams need more reviews. PostgreSQL stores the visits. Refreshing the event or submitting the request twice returns the same schedule.

Visits start on a grid anchored to the event start and have the configured duration. A judge must be available throughout a visit. Each team is available throughout the event, sees a given judge at most once, and can meet only one judge at a time. Visit numbers follow each team's own chronology. Teams can progress at different times.

The objective is to fit as many requested visits as possible and distribute them evenly among teams. The scheduler first chooses usable judge/time pairs. Each judge can see at most as many distinct teams as there are teams, and a time slot can host at most that many visits. If a chronological pass fills the request, the selection is complete. Otherwise a maximum-flow calculation finds the largest set of pairs under these limits.

The next step assigns a team to every selected pair using bipartite edge coloring. Judges and time slots are the two sets of vertices, and a team is a color. Reusing a color at either end would repeat a judge or double-book a team. Alternating paths allow assignments to move while preserving those rules. A final balancing step keeps the team totals within one visit of each other. No team exceeds the requested count.

The full-event tests compare coverage against a separate exhaustive solver on 1,944 small configurations. A larger fixture exercises 180 teams, 24 judges and 540 visits.

## Run live judging

Open a saved event, generate its schedule, then expand **Judge and team links**. Open each role in a separate tab for a local rehearsal. Give individuals only their own links. The link contains a bearer credential in the URL fragment, and the client presents it to the portal API in an authorization header.

The judge sees the next team, its table and its scheduled window. **Report delay** flags the visit for the team and organizer. **Mark complete** records a timestamp once, including after a retried request. The participant sees their next judge and progress towards the event's review target. Table numbers follow team roster order. WebSocket notifications refresh open screens after a change; reconnecting clients reload their current view.

## Recover a schedule when a judge leaves

1. Judges can tap **Start visit** to protect a visit currently underway. They can still mark a visit complete directly.
2. In a scheduled event, open **Recover schedule**, select the departing judge, and set **Unavailable from**. The time starts at the event opening so you can rehearse a no-show. For a mid-event departure, enter the actual local time.
3. Select **Preview changes**. Review the proposed judges and times, protected visits, and any outstanding reviews. **Discard preview** leaves all assignments in place.
4. Select **Publish changes** to update the timetable and notify the portals. Published departures last through the end of judging. If a judge starts, delays, or completes a visit while you are reviewing changes, refresh the preview before publishing.

Recovery preserves all appointments starting before the selected time, even if they still await a completion tap. It also preserves visits marked in progress or complete. A delayed visit remains eligible for reassignment until it starts. The summary counts assigned visits, including these protected appointments.

The planner keeps eligible assignments and tries to fill gaps directly. When this falls short of the capacity bound, it uses HiGHS in a worker thread to maximize scheduled reviews, then retain as many original team, judge and time combinations as possible. One variable represents a potential team, judge and time combination. Constraints enforce availability, review targets, distinct judges and one visit per team and judge per slot. Problems above 30,000 variables or without a proven optimum within the five-second solver limit use the direct plan, marked with a warning.

PostgreSQL stores a preview against a fingerprint of the schedule, visit states and recorded departures. Publication locks the event and visits, verifies the fingerprint and applies the changes in one transaction. Retrying a published preview returns success. Old visit IDs cannot update reassigned visits.

### Two phones on a local network

The organizer stays on the host computer at `http://127.0.0.1:4317`. For a trusted-network rehearsal, set the following in the project's ignored `.env`, replacing the example IP with the host computer's LAN address, then restart the server. The extra listener serves only the portal API and frontend. Give judges and teams the links generated in the organizer workspace.

```dotenv
PORTAL_HOST=192.168.1.20
PORTAL_PORT=4318
PORTAL_ORIGIN=http://192.168.1.20:4318
```

For an HTTPS deployment, proxy only the portal listener, including its `/live` WebSocket, and set `PORTAL_ORIGIN` to its HTTPS origin. Keep the local organizer listener private. On supported browsers, the mobile portal includes an install manifest and an offline message. Use **Remember link on this device** on a personal device to reopen the same role from the installed app. Recording a visit requires a connection.

## Simulate judge departures

Open a generated schedule and expand **Simulate judge departures**. Pick a time within judging hours, then select **Run comparison**. Each remaining judge leaves in a separate scenario. Earlier departures still apply. A judge with zero pending visits affected is included in the count.

For a walkthrough, open [the eight-team benchmark draft](http://127.0.0.1:4317/#events/example). Save it, generate the schedule, and run the comparison at **14:15**. This event has seven five-minute slots for each of four judges. Each team needs three distinct judges.

| Departure time | All teams covered with first available | All teams covered with ThirdPass |
|---|---:|---:|
| 14:00 | 0 of 4 scenarios | 0 of 4 scenarios |
| 14:15 | 2 of 4 | 4 of 4 |
| 14:20 | 4 of 4 | 4 of 4 |

At 14:00 the three remaining judges have only 21 slots for 24 visits. At 14:15, if Judge 1 leaves, first available moves two visits and drops one for Team 5. ThirdPass moves four visits and keeps all 24 scheduled. The extra moves are the cost of recovering coverage.

Both strategies use the same availability and protected visits. First available retains valid pending assignments, then fills gaps in team roster order using the earliest eligible slot and judge roster order for ties. ThirdPass runs the same pass and can use the recovery optimizer to reassign other pending visits. Its objective maximizes total visits first. The number of teams with every requested visit scheduled is a separate outcome. Actual completions are tracked in the live schedule.

The server reads one PostgreSQL snapshot and releases the connection before starting a worker. Results stream back one judge at a time. You can cancel a run. The simulation stores no previews and publishes no changes. If the live schedule changes, the dashboard marks the report as stale.

### Reproduce a comparison

Run the synthetic suite from the repository root, or use **Download report** to replay one dashboard scenario locally. Treat reports as private because they contain names, availability, visit states and the source schedule. The replay recalculates both strategies from the snapshot without accessing PostgreSQL.

```sh
npm run benchmark
npm run benchmark -- path/to/report.json
```

The default suite runs three departure times for each of three events with 8, 30 and 180 teams. Across the 114 synthetic single-judge departures, ThirdPass fully covered 110 cases and first available covered 107. These counts describe these fixtures only. All 72 cases for the largest event tied on full coverage.

Each table row aggregates one event, departure time and strategy. **Min teams** is the lowest fully covered team count across judges. **Moved** and **dropped** are totals across independent scenarios. A change of judge or time for the same team counts as one move. A visit with no replacement counts as dropped. Times measure one planning call per judge including any first solver load, excluding database, worker startup and network time. Hardware, warm-up and solver limits can affect results. Check the fallback count when comparing runs.

## Run an automated pilot

With local PostgreSQL running, use `npm run pilot`. The script builds the app, starts two temporary loopback listeners and creates a separate, randomly named database schema. To use a dedicated test database instead, set `THIRDPASS_TEST_DATABASE_URL`. The database role needs permission to create schemas.

The pilot connects four judge clients and eight participant clients over WebSockets. It checks access restrictions, reports a delay, completes the first three time slots, then publishes a recovery for Judge 1 leaving at 14:15. It compares all twelve itineraries with the new schedule, finishes the event and restarts the server to check persistence. It drops its own schema and writes a summary without access links to `.local/pilot.json` on success.

This exercises the actual APIs with simulated clients. Device usability and venue connectivity still need an in-person trial.

## Run the command-line example

From the repository root, run these commands with Node.js 20 or newer.

```sh
node demo.mjs
node demo.mjs --absent Asha
node --test
```

With all four judges, every team gets a visit. When Asha leaves at 4:45 PM, teams 01 through 04 have all seen Dev and Noor. Only Kabir can give them a third review. Kabir has three slots before 5 PM, so one team must wait.

Suppose Team 01 saw Asha and Noor earlier. Dev can now take Team 01. That leaves Kabir's three slots for teams 02, 03, and 04, and all eight teams finish by 5 PM. Run this comparison with:

```sh
node --test --test-name-pattern="Dev can give Team 01"
```

To try a different schedule, edit [the sample event](../examples/final-round.json). Adding a fourth start time of `17:00` lets Kabir finish the last review at 5:05 PM.

## How the final-round rehearsal works

The scheduler matches teams to open judge/time slots. A team can use a slot if it has never met that judge. When all eligible slots are taken, the scheduler tries moving an earlier team to another eligible slot. This finds the maximum number of final visits for the supplied times and judges.

The example assumes every team and every listed judge is available for every listed slot. The earlier visits are already complete.
