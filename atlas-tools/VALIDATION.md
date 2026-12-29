# Campaign validation and experiments

## What the results mean

**Health** evaluates a single fresh solo run. A pass applies only to the stated condition. A failure identifies a violated requirement or broken route. A review calls for interpretation. An unknown means the route has yet to demonstrate a goal. A timeout on one recovery strategy cannot establish that a save is unwinnable.

The full campaign requires all of the following in one world.

- Earn every quest ID through gameplay. Previously granted progress and inferred history do not count.
- Complete each building plan at least once. The runner remembers completed construction even if a building is destroyed later.
- Visit every region, claim regional rewards, record sightings and materials, collect regional sets and win the field guide encounters.
- Establish Home Vale and fully settle at least one additional outpost.
- Maintain a positive relationship and a negative relationship with two different towns simultaneously.
- Operate unattended for seven game days. This test requires residents, incoming food, meals, no net decline in available food, no hunger, housing or safety gaps, no roster changes and no destroyed buildings. The separate established-town preset retains a two-day checkpoint for comparisons. A seven-day pass applies only to the observed week.

[The fresh route](campaign.ts) begins on seed 5174 with both solo neighbors. It uses ordinary gameplay commands for the first tools, hunting, shelter, Fern, weaving and a circuit of the six regions. It builds a wall, storage crate and tower before metallurgy, recruits Reed and exercises diplomacy with a gift and an attack. The player works through stone equipment, a copper spear and a bronze axe, then faces a raid. Repelling a raid is distinct from earning the Ember Blade defense quest. The route covers part of the campaign. Timings use 20 ticks per second and omit human decision time. Quest gaps include other activities.

[The unattended trial](town-study.ts) advances the same world another 252,000 ticks without commands. It compares available food with starting stock. Supplies displaced into pending storage during destruction cannot feed residents until storage returns. A resident meal is observed when hunger recovers. The town preset is left twice: once undefended, where attackers overrun it, and once [staffed and defended](town-study.ts), where it must feed itself for the week. A result names the attack when stores were buried rather than eaten. The separate town preset and diplomacy scenario never satisfy fresh campaign requirements.

[Maintenance](maintenance.ts) observes active worker tools. A transition to zero durability records a break. Issuing another functioning tool of the same type after a break counts as a replacement, including after a gap with an empty slot. Durability recovery on the same item counts as a repair. Structure repairs count decreases in building damage or increases in wall health. These are observations, with no target counts. A run with no broken tools provides no evidence of autonomous replacement.

[Character control](control-study.ts) checks automatic transfer to Fern, one-food revival after a saved checkpoint, repeated falls and emergency recovery. [Delegator](delegator.ts) checks control of Fern while the founder delivers food.

[Recovery](recovery.ts) starts each case with a selected setback and uses ordinary gameplay commands to recover. The broken tool runs use seed 5174. The depleted home flint runs use seeds 1, 2 and 5174. The findings apply to these scenarios.

[Supply analysis](health.ts) starts with mapped yields and rewards. A recipe becomes available when every input has a source. Its output becomes another source. Repeat until no more products can be reached. Repeat separately without each external material to measure dependencies. This checks alternative producers and cycles. It assumes unlimited quantities, station access and unlocked rewards. A graph path alone cannot establish campaign completion.

## Playable milestones

Run `npm run checkpoints` to record the Traditional route and verify the continuation from each save. Production builds do this automatically. The [generator](checkpoints.mjs) writes a versioned index and the distinct paused saves to `dist/campaign/`. F8 fetches only the selected save and starts it at normal speed. A named checkpoint still loads paused. Restart checks the source hash to avoid replaying a different revision silently.

[Recorded actions](route-input.ts) let the [tests](checkpoints.test.ts) compare resumed gameplay with the uninterrupted route. The comparison includes time, inventory, equipment, skill XP, settlement milestones and quest history. The low-binding branch deliberately takes the last swings before repairing the axe. It must still support the next workshop. These are replay checks for the demonstrated route. They make no claim about unvisited quests or arbitrary player choices.

## Food and field dressing

[The food study](simulation.ts) compares a single worker’s first minute of foraging or farming with the time to dress the meat and roast it from one animal in each size class. The campfire is already lit. The reported hunting rates exclude finding, fighting and transporting game. Treat these as limits on processing capacity. They cannot establish long-term food sustainability.

## Social simulation

