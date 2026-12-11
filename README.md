# ThirdPass

ThirdPass schedules judging visits for hackathons. This first example covers the final round of an eight-team event. Each team has already met two judges and needs five minutes with a third.

## Run the organizer dashboard

From the repository root with Node.js 20.19+ and npm installed, run:

```sh
npm ci
npm start
```

Open [the local organizer dashboard](http://127.0.0.1:4317). The React screen calls the Express API to recalculate assignments with the same scheduler as the command-line example.

Choose a judge to simulate an absence. Compare the original plan with a five-minute extension, or rehearse swapping the second visits for teams 04 and 08 before judging starts. Each scenario shows the judge and time for every final visit.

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
