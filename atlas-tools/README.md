# Amberstory Mechanics Atlas

The atlas is a static HTML file with inline artwork, data, styles and scripts. No server is needed. Open the downloaded file in a browser with JavaScript enabled. Source links point to the public main branch, so historical line numbers can move. Use the corresponding checkout when inspecting an older milestone.

Choose **System**, **Light** or **Dark** in the header. System follows your device. The viewer saves your preference when the browser allows local storage. SVG exports keep the active colors.

## With the game

The game server serves the Atlas at `/atlas`. **Settings → Atlas**, B and in-game references open a game dialog, preserving the source menu and scroll position. Solo time pauses. Multiplayer time continues. The reader loads the public JSON block of the same-origin report and runs the game’s own `atlas-client.js` in a separate document. Keep the server’s frame protections in place. Choose **New tab** for the standalone report and its optional private desk. While the game runs, the server checks the source every minute and rebuilds the Atlas at low priority once an edit has settled. A build takes a few minutes. The old copy stays up meanwhile and offers a reload when the new one is ready. If a build fails, the last good copy stays and the error is in the server's output. Set `ATLAS_WATCH=0` to build only on a visit.

Host both `atlas-output/index.html` and `atlas-output/mechanics.json` alongside the client. When a host has neither the tools nor a built report, the standalone route redirects to the published download. Visitors never start a build.

### Feedback and chat

On the computer running the server, the Atlas has a side panel. Visitors and downloaded copies never get it.

- **Feedback** in the header saves a note about the page you are on. Marks and notes on claims are saved the same way, as you make them. Everything goes to the ignored file `atlas-private/feedback.json`. Its marks are a claim review, so `npm run claims:review -- atlas-private/feedback.json` applies them. Remove a mark or note from the file once it has been dealt with.
- **Discuss this claim** opens a chat beside the page. **Add to my feedback** puts the answer’s suggested resolution in your note on that claim.
- **Dictate** turns speech into text in any of these boxes.

Chat and dictation need a study service of your own. Name it in the ignored file `atlas-private/chat.json` and restart the server:

```json
{ "url": "http://study.internal:8000/owner", "tokenFile": "~/.config/study/token" }
```

The server passes `health`, `threads`, `stream`, `chat`, `stop` and `stt` to that address with the token, which never reaches the browser. Without the file there is feedback but no chat. See [the server side](../atlas-desk.ts), [its tests](../atlas-desk.test.ts) and [the browser check](../atlas-desk-preview.mjs).

To link each claim to a page of your own, put an https address containing `{id}` in the ignored file `atlas-private/discuss-url`, or set `ATLAS_DISCUSS_URL`. A link then appears on every claim, or at the top of its chat, only when you open the Atlas on the computer running the server. See [the server](../atlas-serve.ts) and [its tests](../atlas-serve.test.ts).

## Explore

Every view has its own address, so Back, reload and bookmarks work. Breadcrumbs above the title lead back to where you came from. **Balance** and **Checks** in the header hold the measurement tabs.

