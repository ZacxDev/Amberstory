# Amberstory · Tactical play and town controls

**Approved design** · These values are first playtest targets. See the README for the current bindings and measured behavior.

## What changes in play

Keep holding attack for ordinary swings. Read the enemy’s tell, make space or guard at the right moment, then press attack during the opening for a stronger counter. Timing should make the biggest difference to the damage you take. Basic pickups and movement should stay responsive throughout a fight.

### Combat

- The current spear has nine ticks of base recovery at 20 ticks per second. Start with 15 ticks (0.75 seconds) between ordinary spear strikes. Give each weapon its own windup, hit and recovery, with a short visible readiness arc. Holding, double tapping and switching weapons must respect the same cooldown. Keep single-press throws.
- Use B for the existing roll. In melee, hold LT to guard toward the selected threat. Keep a short LT tap for lock and LT + Y for weapon mode. Give the chord priority and avoid starting a block when switching. Keep ranged aiming available. Offer rebindable keyboard actions and equivalent touch controls.
- Reward a dodge that avoids an actual hit or a well-timed directional block. Give the attacker a readable 0.6-second opening. A fresh, timed press gets one counter at roughly 1.75× damage and breaks the enemy’s stance briefly. A held attack continues normally. Guarding early consumes stamina, and holding guard indefinitely should fail against heavy attacks. Keep passive equipment parry rolls separate.
- Show attack direction and danger area with distinct shapes and poses. Respect reduced motion. No reliance on color or sound alone.

| Enemy | Tell and threat | Player response |
|---|---|---|
| Boar | Pawing and lowered head, then a committed straight rush. Close-range tusk sweep if crowded. | Sidestep after the line locks. Punish a miss or a collision with a solid obstacle. Back out of the sweep. |
| Wolf | Flanks before a pounce or snaps at close range. | Turn to face the flank and block the bite, or dodge across the pounce. |
| Slime | Compresses before a landing shockwave. | Leave the landing circle and close in while it reforms. |
| Spore cap | Swells before releasing a lingering cloud. | Break contact, move around the cloud and attack from a safe angle. |
| Shielded raider | Sets a frontal guard, then commits to a bash. | Flank the guard or punish the missed bash. |

Start with spear and boar. Check readability and timing on the tablet before tuning the remaining roster. In repeatable matched fights, aim for a practiced player to take no more than half as much damage than a player holding attack, with a faster win as well. Keep early enemies beatable for beginners.

### Stamina, rest and skill feedback

- Add 100 short-term stamina alongside daily rest. Start with costs of 10 per spear attack, 22 per roll, 5 per axe swing, 6 per pickaxe swing and about 20 for skinning a large boar. Charge sustained work as it progresses, including partial work. Respect tool quality, fitness and existing work-speed bonuses.
- Begin recovery after one second without heavy exertion. Start at 16 per second at rest and 8 while walking. At low stamina, slow heavy work and prevent unaffordable rolls or heavy attacks. Preserve walking, pickups, menus, food and escape routes. A held work order pauses and resumes safely.
- Add a visible daily-rest cost for heavy effort. Initial targets are 0.5–1 point per ordinary tree, 1–1.5 per stone deposit and 1 per large hide. Avoid double billing work already included in the activity calculation. Tune against full days and winters with actual resource requirements, for human and AI workers.
- Show a thin stamina meter near health and a brief cost indication. Keep the skill popup readable for its current duration, reduce padding to about 3 × 6 pixels, use a 5-pixel progress bar and merge repeated gains for the same skill.
- Add Atlas and local diagnostics for stamina spent, denied actions, time exhausted, counters, damage taken and work completed. Verify that older saves initialize stamina safely and multiplayer actions use the authoritative game clock.

### One action hub

Keep direct shortcuts for frequent actions. Hold Start for the hub and tap Start for Settings. Provide a persistent Menu button on touch and desktop, plus a configurable key. Keep keyboard shortcuts, on-screen access and existing controller bindings available. Use one icon grid with text labels, directional focus and B to go back. Put Build, Town, Diplomacy and Defense on the first screen with Character, Map, Party and Journal. Make all remaining actions reachable from there. Return focus to the launching control when a panel closes.

On entering a workstation in controller mode, select and scroll to the first compatible usable item in the player’s pack. If none fits, choose an available station action and say what is missing. Preserve deliberate focus across redraws. Keep Take All as the chest default.

### Resident priorities and deliveries

- When assigning a job to a resident with duties, offer Add or Replace. Add appends a fallback. Replace changes exactly one slot and preserves everyone else’s order. If only one duty exists, show it directly in the confirmation. With multiple duties, require a selection. Keep existing move-up, move-down and drag controls, and expose them on controller and touch. Prevent duplicates.
- Let a crafter with missing ingredients check reachable stores, materials in transit and existing reservations first. If the player has the shortfall, safely approach within interaction range and display a request with the resident, job and quantities. Wait or return to other work if the player leaves or combat starts. Avoid repeated interruptions.
- **Give** supplies the remaining ingredients for the next item. **Give All** covers only that resident’s remaining queued batch. Cap each material at the available amount in the player’s pack and subtract everything already committed. For example, three orders at two wood each with one wood delivered and four carried means Give transfers one and Give All transfers four.
- Use X on the focused request for Give, with a distinct selectable Give All action. Show both amounts before accepting. Require a fresh press so holding attack never authorizes a transfer. Support remapping and touch. Recheck ownership, range, capacity and the order when accepting. Keep excess inputs assigned to that order. Return unused materials on cancellation or reassignment. Never duplicate or destroy items across saves, disconnects or concurrent requests.

## Rollout after approval

1. Establish baseline fights and effort measurements. Build stamina and the spear–boar test encounter together.
2. Build the shared hub, workstation focus and smaller skill notifications. Verify all actions on controller, touch and keyboard.
3. Add priority editing and physical crafting handoffs, including multiplayer and inventory conservation tests.
4. Tune the other enemies. Compare repeatable fights, full campaigns and rival winters. Validate performance, saves, offline updates and the installed Android app before release.