The [social study](social-study.ts) opens a disposable copy of the town preset on seed 5174. The five residents stand within speaking distance. The founder stays across the clearing and takes no actions. Advance only the social clock every 400 ticks for 30 game days. Count each incident between those residents once when it occurs, before normal memory limits can remove it. Events displays this full trace. The graph and reputation scores use end-of-month opinions. This measures what proximity allows under the social rules. It does not predict how often residents will meet while doing their jobs.

The Gossip view starts a separate copy. Two residents witness harm while others are away. The study brings a listener into range, passes a report to another resident, checks that a returning rumor and a repeated report do not increase confidence, then introduces the second witness. It switches control to the first witness, saves and reloads, and compares the listener’s opinions of the founder and that witness.

The eight checks appear in Health. One compares the retained social state before and after saving a full month of activity. The daily totals also appear in Simulations. Run `node --import tsx --test atlas-tools/social-study.test.ts` for the focused regression cases. The offline report uses only generated examples. No personal saves, multiplayer rooms or review files enter this study.

## Running and comparing

- Run `npm run atlas:health` to regenerate a report and inspect the campaign requirements. A confirmed failure exits 1. If there is no failure but campaign goals remain unresolved, it exits 2. A verified campaign with no failed checks exits 0. See `atlas-output/health.json` for individual results.
- Run `npm run atlas:check` for regression testing. It compares independent generations across time zones and rejects lost passes, missing checks and new failures against the named milestone. Known blockers remain visible even when the regression run succeeds.
- **History** loads a previous mechanics JSON locally. **Health** flags changes in quest and recovery timings, scaling curves and studies. Old snapshots without health data have no comparable route timings. There are no target time bands yet. Change the baseline deliberately with `npm run atlas:snapshot -- NAME` after reviewing a milestone.

## Trying a design

Open **Experiment** and select Copper ingot. Change the yield to 2 and apply. Inspect the downstream Bronze axe comparison. Save JSON, reset the draft and load the file to reproduce the comparison. The [example scenario](../examples/double-copper.json) performs this change. Files contain data only. Loading a file replaces the active draft. Applied changes survive tab switches inside the Atlas. Save before closing or reloading the page.

To model new content, add a recipe with a unique key and an output such as `sortedOre`. Enter `copperOre=1` as its input. Apply the edit and change an existing smelting recipe to consume `sortedOre`. Try a missing input or a cycle to see which dependent products have a broken chain.

The editor estimates sequential batch time, material demand, surplus and downstream recipe effects. It prefers existing hand recipes, then other existing producers, then draft alternatives. It lists alternatives without optimizing the choice. It does not run arbitrary new behavior, update live rules, simulate travel or modify saves. Run the campaign checks against implemented rules to verify actual play.

## Rival settlements

Seed 5174 follows a prepared town and both solo neighbors. Spring starts 80 ticks after dawn and ends at the first summer dawn. All four weeks share one world and the final sample of each week is the next boundary. The idle founder provides a comparison, with different starting supplies and defenses from the rivals. A separate 3,600-tick shortage clears initial enemies, empties both rivals’ wood, gives them fiber and limits timber to Whisperwood with three trees above the reserve.

Leader events count completed harvests and distinguish crossings, knockback, falls and respawns. Forest readings include regrowth and all actors. Positions sample once a second and on decisions and events. Stocks and survival sample every 600 ticks, at harvests and at the end. Local F8 history thins old samples and bounds each path and event list separately. Fast-forward can skip intermediate observations. Local recordings stay on the game origin and never enter a generated snapshot.


The first-winter check requires each rival to finish with more than half its opening winter population on their feet. It compares counts. New arrivals can replace departed residents. Check departures, downed residents, spoiled food, heated homes and pantry totals alongside this result. Only the player town receives the prepared-study setup. Neither rival receives winter supplies.

### Supplies and progress

The overview shows food, wood, stone, fiber, gold and materials held in the pack or storage at any sample. Wood and stone include their normal substitutes. Town targets apply to the four core supplies. Samples exclude goods in transit, pending overflow and distant containers.

Each season, shortage or local recording starts its own activity counters. The combat counters use actual monster HP removed and credit the finishing hit to the leader or to defenders (residents and towers). Movement counts walking steps before travel, so door transitions, rolls and respawns add no distance. Craft counts measure completed batches from hand crafting, workshop production, carts and armory orders. Cooking and drying count separately. Levels and equipped gear come from the live progression and equipment rules at each sample. The leader follows the active character. Older F8 observations have gaps where the recorder previously had no counter.
