# Formal model trial: deliveries to a workshop

**Dropped, December 2026.** A [Quint](https://quint-lang.org) model of how a resident carries materials to an order was written, checked and replayed against the game. It matched the game and confirmed one real bug, but that bug was already suspected from reading the code. The model found nothing new, so by the rule agreed beforehand it was not kept.

## What was modelled

Two benches, two residents and the founder, a queue at each bench, and a store with some supplies lying outside it. Two recipes: a binding (2 fiber) and a fitting (ore and wood, then copper and wood after the first gear is made).

Each step was one game tick or one event: order, cancel, take over by hand, reassign, swap, pause, resume, raid, night ruin, rebuild, clear rubble, change job, fall, revive, change leader, leave town, save and load, time passing offline, first gear made.

Left out: walking, tools and worn-out tools, wood held in reserve, "maintain" and "process" orders, weaving by hand, gathering from living plants, full storage, defence and rescue detours, losing Ember's forge, old bench orders for forge parts, and shared worlds.

## What was checked

- Materials are never lost or duplicated, and a finished batch spends exactly its price.
- A load always has an order at a standing, unpaused bench. After a tick its carrier is present and working. Nobody carries two loads.
- A load never holds more than the current price allows, which is also what loading a save requires.
- If someone is free to work and an order can be supplied, some way to finish a batch exists.

With at most two orders placed per run, every reachable state was checked. Nothing failed once the bug below was fixed. That was 3,001,404 states, at most 22 steps from the start, in 5 min 47 s with 1.6 GB of memory. Runs with more orders were only sampled. Six errors planted in the model were each caught within 10 seconds.

600 random traces (24,000 steps) were then replayed in the real game, comparing the store, loose supplies, loads and queues after every step. All agreed with the fixed game.

## What it showed

The price of a fitting can change while a resident is already carrying ore for it, when the first gear is made or the forge is lost. If copper was in storage and a Tier 2 Hafting Bench or Leatherworker's Frame stood, the batch used up the ore as well as the copper, and checkpoints were refused until it finished. The load now goes back to storage. The regression test is in [craft-supply.test.ts](../craft-supply.test.ts).

## Compared with the random sequences

The [random sequences](../sequences.test.ts) could not reach this bug because their town starts with the first gear already made. In a scratch copy we made the bug possible there and added the first gear as an event. 280 sequences (about 3.5 minutes) still missed it, because the change has to land during the short time the ore is being carried. The model reports it in 6 seconds, but only because the price change was written into it after the suspicion was raised.

The model covered some situations the sequences rarely or never meet at their usual number of runs: pausing or swapping an order while its materials are being carried, the founder as carrier, and any fitting order. A bug planted in swapping was caught by the replay and missed by the sequences at 14 runs. They caught it when allowed up to 112 runs.

## If someone tries again

The model repeats the rules for choosing work and fetching supplies in a second language, and the replay needs its own code to place people and trigger events. A change to any of those rules means changing the model, that code and the saved traces. It would be worth another look for rules where many people act on shared state at once and the order matters more than it does here.