- **Quests** opens first. It shows the main route as a trail of stops. Choose a stop to see its goals, the raw materials it takes and what it introduces: buildings, tools, materials and more. Choose any of those to see how to get it, what it leads to and how it compares with the real world. The small numbers are stops, so you can follow a material forward or back. The left and right arrow keys move between stops. The trail comes from the scripted route in [journey.ts](journey.ts).
- **Map** starts at Crafting. Select a system, then a record to see its inputs, outputs and evidence. Export the current diagram as an SVG.
- **Social** shows who trusts whom, the events of a simulated month, individual opinions behind each town reputation, and how witnesses share news. Select a resident on the graph, a day in Events, or a name in Reputation. [Study design](VALIDATION.md#social-simulation).
- **Health** shows campaign requirements, quest pacing, where a new player runs short, town endurance, the [progression rules](../progression-rules.ts), supply dependencies and recovery after mistakes.
- [**Playstyles**](PLAYSTYLES.md) compares fresh runs, checks recruitment and shows proposed specialist goals.
- **Experiment** edits production chains offline. Compare drafts side by side and share JSON files. See [validation criteria and a worked example](VALIDATION.md).
- **Insights** pairs observations from the current snapshot with playtest questions. Follow the links to inspect the recipes, simulation results and quest evidence.
- **Catalog** searches by name or ID. Try `recipe:bronzeAxe`, `quest:craft_pickaxe` and `preset:fresh`.
- **Sources** lists the historical claim behind each material and recipe, with citations, confidence and review status. The same panel appears on every covered record in the map. See [reviewing claims](#review-historical-claims).
- **Depth** compares progression, choices, dependencies and scaling in separate columns. Select a column to sort. Counts are proxies for comparing systems over time. See [measurement definitions and limitations](GRAPH.md).
- **Scaling** plots actual rule functions. Select a chart, expand Exact samples or export the SVG.
- **Simulations** shows seeds, assumptions and results. Scenarios include harvesting, combat, assembly, smelting, food, terrain, settlement pressure and Night Watch.
- **Audit** lists candidate gaps and verified quest journeys. Check the indicated source before interpreting a missing link as a bug.
- **History** accepts an older snapshot JSON for an offline comparison. Nothing is uploaded.

## Generate

Run from the game root after `npm ci` on Node 24.

| Command | Result |
| --- | --- |
| `npm run atlas` | Generate the interactive report and current data under `atlas-output/`. Compare to the latest named milestone. |
| `npm run atlas:styles -- trader` | Run one strategy. Omit the ID to run all profiles without the seven-day trial. |
| `npm run atlas:health` | Generate the report and return a nonzero status for failed or unresolved campaign requirements. |
| `npm run atlas:check` | Type-check, run atlas tests, validate IDs and graph links, and compare independent JSON and HTML fingerprints across two timezones. |
| `npm run atlas:browser` | Exercise an existing report in offline Chromium on a desktop and phone viewport. Requires Playwright Chromium. |
| `npm run atlas:simulate` | Update just `atlas-output/simulations.json`. |
| `npm run atlas:snapshot -- winter` | Create `atlas-history/winter.json` and point `atlas-history/latest` to it. Refuse to overwrite an existing name. |
| `npm run atlas:diff -- launch winter` | Compare two saved snapshots and write the report, target JSON and `changes.json`. Accepts paths ending in .json as well as milestone names. Omit the second argument to compare with the current game. |

Commit the named JSON and `latest` together. The launch milestone is the earliest source-controlled reference. Future commits can be checked out to regenerate any intermediate version. The workflow builds and compares a report for each pull request and push to main. Only a named milestone changes the long-term reference.

Set `ATLAS_JOBS=2` to run the long simulations side by side. The report is the same. The default of one leaves the rest of the computer alone.

## In CI

[The workflow](../.github/workflows/atlas.yml) runs the build, tests and reports on separate machines, and [ci-tests.mjs](../scripts/ci-tests.mjs) shares out the tests. Two machines in different timezones each generate a report. The last job, **verify**, fails unless every job passed and both reports have the same fingerprint.

Simulations that play a week take longest. A pull request plays them again only if [their inputs](inputs.mjs) changed since they last passed: every file they import, the locked packages or the version of Node. The code that builds and shows the report always runs. A push to main plays everything.

## Reproducibility

The source fingerprint includes the game root’s TypeScript, browser journeys, CSS, HTML and package manifests. The generator fingerprint covers atlas code, tests and styling. Both use sorted file names and LF line endings. Keep scratch scripts outside the game root. The snapshot includes no timestamps, local paths, branch names, credentials or machine stats. Images are part of the HTML fingerprint. The JSON and report intentionally differ when inputs or the comparison milestone change. The CLI compares canonical node contents including source positions. Moving a declaration alone can change a record. Link counts compare endpoints, relationship type and evidence, independent of line positions.

The scanner uses the TypeScript 6 compiler API under the alias `typescript-parser`. The game uses TypeScript 7 for type checking. The npm scripts select the game compiler explicitly because the two packages expose identically named executables.

## Review historical claims

Open **Sources**. Each card starts with a plain summary and one suggestion: keep it, correct the record, change the wording in the game, or change the game. **Suggested changes** lists only the claims where something should change. Open a card’s title to see that claim by itself with its sources and step to the next one. The suggestions are in [claims-advice.ts](../claims-advice.ts). They are advice from the agents who gathered the sources, not reviews. A test asks for a suggestion to be read again whenever its claim changes.

**In play order** follows one scripted playthrough of the main quests. Each stop lists its quests, what becomes available there and the claims about those things. The row of dots shows how many claims each stop holds and turns green when you have reviewed them all. **Most doubtful first** sorts the same claims by evidence. The stops come from the game’s own locks and recipes in [journey.ts](journey.ts), so new content finds its place by itself.

Choose **Review claims**. **Approve as it is** accepts the claim. **Ask for this change** puts the suggestion in your note, where you can edit it. **Something else…** starts an empty note. Then choose **Download review**. In the copy served with the game, marks are saved as you make them and there is nothing to download. Otherwise they stay in that browser until you download them. They are tied to the exact text and sources you read and are dropped if a claim changes.

The claims belong to Tangent (domain `amberstory`), and only you can set a review mark, on Tangent's claims page. Start the game server with `TANGENT_WEB_URL` set to the Tangent web app, and every claim in the Atlas it serves has a **Review in Tangent** link to that claim's page, only on the computer running the server. Or run `npm run claims:review -- FILE` from the game root: it checks the file, refuses it if any mark is out of date, and lists the marks to make there. Then run `ground/pull.sh`, `node --import tsx claims-doc.ts` and `npm run atlas`. Unreviewed claims carry a badge in every report, including published ones.

## Pictures

The Atlas embeds small copies of the game’s sprites from `thumbs.js`. [pictures.ts](pictures.ts) chooses the sprite for each record. After changing a sprite or a choice, run `node --import tsx atlas-tools/bake-thumbs.mjs` with ImageMagick installed. A test names any copy that is out of date.

## Optional local observations

Create an array of aggregate counts in the ignored folder `atlas-private/`, for example `atlas-private/counts.json`.

```json
[{"id":"quest:craft_pickaxe","attempts":12,"completions":9,"interruptions":4}]
```

Run `npm run atlas:private -- atlas-private/counts.json`. Open `atlas-private/index.html` and choose Audit. The only accepted fields are a known record ID and nonnegative whole counts. The report embeds those counts, so keep it private. No command reads raw playtest logs, worlds, browser sessions or save files. Named snapshots and CI artifacts are generated without observations.


## Playtest timeline

Balance → Simulations → Playtest timeline includes the automatic player, the prepared town and the unprepared town. Each trace uses seed 5174 and the real simulation. Inspect a point on the graph or move the range control to read the other metrics for the same tick. The town comparison uses elapsed time from the same starting tick. Save CSV exports samples from the selected run or pair.

My F8 playtest uses a separate numeric series in local storage on the game origin. It follows the active playtest when the game saves. Starting or loading another test resets the series. Reloading the same saved tick resumes it. The initial sampling interval is 300 ticks, with a current point on each save and progressive thinning to keep the series bounded. The generated Atlas never incorporates the player's saved game or local timeline. Run `node --import tsx atlas-links-preview.mjs` after building both the game and Atlas to verify the cross-tab flow.
