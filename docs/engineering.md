# How ThirdPass schedules and repairs visits

## Architecture

The organizer and portal listeners run in the same Node.js process. The organizer signs in with an email and password. The [account routes](../src/auth.mjs) use salted scrypt password hashes. A seven-day HttpOnly, SameSite=Strict cookie carries a random session token. PostgreSQL stores a digest of that token and its expiry. Signing out deletes the session. The server filters the library by organizer and checks ownership before any event route, including schedule changes, simulations and invitation links. The separate portal listener mounts only role-scoped event routes. The [private launcher](../scripts/serve-local.mjs) keeps both listeners on the laptop.

```mermaid
flowchart LR
  O[Organizer dashboard] -->|HTTP| A[Organizer listener]
  J[Judge PWA] -->|Private link| P[Portal listener]
  T[Participant view] -->|Private link| P
  A --> E[Express event routes]
  P --> R[Role-scoped routes]
  E --> DB[(PostgreSQL)]
  R --> DB
  E --> G[Schedule generator]
  E --> W[Worker threads]
  W --> H[HiGHS and first available]
  E --> L[Live updates]
  R --> L
  L -. WebSocket refresh .-> O
  L -. WebSocket refresh .-> J
  L -. WebSocket refresh .-> T
```

Each client gets an opaque event topic from an authorized HTTP response. A WebSocket message says only that the client should refresh. The client reads the current state again using its own access rights. Reconnecting triggers another read. The in-memory topic map is local to one process, so multiple server replicas would need coordinated notifications.

## Three different scheduling problems

### Final round

[The rehearsal matcher](../src/schedule.mjs) builds a bipartite graph of teams and available judge/time slots. There is an edge only if the team has never met the judge. When all eligible slots are occupied, an augmenting path can move another team into a free slot. For T teams and E eligible edges, the matching pass takes at most O(T × E) time. Building eligibility also checks each team's prior judges.

### Full event

[The generator](../src/event-schedule.mjs) first tries chronological assignment. If it misses the upper bound, Dinic’s algorithm selects judge/time pairs. Each judge has capacity equal to the team count, each available pair has capacity one and each time slot has capacity equal to the team count. Flow stops at the total requested review count.

Each selected pair becomes an edge between one judge and one time. A team is an edge color. A proper coloring prevents two meetings with the same judge and two visits for one team at the same time. Alternating paths redistribute colors until team totals differ by at most one. The model assumes teams are present throughout judging and all visits have the same length.

### A judge leaves

[Recovery](../src/recovery.mjs) locks earlier visits and any started or completed visits. First available retains valid assignments and fills holes in roster order. If that misses the capacity bound, each feasible team, judge and time triple becomes a binary variable. Constraints enforce the remaining team target, distinct judges and time conflicts on both sides.

For P pending visits, each scheduled visit scores P + 1 points and each retained assignment earns one extra point. One more visit therefore outweighs every possible retention bonus. Maximizing visit count does not guarantee the greatest number of fully covered teams. Both outcomes are reported separately. Over 30,000 candidates or without a proven optimum within the solver budget, recovery returns the feasible first-available plan with a warning.

```mermaid
sequenceDiagram
    participant O as Organizer
    participant A as API
    participant W as Repair worker
    participant D as PostgreSQL
    participant P as Role portals
    O->>A: Preview departure
    A->>D: Read visits and judge availability
    A->>W: Solve from snapshot
    W-->>A: Changes and uncovered teams
    A->>D: Save plan and schedule fingerprint
    A-->>O: Preview
    O->>A: Publish plan
    A->>D: Lock event and visits, check fingerprint
    alt Visit state changed
        A-->>O: Conflict, refresh preview
    else Plan is current
        A->>D: Apply and commit once
        A-->>P: Refresh via WebSocket
        P->>A: Fetch updated itinerary
    end
```

A simulation takes a repeatable-read snapshot and releases the connection before solving. It streams independent cases and never writes a recovery proposal. Publication is a separate operation with a stored plan ID. The [database tests](../test/event-storage.test.mjs) cover stale previews and simultaneous publish retries.

## Reproducing the measurements

Run `npm run benchmark` to compare both strategies against the same saved assignments for every simulated departure. The [benchmark script](../scripts/benchmark.mjs) uses three times per event. Each column counts cases where every team has all requested visits scheduled.

| Teams | Judges | Departures | First available | ThirdPass |
| ---: | ---: | ---: | ---: | ---: |
| 8 | 4 | 12 | 6 | 8 |
| 30 | 10 | 30 | 29 | 30 |
| 180 | 24 | 72 | 72 | 72 |
| **Total** | | **114** | **107** | **110** |

There are three additional fully covered scenarios, a difference of 2.63 percentage points in this suite. The largest fixture tied every time. At the eight-team event's opening, one missing judge leaves only 21 slots for 24 visits. No reassignment can overcome that limit.

### Portal read performance

Run `npm run benchmark:portal` with local PostgreSQL. The [script](../scripts/portal-benchmark.mjs) creates a temporary schema, generates 540 visits and warms up all 204 role links. It measures five sweeps in batches of twelve and checks that each response belongs to the correct role. Timing includes the loopback HTTP request and JSON decoding.

The revised GET route loads identity and event metadata together and reuses a participant's table number. After schema initialization a participant read went from four SQL queries to two and a judge read from three to two. Across one 204-client sweep that removes 384 queries.

Three alternating trials on the same laptop produced these timings in milliseconds per request. Each build served 1,020 measured requests per trial.

| Trial | Prior median | Revised median | Prior p95 | Revised p95 |
| --- | ---: | ---: | ---: | ---: |
| 1 | 3.91 | 2.94 | 6.26 | 5.26 |
| 2 | 3.61 | 4.92 | 4.99 | 7.37 |
| 3 | 15.89 | 10.30 | 22.62 | 18.15 |

The prior release used commit `5e43551`. Machine load varied and trial 2 was slower after the change. The reliable result here is the lower query count. These runs do not establish a consistent latency improvement or a production capacity limit.

### Browser tests

Install development packages with `npm ci`. Run `npm run test:ui` with Chrome installed. To use bundled Chromium on another machine, run `npx playwright install chromium` and set `THIRDPASS_BROWSER` to `chromium`. The demo tests work without PostgreSQL. The live event test uses the local database or a dedicated `THIRDPASS_TEST_DATABASE_URL` and removes its own schema. To regenerate the images and silent recording, install the video encoder with `npx playwright install ffmpeg` and run `npm run demo:capture` with the database available.

The [browser suite](../e2e/judging.spec.mjs) exercises the demo repair, mobile filtering, simulation, role updates and publication. The [pilot](operations.md#run-an-automated-pilot) additionally verifies restart persistence. Both use synthetic events. Neither measures the experience of real attendees on a venue network.

## Hosted application

The [cloud configuration](operations.md#deploy-the-full-app) uses Vercel for static assets and same-origin HTTP requests. Railway checks the HTTPS origin, serves the API and accepts live connections directly from the frontend. Only an opaque notification topic goes to the socket. The demo runs from a sample event prepared at build time. Before handling sensitive real-world rosters, add account verification, password recovery and shared limits on sign-in attempts. Other priorities include expiring or revoking role links, tracking optimizer resource usage and testing backups and restores. The current portal can display an offline message, but visit updates require a live connection.
