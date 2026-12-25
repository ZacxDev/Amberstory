# Testing playstyles

The Atlas asks a narrow question first. Can players who make different choices still reach a bronze axe? Each profile uses the same fresh solo seed, world clock and game commands. The reports describe scripted routes. They do not estimate how frequently a player will make each choice or how enjoyable a route is.

## Compare a pair

Open **Playstyles** in the offline HTML. Pick a row or use the two dropdowns. Start with these comparisons.

| Pair | Question | Controlled difference |
| --- | --- | --- |
| Settlement builder and Delegator | Can the founder work while Fern leads? | Delegator switches to Fern, assigns the founder to forage, verifies a food delivery, then switches back before metallurgy. |
| Settlement builder and Explorer | Does early travel change when a workshop becomes available? | Only Explorer takes the optional regional circuit before fortifying. Both may travel later. |
| Traditional and Careful trader | Can the player reach bronze on friendly terms? | Trade replaces a gift and an attack. Both trigger raid challenges. |
| Careful trader and Spend first | Does early buying compete with recruitment? | The careful trader reserves gold for Reed after planned timber sales. Spend first tries both offers. |

Explorer rescues Moss before gathering stone for the tower. Traditional builds the tower first and restores health from available food before the rescue. Both face two waves, equip the awarded bow and return home for metallurgy. Other profiles can take different routes.

All routes share the opening through Fern’s basket and much of the subsequent crafting and recruitment logic. A shared quest can come from the script itself. Shared steps are candidates for testing alternative routes, not evidence of a mandatory game rule. Neutral routes still hunt, equip guards and face environmental threats.

Timing compares newly earned quests in simulation ticks at 20 ticks per second. A dash means that route never earned the quest. Gold, food, relationships, skills and raid counts describe each script’s stopping point. They are not measurements at equal elapsed time. The Traditional result is captured before its seven-day endurance test. Other routes stop at bronze or after the final challenge. Only the Traditional route supplies evidence for the full campaign checks.

## Run and extend

- `npm run atlas:styles` runs the active routes and writes `atlas-output/playstyles.json`.
- `npm run atlas:styles -- builder` runs a single profile and writes `atlas-output/playstyle-builder.json`. Other IDs are `traditional`, `explorer`, `trader` and `spend-first`.
- `npm run atlas:check` validates the complete report and reruns it independently. A baseline or alternative that misses its goals blocks the check. A stress test can stall. Its reason and last earned milestone help distinguish a failed strategy from a defect.
- **History** compares profiles by stable ID in mechanics JSON snapshots. A change may affect the policy or the observed result. Earlier snapshots without profiles are supported.

To explore a new specialization, add its design question, success criteria, missing evidence and system links to `proposals` in [playstyles.ts](playstyles.ts). This gives it a visible place without simulated numbers. Farmer and Artisan are examples.

For an executable experiment, add a profile with a stable ID, a question and a concrete decision policy. Start with scope `probe`. Reuse [campaign.ts](campaign.ts) for the current bronze route. If a proposed role needs a different destination, add its own action sequence and goal checks, and compare only shared milestones. Use player commands in a fresh world. Record additional decision evidence in the observation before unattended time starts. Exercise the profile on its own and alongside existing routes to detect shared state. Promote it to `alternative` when its success conditions should block regressions.
