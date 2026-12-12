# ThirdPass

ThirdPass helps hackathon organizers set judging hours, manage rosters, and rehearse judge assignments. The Events workspace saves your own events in PostgreSQL. The separate sample rehearsal demonstrates final-round matching with eight teams.

## Run the organizer dashboard

From the repository root with Node.js 20.19+ and npm installed, run:

```sh
npm ci
npm start
```

Open [the local organizer dashboard](http://127.0.0.1:4317). The React screen calls the Express API to recalculate assignments with the same scheduler as the command-line example.

Choose a judge to simulate an absence. Compare the original plan with a five-minute extension, or rehearse swapping the second visits for teams 04 and 08 before judging starts. Each scenario shows the judge and time for every final visit.

## Save a judging event

On Windows with PostgreSQL installed under Program Files, run the following from PowerShell before starting the dashboard:

```powershell
.\scripts\start-local-db.ps1
npm start
```

The script initializes a separate PostgreSQL cluster in `.local/pgdata`, listens on loopback port 55437 and writes its generated connection string to `.env`. Run the same script after a reboot to start that cluster again. Both paths are Git-ignored.

Alternatively, set `DATABASE_URL` in the environment or in a project-root `.env` to a dedicated PostgreSQL database. The application creates its tables on the first request to the events API. Restart the app after changing the connection string.

Open **Events → Create event**, set the date, judging window, minutes per visit, and reviews per team. Add roster rows manually or use the downloadable CSV template. The file uses a header of `type,name,from,until`. Team rows leave both time fields empty. Judge rows accept a single availability window on the event date in 24-hour local time. A blank limit uses the corresponding event boundary.

Review the roster before saving. A bad import leaves the draft roster intact. The event and roster are committed together, and the event has its own link for reopening after a refresh or restart. Full-round scheduling for these saved events is the next milestone.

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

To try a different schedule, edit [the sample event](examples/final-round.json). Adding a fourth start time of `17:00` lets Kabir finish the last review at 5:05 PM.

## How scheduling works

The scheduler matches teams to open judge/time slots. A team can use a slot if it has never met that judge. When all eligible slots are taken, the scheduler tries moving an earlier team to another eligible slot. This finds the maximum number of final visits for the supplied times and judges.

The example assumes every team and every listed judge is available for every listed slot. The earlier visits are already complete.
