# Reading the Amberstory mechanics graph

Start with **Crafting**. Select `recipe:hand:axeHead` in the catalog and follow the incoming edge from `material:flake`. A second incoming edge on the flake leads to the knapping recipe. Follow an outgoing edge from the head to a complete assembly. Each assembly variant records its material costs, first-use lifetime and duration in simulation ticks. Ingredient quantities live on the recipe, so an input shared by multiple recipes has only one node.

## How to read the evidence

| Label | What generated this link |
| --- | --- |
| Declared | A registry key or game API supplied the relationship. Examples include assembly inputs, weapon attributes, building stages and rewards. |
| Observed | A seeded game fixture or a measurement exercised the rule. Results depend on the starting state. |
| Verified | A supplied journey used real commands and asserted that a new quest was recorded. See [journeys.ts](journeys.ts). |
| Inferred | A source pattern, module import, filename or scenario association suggested a relationship. Static links can miss computed names or include incidental references. |
| Annotated | A human supplied a design association or an adapter for an implicit mechanic. See [domains.ts](domains.ts) and [graph.ts](graph.ts). |

Source links identify the declaration, probe fixture or supporting module. The first occurrence is retained when multiple sites support the same directed relationship and evidence label. Computed definitions may point to a shared factory rather than a unique literal. The graph currently uses the TypeScript parser to index source declarations and syntactic references. It does not attempt whole-program data flow or assume that finding a test means the test ran.

## Depth and coverage

All four depth fields are raw counts. Compare the same field over time and inspect the underlying nodes before deciding what to expand.

- **Progression** counts distinct linked quest milestones. Membership can come from curated themes, a quest’s primary classification or a literal reward call in an associated module. A quest can belong to multiple systems.
- **Choices** counts catalog records in the option kinds in [graph.ts](graph.ts), including materials, jobs, recipes, encounters, skills and command branches. This is a measure of breadth. The three possible cords for one tool give three assembly records. Their strategic value requires playtesting.
- **Dependencies** counts direct upstream systems in the reviewed design overview. For a code-derived comparison, inspect the system’s `ruleInputSystems` and `codeImportSystems`. The former lists distinct systems contributing production inputs, gates, rewards, hosting and related rule edges. The latter lists distinct systems whose annotated implementation modules the system references through value imports. Type-only imports are excluded. The snapshot totals `crossSystemRuleEdges` and `crossSystemImports` count distinct relationships at the detailed node level, so multiple edges can connect the same system pair.
- **Scaling** counts reviewed rule symbols found in their implementation modules, including functions that affect rates, levels, thresholds or capacities. The charts separately show measured effects at explicit inputs.

Coverage reports distinct associated source files and scenarios. A test file with twenty assertions counts once. Its assertion-site count is syntactic, so loops can execute one site many times. A scenario can belong to a second system through a linked test file. Opening quest coverage counts distinct associated quests returned by the initial displayed objective, including custom playtest guidance where present. See verified journeys for subsequent quest milestones. A review finding calls out missing evidence and does not establish unreachability.

## Unlock and economy checks

The generator opens each playtest fixture, evaluates available buildings, jobs and armory orders, and removes one quest-history entry at a time from a disposable actor. If an available action becomes unavailable, it records a directed **enables in a preset** edge. The source identifies a witness fixture. A different route or a legacy save may satisfy the same gate another way. **Listed before** links preserve chapter reading order only. Neither relationship is a general dependency proof.

The economy check looks for materials missing a producer or consumer in mapped recipes, resource yields, grants and construction costs. Combat drops, starting inventories, one-off actions and market purchases can legitimately explain an apparent gap. A direct material edge does not imply unlimited supply.

## Extending the extractor

1. Prefer an existing typed game registry. Add a new adapter only for a new family of rules.
2. Assign stable IDs independent of display labels. Specify the evidence source for each relationship and add a regression case in [graph.test.ts](graph.test.ts).
3. Add new modules and scaling symbols to [domains.ts](domains.ts). Missing annotated modules and symbols fail extraction.
4. Run the atlas checks twice on unchanged inputs before comparing snapshots. Changes to annotations or extraction logic can change reported counts even with identical game rules. Compare both source and generator hashes.

## Production plans

Select a recipe to see the ordered steps and input totals for one completed batch. [Production planning](production.ts) expands intermediate parts, rounds up to whole batches and reuses surplus within the plan. If several recipes produce the same material, it prefers hand preparation and then stable ID order. Other producers are listed in the record. A cycle in the selected route is a blocking finding.

The totals use base work ticks. They exclude stations, fuel, travel, resource gathering, repairs, parallelism, existing stock, reclaimed parts and skill modifiers. Items with no mapped manufacturing recipe are counted as raw inputs. The cart requires two physical wheels in addition to its cost record. This requirement is annotated from the cart logic and tested by a journey. A separate seeded harvest observes hides and sinew from a boar. A confirmed link means the assertion or measurement succeeded in its particular scenario.
