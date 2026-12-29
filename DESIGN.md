# Amberstory design contract

Grow from hand gathering into a town that can work independently. Teach each new action where the player performs it. Extend the matching checks whenever a new mechanic, object or exception is introduced.

| Standing rule | Executable evidence |
| --- | --- |
| Start with empty tool slots. Branches, pebbles, flint and grass give one item each. Craft in Inventory, equip manually, repair and reinforce. A worker needs a working copy of each required tool. | [Acceptance values](design.test.ts), [tools](tools.test.ts), [fresh start](starter-preview.mjs) |
| Gray out the unavailable output sprite and action button only. Keep ingredients in color and provide hover and keyboard labels. Craft one tool at a time. Other actions pause progress. Hold again to resume hand assembly, spend once at completion, and preserve manual equipping. Show a hammer animation, progress badge, work sounds and a completion chime. | [Craft timing](tools.test.ts), [browser journey](starter-preview.mjs) |
| Timed player crafts show the painted output, a hammer and a state icon above the workstation. Keep progress visible when walking away. Use an hourglass while working, pause bars while interrupted and a checkmark until pickup at stations and a brief checkmark for hand crafts. Keep tool crafting on the character. Preserve accessible labels and keep quest controls clickable. | [Weaving and movement](weaving-preview.mjs), [forge and workbench](gear-preview.mjs), [wagon workshop](cart-preview.mjs), [checkpoint](weaving.test.ts) |
| A timed station craft leaves one batch in one of six local output slots. Keep it there across reloads until the player transfers it to a pack slot nearby. Block spending on a full station. A full pack only blocks collection. | [Transfers](exchanges.test.ts), [workstation pickup](weaving-preview.mjs), [cart pickup](cart-preview.mjs) |
| Show six personal slots beside the player pack in Resident → Inventory. Allow remote inspection. Recheck proximity, slot contents and capacity on each transfer. Drag to a slot, Shift-click a stack, press Enter or tap to transfer. Keep job cargo and ammunition separate. Return personal items to town stock on departure. | [Inventory checks](exchanges.test.ts), [two-way browser transfers](exchange-preview.mjs) |
| One active objective drives the tracker, short tip, nearest eligible targets and the next menu action. When Inventory is next in a tool quest, show “Press I” above the local character. Animate the raised keycap pressing and releasing unless reduced motion is enabled. Hide it in menus and clear completed hints. | [Journal](journal.test.ts), [quest interactions](quest-preview.mjs), [Fern](residents-preview.mjs) |
| Use one gold badge with the painted target item to guide Build, Furnish and Town. Carry it through the recommended plan, recipe, assignment, equipment or delivery action. Point down from the footer and toward the action within menus. Nudge only the badge by 3–4 pixels every 1.85 seconds unless reduced motion is enabled. Keep the target clickable and the cue visible on phones. Clear completed steps and suppress the footer cue during placement or while a menu is open. Show Welcome Fern’s bed and food as counted icons with accessible names in the tracker and journal. | [Quest cues](quest-cue-preview.mjs), [tent and invitation journey](tent-preview.mjs) |
| Use the ivory and pine-green arrow over terrain and a matching pointing glove over interactive targets. Place clicks at the arrow tip, index fingertip or gold sight center. Use the ivory glove with a red enamel prohibition sign on disabled controls. Keep text entry and drag cursors distinct. Show concise labels on hover and keyboard focus, including the reason a disabled action is unavailable. Keep labels within the viewport, clear them on interaction and leave equipment comparisons intact. | [Cursor definitions](pointer.ts), [tooltip and cursor checks](pointer-preview.mjs), [placement check](tent-preview.mjs) |
| Hide locked plans. Disable other unavailable actions and explain why. Use item icons and capped counts. Keep game-world building actions icon-only with accessible names. Use small painted action icons over carcasses and waystations. Expose the action and species or station status on hover and focus. | [Build](build-preview.mjs), [production](production-preview.mjs), [render checks](scripts/review-art.mjs) |
| Click a target or its action label to walk into range and act once. Holding repeats resource strikes, combat or building work on that target only. Opening a menu, changing zones, releasing a hold or losing the target cancels repetition. Preserve empty-ground steering, touch and Space controls. | [Target rules](held-target.test.ts), [browser inputs](controls-preview.mjs) |
| Allow every unlocked outdoor plan on valid ground with no initial payment. Keep tool lessons, partial delivery, room furnishing costs, unlocks and the building cap. Avoid redundant success toasts for self-evident menu actions like loading the tanning rack. Keep timers, errors and significant rewards. | [Build and tanning journey](settlement-watch-preview.mjs), [construction](construction.test.ts) |
| Flip before placing. Deliver carried supplies in stages, then hold to hammer or assign a builder. Keep the hammer visible between swings. Play a knock and animate the site on progress. Celebrate only the final stage with a chime and gold sparks. Residents skirt structures. | [Construction](construction.test.ts), [hold](hold-build-preview.mjs), [routing](residents.test.ts) |
| Give working, waiting, automatic delivery and player pickup distinct feedback independent of quests. One rack slot takes 15 seconds. Respect reduced motion. | [Rack](tanning.test.ts), [production](production.test.ts), [wildlife](wildlife-preview.mjs) |
| Show the equipped axe or pickaxe throughout each swing. Preserve the character’s foot depth when harvesting. Fade foreground trees and deposits that obscure the local player while keeping overlapping encounters clickable. Picking up a branch shows a branch. Trees and rocks can release one or two pieces early. Each intermediate hit has an 18% chance until one stack appears. Keep it separate from the final stack, with its own position and pickup. Share the total yield across pickups and worker deliveries. | [Harvest and combat](combat.test.ts), [held tools](scripts/review-art.mjs), [browser checks](combat-preview.mjs), [harvest occlusion](occlusion-preview.mjs) |
| The Weapon slot accepts a spear, club or flail. Select a melee weapon or a working belt tool in Equipment. Different weapons and opponents displace targets by different distances. Mark committed attacks on the ground and allow dodges. | [Combat](combat.test.ts), [boars](wildlife.test.ts) |
| Invite residents in person. Check gifts and suitable vacancies before spending. Show the same requirements in Town and in conversation. | [Invitations](recruitment.test.ts), [Fern and housing](recruitment-preview.mjs), [journal](journal.test.ts) |
| Preserve individual residents and home assignments as the town grows. Keep job assignments manual and let players act on individual recommendations. | [Housing and capacity](recruitment.test.ts), [daily simulation](residents.test.ts), [worker playtest](residents-preview.mjs) |
| Grant each distinct quest once, preview its fixed reward and keep history. Sequence nonblocking quest, player and skill celebrations without replaying them on load. | [Reward rules](quest-rewards.ts), [simulation cases](quest-rewards.test.ts), [browser celebrations](rewards-preview.mjs) |
| Keep solo playtests separate from campaigns and multiplayer. Restart presets deterministically, step the clock, and load named or automatic checkpoints paused. | [Preset and checkpoint tests](playtest.test.ts), [browser isolation](playtest-preview.mjs) |
| Guide the first expedition after Fern brings food home. Gate later specialist introductions by town development, retain known contacts, and keep animal populations intact. | [Quest tracking](journal.test.ts), [first expedition](treasure-preview.mjs) |
| Display enemy levels and actual HP lost after armor, including lethal hits. Award each contributor personal drops and guard major finds. | [Combat](combat.test.ts), [loot rules](treasure.test.ts), [two-player room](loot-room-preview.mjs) |
| Keep each generated item’s identity, requirements, rolls, sockets, origin and condition across every transfer. Recheck operations in the shared simulation. | [Gear rules](gear.test.ts), [inventory journey](gear-preview.mjs), [checkpoint validation](playtest.test.ts) |
| Feed each character on their own timer. Sustain safe foraging, staffed farms and manual assignments. | [Hunger and forecasts](needs.test.ts), [resident skills and jobs](residents.test.ts), [Town controls](civic-preview.mjs) |
| Issue physical equipment once, preserve skills, defend with guards before militia, and consume arrows on ranged attacks. | [Armory](armory.test.ts), [combat and supply](military.test.ts), [garrison journey](military-preview.mjs) |
| Complete a patrol, rescue Moss, equip both weapons, craft and deliver ammunition, then train a fletcher. | [Town progression](tutorial.test.ts), [rescue simulation](rescue.test.ts), [rescue journey](rescue-preview.mjs), [ranged inventory](ranged-ui-preview.mjs) |
| Solo campaigns include Willowmere and Briar Glen. Trade, gifts, truces and raids affect the chosen town. Only hostile AI neighbors may initiate raids. Add Briar Glen once when loading a previous solo campaign and retain the multiplayer seat for a guest. | [Solo neighbor tests](solo-neighbor.test.ts), [Diplomacy journey](diplomacy-preview.mjs) |
| Keep shared simulation, save and room isolation intact. Preserve the solo origin and save unless a reset is requested. | [Simulation](test.ts), [multiplayer](preview.mjs) |

## Character control

A seat owns one settlement. The controlled character uses the existing command interface. Keep their physical items, XP, abilities, health, hunger, movement and craft with that character. Pause background work on the selected resident. Run the founder through the town or field work list while someone else leads, without adding a recruit or consuming an extra bed. An idle founder without orders waits at the handoff location. Keep personal outfits cosmetic and show issued kit with its actual durability, separately from transferable gear. Switching cannot transfer items, start a duplicate craft, move the original character to the new one or grant a quest twice.

At zero HP charge carried losses once. Keep the casualty at their location, remove them from work and target selection and transfer control to the nearest eligible member. Prefer the same area, then fewer regional crossings, then proximity to the arrival point and stable ID. A carried meal restores 50 HP and 60 ticks of protection. Stay with the rescuer. If nobody can take over, emergency recovery returns the founder home at 70 HP with 120 protected ticks and no additional charge. Background rescue uses outdoor trails. Indoor aid requires entering the same room.

On automatic succession, protect the incoming member for 60 ticks, clear held actions and present the casualty, loss and new leader. Slow the solo clock briefly. Multiplayer keeps its authoritative clock. Keep recovery at home separate. Manual switches show a shorter cue and grant no protection. Respect reduced motion. Keep the rescue track separate from pinned quest data and offer a return to a revived member. Exercise [the transition journey](succession-preview.mjs).

Use [control cases](character-control.test.ts), [founder work](founder.test.ts), [rescue](rescue-control.test.ts), [issued equipment](controlled-kit.test.ts), [WebSocket seats](world-service.test.ts) and [desktop and phone controls](roster-preview.mjs) to exercise this contract.

## Atlas and Maplevale

B, Settings, playtest timeline links and references open an embedded Atlas. Back and Forward stay inside it. Escape or Close restores the original panel, keyboard focus and scrolling. The solo and F8 clocks pause without changing the prior speed or pause toggle. Multiplayer time continues. New tab opens the selected standalone page, including any local feedback features.

Drag the Mechanics map, social relationship diagram or scaling graph to pan. Use the wheel, pinch or plus and minus to zoom. Fit shows the full diagram and Center returns to the selected item. Arrow keys pan the focused diagram, zero fits and Home centers. Keep normal table scrolling, timeline scrubbing and full-size SVG exports intact.

Use the Atlas as the reference through Settings or B. In panels, link names, pictures and ingredients to their records. Keep controls, drag targets and world interactions functional. World map → Regional actions keeps the satchel, equipment sets, workshop, trade, field travel and settlement operations.

The Atlas timeline compares the automatic player and seven-day studies with numeric snapshots sampled every 300 ticks. F8 keeps a separate rolling history in local browser storage, thinning older observations as the series grows. Keep private saves and checkpoints out of generated reports. Check [the timeline and Atlas links](atlas-links-preview.mjs).

The HUD journal title opens the book and its chevron folds the tracker. Offer Active, Quest lines, Completed and Recruitment views. A recorded ID belongs to exactly one chapter. Show only revealed step names, keep inferred history separate from earned rewards and never pay for viewing a record. A selected side quest or invitation can take over gold guidance. Clearing it or finishing it restores automatic guidance. Selecting a region waypoint temporarily overrides travel directions until arrival. Keep previous quest IDs, active test keys, checkpoints and campaign saves intact.

[Geography](geography.ts) is shared between the atlas, authored path layouts, simulation, next-exit guidance and escorts. Home Vale is the settlement region. The internal zone keys Outskirts, Crossroads and Deepwood retain their save meanings and display as Maplewilds, King’s Crossing and Whisperwood. Willowfen lies east of Home Vale and south of King’s Crossing. Moonstone Ridge lies east of Whisperwood and north of King’s Crossing. Each of the seven roads has a return exit. Preserve the original gate and legacy deposit indices. Append the new deposits in both campaign and checkpoint migration. Local landmarks reveal within 205 units and use the player’s own discovery list. Map zoom, region bookmarks and tracked quests never move the character or grant rewards.

See [chapter coverage, trails and save migration](valley.test.ts) and [desktop and mobile book and atlas checks](atlas-preview.mjs).

The world map hides undiscovered regions behind opaque fog. Use each player’s existing discovery IDs, including in multiplayer. Keep hidden labels, landmarks, waypoints and route shortcuts off the map. Direct travel and quest guidance stay available. Review [the atlas journey](atlas-preview.mjs) on desktop and phone.

## Crafting assistance and maintenance

Use one recipe list at each workshop. Keep guide controls as compass icons with accessible names and show equipped items in Equipment. Show active work beneath its recipe. Batches are limited to 99, with at most two wheels and a single handcart. Recheck supplies and tray space for each completion. Carry remaining count and partially completed work across saves. Leaving a station pauses personal work. Residents with Crafting automatically pick up eligible unattended queue orders. Keep manual-only recipes and specialist metalwork separate. The queue pause button stops all workers. See [local supply tests](craft-supply.test.ts). Respect higher priorities, town supplies, tool requirements and real travel. Allow the player to resume a finite batch. Visiting Town, inspecting a station, completing batches and gaining work XP must never start an upgrade. Only an explicit Start upgrade action opens a new tier project. See [handoff checks](handoff-work.test.ts) and [browser walkthrough](workshop-hive-preview.mjs).

Each human town has a persistent wild colony. Inspecting a hive is safe. Take a single capped comb or harvest the surplus into the field satchel. Keep the honey material key and Home Vale discovery. A previous seven-day cooldown becomes a depleted colony. Each size (small, medium, large) has 4/8/12 combs, 8/15/24 workers at capacity and a 2/3/4 comb food reserve. Extended shortages reduce population and production. Protect the last pair so a colony can recover.

Daylight foragers bring back nectar and carry pollen between compatible blooms. Clover, dandelions, daisies, fireweed and lavender can reseed up to 32 total patches per town. A pollinated flax or herb patch yields one extra unit once. Sleep advances the simulation. Offline towns freeze. Only the town owner may take honey. Nearby bees within 54 units defend against the harvester alone, with a one-second warning and a 190-unit escape radius. Residents and automatic attacks ignore them. A deliberate swat can kill a pursuing bee. A colony pursues for up to 20 seconds or five successful stings per incident. Returning foragers can join. Keep the last breeding pair safe. Each successful sting costs the bee its life, deals 3 base damage and refreshes one 10-second poison effect dealing 1 HP every 2 seconds. Stings are at least 2 seconds apart. Harvesting gives 10 Beekeeping XP per surplus comb or 5 from reserves. Each level through 11 shortens pursuit. At levels 2 and 8, reduce simultaneous attackers from three to two and then one. Level 3 shows the effect of nectar already in flight. See [colony tests](colonies.test.ts), [hive interactions](hive.test.ts) and [browser journey](workshop-hive-preview.mjs).

Keep the hovered pack cell, equipped slot or recipe icon visible. Try either side, then above or below, then fit the comparison in the available space. See [layout checks](preview-placement.test.ts) and [four browser widths](hover-preview.mjs).

Use the recipe output icon for hover, keyboard and touch comparisons against the relevant equipped item. Show actual material stats and local requirements. Preview random ranges without rolling gear or allocating IDs. See [stat tests](recipe-stats.test.ts) and [browser checks](recipe-preview.mjs).

At physical workstations, click Make to append one batch. Merge consecutive matching orders without resetting elapsed work. Use the adjacent arrow for a numeric quantity, cost and output totals, estimated work time and applicable resident automation modes. Permit orders with missing materials and wait for supplies before spending. Show the queue only when populated. Keep quantity changes, reordering, pause, assignment and cancellation on each station. Protect loaded passive orders. Personal hand crafting keeps its own single prepared action. Hand components, final assembly, fieldcraft and personal weaving require a continuous hold. Arrival, release, reconnect and reload never synthesize a hold. Other station work continues while idle, in range and online. Movement, combat, gathering, sleep and other active work interrupt progress. After a reload, resume only an eligible job. Keep user pauses in the save until explicitly resumed. Smelting, charcoal and tanning continue unattended once loaded, with the usual fuel and tray rules. Crafting is an ordered general resident job for eligible workshop orders. Fetch one batch’s supplies from reachable town containers, safe hand-gatherable nodes and unowned loose materials in the same clearing within 500 units of the workstation. Preserve in-transit loads in checkpoints. Refund unused inputs on displacement or cancellation. Keep personal output in the tray even if a resident finishes it. Skip blocked jobs for the next priority. Keep Flint for metalworking and specialist work. See [active work tests](active-craft.test.ts) and [touch and delegation](active-craft-preview.mjs).

Render missing work tools with the item sprite and a warning triangle. Provide a descriptive accessible name and tooltip. The same blocking priority must remain visible in the roster and resident sheet while another job runs. Keep each distinct blocker actionable across the resident tabs. Use the existing crafting, storage, armory and assignment flows.

The Recipe catalog opens from Character and Craft. Keep hand assembly, workstation orders and construction in their existing interfaces. The [catalog adapters](recipe-book.ts) read each recipe family and assign stable identifiers per method. A component may have several production routes. Register a gathering source for every raw ingredient. The [index](recipe-index.ts) checks dependencies and supports search by name, action, workstation and indirect material. Use the [catalog checks](recipe-book.test.ts), [browser journey](recipe-browser-preview.mjs) and [5,000-variant browser exercise](recipe-scale-preview.mjs) when adding a family. Keep the generated variants out of gameplay and saves.

Offer temporary guidance on tool, basket, ammunition, part and forge recipes in a standalone Crafting guide section. Its cancel control stays available even while folded. Preserve the quest tracker’s entries and open state independently. Show the live counts, respect personal drop ownership and accessible storage, and restore the tracked quest when guidance stops. Keep basic repair, ore repair and reinforcement in the selected pack or equipped item’s details. Validate the selected slot and tool type again before spending. Never apply basic maintenance to generated gear.

[Unlock rules](unlock-rules.ts) hold every gate once: what each plan, tier, job, kit, workshop, contact and quest needs. The game's locks, the catalog, the path guide, the progression checks and the Atlas read the same tables, so add a gate there rather than in a condition. [Recorded answers](unlock-rules.test.ts) from every preset, and from each preset without each of its quests, catch a lock that moves by accident.

[The path guide](unlock-path.ts) works back from any catalog entry, job, kit, person or quest to what is still in the way. It counts stock, finished trays and shared needs once and takes the shortest of several routes. The first step can always be done now. Quest steps use the journal's own directions. Show how many steps are left and always name the next one. List undiscovered people, quests and places further on as “Not discovered yet”, using the journal's own test for what has been revealed. Tracking a goal leaves the pinned quest alone. Offer it from the catalog, Town, the armory and the journal. [Tests](unlock-path.test.ts) play whole goals from a new save by following only the guide. See the [browser journey](goal-guide-preview.mjs).

Keep Arrows ×10 visible under Character → Craft → Supplies and at the Trestle Bench before the rescue. Explain the recipe lock and offer Track arrows. Follow Reed’s patrol, the bench plan, Moss’s rescue, individual parts and final assembly in the independent Crafting guide. Show the relevant bench when work or output is waiting. Finish guidance after the player collects the arrows. See the [arrow walkthrough](arrow-bench-preview.mjs).

See [guide checks](craft-guide.test.ts), [the guided browser journey](craft-guide-preview.mjs) and [the repair shortcut](repair-preview.mjs).

## Equipment components

Every craftable tool and weapon requires prepared components. Found gear and gifts retain their identities. Ammunition has its own production rules. Preserve the original cost of previously paid armory orders when cancelled. Use the [workshop part catalog](workshop-parts.ts) for physical inventory, storage and checkpoint imports. The Hafting Bench shapes heads and weights before final assembly. The Trestle Bench supplies bow staves, strings, plates, pointed shafts and iron points. Personal outputs wait in trays and resident work uses town stock. See [component tests](weapon-assembly.test.ts) and [workshop walkthrough](workshop-parts-preview.mjs).

Use the same [equipment appearance](player-appearance.ts) for Character, portraits and the world. Join wearable layers to their moving limbs and preserve individual gear and uniforms when control changes. Keep regional set identity separate from the underlying item. Show stowed melee equipment, bows and a quiver with one, three or five visible arrows for 1–4, 5–14 or 15+ carried. Wear marks appear at 65% and 30% remaining durability. Fill socket details only for actual gems. Preview items without issuing inventory commands. Check the [wardrobe journey](wardrobe-preview.mjs) on desktop and touch. Run `node wardrobe-gallery.mjs` to inspect all wearable pieces in eight poses under `/tmp/amberstory-wardrobe`.

Keep Character between Town and World map in the footer. The main button and I open the same inventory as the header backpack. Its arrow opens an upward list of available tabs, including Skills (K), Equipment (C), Craft (X) and nearby storage or stations. Show gold in the Character title bar and omit the resource strip from the HUD. Retire the Outfitter and its purchase command. Preserve existing gear. Check [desktop and narrow layouts](inventory-footer-preview.mjs).

## Hand tool assembly

Show finished hand tools in Inventory → Craft. Each hand tool opens an [illustrated assembly surface](axe-panel.ts) with a selectable head, binding and handle. Use the same painted layers as the equipped axe. Show ready parts, compatible pack contents and the next action. Show the selected material on each slot. The main slot opens its crafting steps. A separate arrow opens the [material picker](component-picker.ts) only when there are alternatives. Compare resulting durability, plank speed and supply before committing. A hover or keyboard preview spends nothing. Keep explicit choices per tool in local preferences and preserve work in progress. Keep all alternatives outside the hold area. Keep the desktop pack visible and make it collapsible on a phone. The [first walkthrough](starter-preview.mjs) and [assembly walkthrough](flint-preview.mjs) exercise these interactions.

The opening illustration separates once. Tie knapping, shaping, twisting and assembly motion to elapsed craft work. Keep the entire binding visible while it moves and tightens. Honor reduced motion and explicit pauses. Let players equip the completed tool directly or transfer it from the pack as before. [Material guidance](axe-guide.ts) temporarily targets the selected input. Keep tracked quests and rewards intact. Return to the same assembly slot from Inventory or the guide. See [guidance tests](axe-guide.test.ts), [gathering and return](axe-guide-preview.mjs) and [motion and equip checks](axe-motion-preview.mjs).

Append loose flint and supplementary grass to the world. Ten grass patches in the Maplewilds cover replacement cords while the grass at home regrows, and guides lead there when home has none. Preserve every existing node index. Keep pebble and flint supplies separate and exclude flint from starter relief. Guide players to a different region when exposed deposits run out. Guide one branch, one flint and two fibers. A branch supplies wood and is ready to use as the handle. Make a flake in two seconds, shape it into an axe head in three, twist two fibers into cord in three and assemble the selected parts in three. Each recipe is an independent action with its own physical output. Allow up to 99 copies per component order. Hold the action to work, continuing through the selected quantity. Release to pause without losing partial progress. Keep the hold target fixed through start, pause and resume. Replace the quantity controls in place with progress and Cancel. Loading a checkpoint requires a new hold. Keep quantity controls secondary. Hold the final assembly button through completion, using the same stationary release and resume behavior. Leave legacy jobs and workshop orders on their own work clocks. Display Durability as the existing deterministic value. No random wear or generation rolls. Check ingredients and space again at completion. Save partial work without duplicating outputs. See [starter journey](starter-preview.mjs) and [automatic crafting](active-craft.test.ts).

All tree variants use the same six-hit tree node. Each species sets the effort per swing and the wear on a basic axe. Ordinary trees cost six durability, willows seven and pines eight before preservation bonuses. Reinforced and metal axes avoid the extra wear and time. Automatic controller targeting prefers the trunk over resin beads at the same location. Cycle to the beads to collect resin or choose Chop pine from the inspection panel.

Look for amber beads on a standing pine. Draw them at the trunk’s depth and fade them with the pine. [Overlapping canopies](resin-occlusion-preview.mjs) cover the beads and take the click wherever their foliage is opaque. Keep Find resin available as a separate guide. Use two separate holds to loosen the resin with the equipped axe and gather it onto a leaf. The first stage costs one durability. The second grants one raw tree resin if the pack has room. Shared progress stays at the tree across visits and checkpoints. Interrupt holds on movement, disconnect, death or switching. Resin returns after seven game days on a standing pine. Felling any tree gives only the normal timber harvest. Require one resin as natural glue in addition to the chosen binding for each new flint hunting spear and for each spear assembled at the Hafting Bench. Consume it once on completion. Resin has no independent wear or salvage value. Leave cord replacement and resident kit orders unchanged. See [spear checks](spear-resin.test.ts) and [component playtests](component-playtest-preview.mjs).

Use [one template](axe-model.ts) for the working head, handle and binding. Each use wears all three. A branch has 200 uses, or 400 after reinforcement. An axe head and pickaxe head each have 160 uses, a hammer head 200 and a spear point 120. Shape a pickaxe head from two stone or a hammer head from one. Both axe heads and spear points require a knapped flint flake. Require the matching head and one prepared cord for every new hand tool, even when crafting a spare. Plant cord lasts 100 uses on an axe or pickaxe, 150 on a hammer and 80 on a spear. Sinew and woven bindings increase cord life by 30% and 40%, respectively. See [cross-tool checks](tool-assembly.test.ts) and [desktop and phone checks](tool-assembly-preview.mjs).

For the axe, plant cord lasts 100 uses. Sinew lasts 130 and increases plank work rate by 10%. Workshop binding lasts 140 and increases it by 15%. Display the minimum remaining uses and each part’s own condition. A zero on any part stops work. Preserve the other parts when replacing one. Require confirmation before disassembly. Discard the cord and exhausted pieces. Return unused parts to the pack and keep at most one worn set per tool type for automatic reuse at its next assembly. Preserve legacy tools, old in-progress recipes and generated gear, with their original service rules. See [component tests](axe-model.test.ts), [legacy checks](axe-craft.test.ts) and [mobile assembly](flint-preview.mjs).

A hunted boar leaves a personal carcass for each eligible contributor. Open it with F or a click. Hold separately for hides, sinew and meat. Keep each finished claim and partial progress through saves, disconnects and switching. Leave unclaimed parts indefinitely. Huntable regional animals offer meat alongside their existing fur or wool. Keep peaceful creatures and livestock separate. A carried knife starts at 20 durability and doubles work speed. Charge wear once per completed portion, keeping quarter units across transfers. The resting body retains the animal’s footprint, settles for seven ticks and stays grounded. Keep previous meat rolls and progress on older carcasses. Roast one raw meat into two food beside a fueled home campfire. See [processing](carcass.test.ts), [field dressing](carcass-preview.mjs) and [camp cooking](camp-cooking-preview.mjs). Dry the sinew for 60 seconds using the single tanning rack slot, then collect and twist it into cord. Keep player and worker outputs separate and old hide batches intact. Load by drag, Shift-click or selecting the item then the slot. Identify compatible inputs in the empty slot and the pack. Use distinct hide-curing and strand-drying animations on the rack. Overhead, show the output icon and progress bar without a spinner or countdown. See [resource and migration tests](flint-sinew.test.ts) and [harvest and drying](sinew-preview.mjs).

After Reed’s patrol and the first handmade axe, the Trestle Bench accepts orders for flint axes with plant cord. A personal order goes to the tray. Explicitly delegated work uses town stock and delivers to town equipment. See [order tests](field-axe.test.ts) and [bench walkthrough](active-craft-preview.mjs). The [compositor](axe-art.ts) uses the same head, handle and lashing artwork in the pack, work slot, storage, world and hand animations.

## Hunting, recovery and progression

Only an explicit attack should target ordinary game. Leave livestock, rare sightings and insects outside hunting. Use separate movement for rabbits and deer, regional wildlife and boars. Increase detection distance for movement and sudden actions. A nearby strike startles the group. Preserve wounds and delay respawning in settled regions. Bucks have visible antlers and a stable identity. Use [wildlife checks](hunting.test.ts) and [the hunting journey](hunting-preview.mjs).

Preserve the equipped weapon and its identity when changing modes. Prefer a selected ranged item, then an equipped bow, then a throwable melee weapon. Give sticks and pebbles separate physical stacks that count once toward wood and stone. A shot or throw spends an item even on a miss. Each physical arrow stays in the world until retrieved. Misses land on the ground, hits travel with the target, and field dressing lets the owner retrieve arrows separately from the animal’s other yields. Uncollected arrows fall to the ground when their target or carcass disappears. Recovery gear can automatically pick up eligible arrows in reach. See [recovery and switching tests](arrow-recovery.test.ts). Check accuracy at launch and award Throwing or Archery only on hits. Increase speed and damage with training. Rank usable fallback throws by actual damage and require another attack input. Track the preferred drop by character until recovered or overridden. Render thrown items in flight for six simulation ticks before allowing pickup. Keep ownership, wear and rolled gear through recovery, switching and save restoration. See [throwing checks](throwing.test.ts) and [browser controls](throwing-preview.mjs).

Field dressing gives one bone, two for boars and goats, and three for deer. Only bucks yield an antler. Birds yield two feathers. Keep older partial claims intact. Play the material sound during a hold and stop it on release. Bone, antler and feathers have no crafting cost or recipe yet.

## Component maintenance

Use the three independent wear values on assembled tools. Display a single warning over Character when an equipped tool reaches 20% or breaks. Select a highlighted tool in the pack or on the belt to open its illustrated parts, starting with a pending installation or the part with the lowest proportion remaining. Show the limiting component after repair. The material picker, hand recipes and guidance are shared with assembly. Spend one replacement on the last of 40 held ticks. Pause on release and save progress on the item. Never resume a hold automatically. Preserve usable heads and handles in the recovery slots and consume the old binding. Nearby resident tools use the same rule. See [simulation coverage](component-service.test.ts) and [the browser journey](maintenance-preview.mjs).

## Hammer work

Keep a small status marker on each local outdoor worksite. Use a bundle and supply ring until the stage is funded, then a hammer and work ring. Only the tracked project earns a gold outline. Show live material counts, stage, work progress and the next action on hover or focus and briefly on click or tap. Keep a single delivery click, single strike and continuous hold available. Preserve touch targets and avoid overlapping nearby markers. See [worksite interaction checks](worksite-preview.mjs).

A successful handoff of a working, qualified hammer to a resident with Build first can start one reachable, supplied or deliverable project during rest. Save the site UID through reload. Respect hauling, injury, defense and reassignment. Release the exception at daybreak, on loss of the tool or when that project ends or runs out of supplies. A hammer already owned or automatically issued does not wake the crew. When no container can accept a haul, preserve that cargo while either a single-role builder or a priority builder works on a reachable site. Show the paused delivery and current activity separately, including the rest countdown. Resume the delivery exactly once when storage becomes available. See [the full-storage replay](builder.test.ts). Show the next shift time for resting workers. See [the evening replay](builder-preview.mjs).

A physical, working hammer gates player and resident work. Keep placement and carried deliveries available without one. Count a qualified hammer in the resident’s personal slots before issuing a town tool, and wear only the hammer in use. A nearby gift uses the existing inventory transfer rules. Keep locked baskets equipped and permit automatic loans when Auto-issue is enabled. Show missing hammers and missing supplies independently of the current fallback occupation. A blocked site must not prevent work on a reachable site.

One basic player strike gives 10 points. Each level above one and each reinforcement or forge upgrade adds 2/9 to the power multiplier up to 5×. Apply existing equipment and worker modifiers. Preserve the original stage totals on existing projects. New racks, crates, weaving stations and benches take 100 points. Each tent stage takes 160, cottage 240, farm 320, storehouse and market 480, tower and forge 640, hall 800. The single-stage wagon workshop takes 300 and the jeweler takes 400. See [the simulation tests](builder.test.ts) and [Fern’s handoff journey](builder-preview.mjs).

## Rivers and terrain

Use [shared terrain queries](terrain.ts) for the simulation, the [shoreline renderer](river-paint.ts) and the [F8 inspector](terrain-inspector.ts). Keep continuous actor coordinates, the authored river course and existing regional landmarks. The invisible 16 × 12 grid stores local ground properties under the separate 32 × 24 road grid. Use the precise river boundary for access. Keep water and the far bank blocked. Preserve shallow and deep water, static current direction, moisture, relative height and slope. Surface colors blend at patch edges.

Each world owns a versioned terrain seed independent of its changing loot and harvest state. Share the same terrain object with all towns and serialize it once. Preserve optional local height offsets and surface overrides by town or region and cell ID. Keep old campaign and checkpoint geography deterministic on load. There are no player earthworks in this release.

Grass and ordinary bank have normal speed. Gravel gives 95% walking and 85% cart speed, sand 85% and 60%, mud 70% and 40%. A road replaces the natural surface modifier. Keep load, condition and regional effects independent. Check new foundations along their base, preserving existing structures and projects. Keep the riverbanks accessible for gathering.

Each town and wild region has five hand-gathered flint nodules on exposed gravel. A picked nodule returns on its own random date 180 to 360 days later, set at harvest from the world seed without using the loot RNG. Nodules taken in older saves start that wait on load. When a region runs out, guide the player toward another reachable region. Villages without their own chalk mostly traded for flint, so King’s Crossing sells three for 12 gold. No flint mining or emergency flint yet. Preserve existing node indices when moving deposits or adding a new reach. See [terrain checks](terrain.test.ts), [persistence](terrain-state.test.ts), [finite resources](river-deposits.test.ts) and [desktop and phone journeys](terrain-preview.mjs).

## Build menu

Lead with unlocked building plans and active projects. Show available materials for new plans and delivered counts or progress for active projects. Omit work-point counts. Offer category filters only when six or more plans span multiple categories. Keep Paths and Lighting available under Landscaping below the scrolling list. Surface choices belong in the path tool. Keep indoor furnishing independent. See [Build walkthrough](build-preview.mjs).

## Paths and road surfaces

[Path data](paths.ts) defines a 32 × 24 world-unit grid independent of the background art. Sample authored curves through the original exit coordinates. Keep towns editable. Shared roads can be extended and upgraded. Protect existing regional routes from demolition. Reuse surface definitions for construction, rendering, movement and routing. Only the town owner can edit outdoors at home. Use **Build → Paths**. A freehand or straight stroke commits on release, skips obstructed cells and charges only changed cells. Reject an unaffordable stroke as a whole. Keep the limit at 128 cells per stroke and exclude roads from the 24-building budget.

Dirt is free and offers no bonus. A completed Trestle Bench unlocks cobblestone at two stone per cell from pack and town stock. Return all the stone on removal or downgrading. A new site or expanding building removes only the overlapping surface and returns any stone there. Keep one undo operation per town. Revalidate the old route and material balance before restoring it.

Cobblestone increases foot speed by 15% and wheeled speed by 60%. Regional timber crossings grant 10% and 35% respectively. Multiply the applicable speed by the existing condition and load modifiers. Residents consider travel time and building clearance. Road bonuses apply to players, companions and travelling residents, with no changes to wildlife or enemy pace. Preserve surface-specific footsteps and the effects mute setting.

Move existing nodes off authored roads without changing indices, remaining hits or harvest deadlines. Require trees and deposits to be harvested before paving. Suppress regrowth on paved cells and keep flowers from reseeding there. Reuse ordinary growth timers after removal. Keep existing buildings, drops and gates in place. Anchor signs on grass beside the road and keep the travel destination at the original exit. Verify [construction and migration](path-build.test.ts), [road travel](road-travel.test.ts), and [desktop, gamepad and touch placement](paths-preview.mjs).

### Shared construction and commerce

Start King’s Crossing with dirt paths, the abandoned shelter, a cache and a visiting supplier. Use Build outdoors to place a camp, supply shed, workbench, stall, guard post or light. Respect private settlements. Fund shared works from the pack. Neighboring AI towns contribute from their own stock. Keep road upgrades permanent. Use the [bridge test](public-works-preview.mjs) to verify the three stages and both directions of travel. Until completion or after destruction, reach Willowfen via Home Vale. Rebuild at the same site.

At a stall, set a whole gold price for each physical lot. Suggested prices reflect local supply, shortages and sales. Keep the proceeds there until collection. The owner can staff a stall in person or send a worker. Choose the opening hours and opt in to offline operation per stall. An attack in progress continues on disconnect while the room runs. Follow [the trading journey](commerce-preview.mjs) to change prices and hours and recover unsold stock. Specialty goods and gems keep their existing counters.

A posted worker keeps their bed, inventory and home job. They walk to the site with up to two meals, use nearby supplies and camps, and can be recalled from Town. A guard must have a usable weapon. Track posted workers and structures on the world map. Test worker travel, food and stock in [regional staffing](regional-staff.test.ts).

## Exploration and combat

Require an explicit exit click or nearby interaction to travel. Passing over a portal must leave movement, pickups, combat and other destinations intact. Preserve a selected building’s UID through movement and save restoration. A removed target must never turn into a neighboring one. See [target tests](targeting.test.ts) and [browser checks](path-clock-preview.mjs).

[Weapon proficiency](weapons.ts) belongs to the character and carries across materials within each family. Count landed hits independently for spears, clubs, flails, bows, axes, picks and hammers. Keep Combat and Archery additive. Flail effectiveness starts at 35% of base damage, reaches 100% at level 5 and tapers toward 148% at level 50. Distinguish stagger, push, recovery and tool wear. Preserve the Weapon and Ranged slots, normal harvesting and previous equipment identities. See [combat tests](weapons.test.ts) and [the equipment journey](weapons-preview.mjs).

After Fern’s first food delivery and basket lesson, highlight the dirt path east to the Maplewilds. Show a stone gate only when there is a working town wall. Outdoor trails use clickable painted regional signposts. Reveal the destination on hover, keyboard focus, approach or tap, including undiscovered destinations. Show a gold ring and glint for guided exits, with a directional marker when offscreen. Walking directions mark each successive exit in the quest helper and clear on arrival. Leave rooms through Outside and follow trails home. No player command can teleport a living character home. Preserve explicit travel and atlas fog. A working gate replaces the sign. Keep indoor exit labels. Follow the player toward the perimeter and keep painted terrain in view at all zoom levels. Extend roads, water and regional scenery beyond playable bounds. Keep the gold ring and clickable directional marker. In the Maplewilds place Home on the western dirt path at (−640, −230), without a gate. Enter from town at (−558, −194), clear of automatic travel and the Moss encounter. Arrivals from Whisperwood and King’s Crossing use the corresponding path. See [trail tests](trails.test.ts). On arrival move the ring and marker to Reed at (−170, −80). Keep the marker within reach at the screen edge when the destination is offscreen. Clear it on first conversation and keep the arrow still under reduced motion. Guide Reed’s first patrol before leading the player to the workbench. The player can travel earlier. The first conversation completes the exploration objective without requiring recruitment. Fresh solo towns use `maple.world.7` and the active playtest uses `maple.playtest.2`. Keep player appearance, previous saves and named checkpoints separate. Earlier checkpoints retain open access to jobs. Reed’s first completed armed patrol introduces Pip at King’s Crossing (172, 68). Keep previously discovered Pip available there, including saves with the old Maplewilds meeting. Introduce Ember when Pip joins, Saffron at three residents and Rowan when a standing wall or tower exists. Previously met contacts stay available. Keep gate visitors, wild creatures and monster counts independent of specialist visibility.

| Region | Enemies | Ordinary gear levels |
| --- | --- | --- |
| Home | Level 1 boars. Raiders start at the wave number plus one level per two previous defenses, up to five extra levels. | 1–3 for raiders. Home boars always give hides. |
| Maplewilds | Boars, sapling slimes, briarbacks, hollow stumps and the Amber Tusker | 2–6 |
| King’s Crossing | Clear the eastern approaches, build and trade | 3–6 |
| Willowfen | Bog slimes, sporecaps, reedlurkers, lantern wisps and the Mossback Matriarch | 4–7 |
| Moonstone Ridge | Crystal crawlers, snow leopards, rockback rams, shardwings, stone golems and the Geode Titan | 9–12 |
| Whisperwood | Timber wolves, direcaps, black bears, thornvines, Barkbound Guardians and the Briar King | 6–12 |

Each level above one adds 4 starting HP and 1 damage against characters. Keep existing wounds when upgrading legacy saves. Show the enemy name and level above a slim health bar for eight seconds after the viewer or their companion deals damage to that individual monster or boar. Refresh on successful hits. Hover shows a targeting outline only. Keep quest actions and committed attack telegraphs visible before the first hit. The bar tracks remaining health against starting health for this enemy and level. Damage feedback shows actual loss after armor and overkill limits. Use gold for outgoing, coral with a minus for incoming, blue for allies, violet for towers and orange for structures. Stationary feedback remains readable with reduced motion.

Outdoor crossings fade through black over 250 ms out and 350 ms in. Briefly show the destination, day and clock phase. Entering or leaving an interior uses 110 ms out and 160 ms in without a title. Skip fades under reduced motion. Keep the simulation running, block input during the fade, face into the new trail and retain the existing companion and cart travel rules. Regional ambience follows the effects setting.

## Habitats and regional progression

Use [regional field data](field-data.ts) for habitat locations, signature equipment and recipes. Preserve zone keys, save and playtest slots, old inventory and harvested resource indices. Existing designs keep their gear IDs and bonuses. New set drops draw from the current region’s hood, coat, gloves and boots. Per-player sighting, material, collection and first-victory records live on the player. Dens, outposts, harvesting and animal availability are shared world state. Press **B** for Atlas. Access regional actions from the world map or via the inventory satchel.

| Region | Signature set | First reward | Specialties |
| --- | --- | --- | --- |
| Home Vale | Timberland Pioneer | Gather honeycomb and flax and settle a resident | Honeycomb, flax |
| Maplewilds | Autumn Ranger | Amber Tusker | Maple sap, heartwood, fine fur |
| King’s Crossing | Merchant's Fortune | Market delivery | Milled flour, dyed cloth, brass fittings |
| Willowfen | Fenwalker | Mossback Matriarch | Moonlily, bog iron, willow bark, slime jelly |
| Whisperwood | Deepwood Hunter | Briar King | Ancient wood, glowcap, living vine, spirit resin |
| Moonstone Ridge | Iron Sentinel | Geode Titan | Iron ore, silver ore, moonstone, mountain wool |

Trail enemies patrol short routes and return after eight game hours. Ordinary dens take 16 hours, elites two days and guardians seven days. Defer den spawns when players or escorts are nearby. Occupied outposts block local replenishment. Patrolled posts have a local defender. A settled post stops ordinary wild replenishment across that region. Guardians remain independent. After abandonment, stagger the return of suppressed inhabitants. Keep the existing town rule of an occupied bed and an arrived resident. Wild boars and regional huntable animals return after one day. Prey returns after half a day. Passive visitors remain.

Market Day runs from dawn to sunset. Allow one delivery per player per day and four purchases of each discovered specialty per day. Basic supply bundles are available for gold at King’s Crossing, with lower sell prices even at maximum discounts. A first reward grants a choice of one rare regional piece, once per player including each living contributor in the zone. Tailoring uses regional materials at home. Reforging costs iron, silver and resin at a home with a forge and preserves the item’s identity and modifiers. The satchel is separate from the normal pack. One-click deposit and regional shelf expansion require an open nearby container.

Acceptance cases are in [regional simulations](regional.test.ts) and [the browser journey](field-preview.mjs).

## Shared chests and personal drops

- Controller focus starts on Take all when available, otherwise on the first chest slot. Keep the same physical slot highlighted after a transfer. Empty slots accept focus without performing an action. The D-pad follows the responsive grid, and the bumpers wrap through slots when navigating either grid. Preserve backpack filters and tab navigation. See [controller chest checks](controller-chest-preview.mjs).
- Use [treasure tables](treasure.ts) and a saved per-player random stream. Keep playtest rolls repeatable. Rendering, re-entering and failed interactions do not reroll a cache. Give every participating player still alive in the fight's zone an independent reward when a monster falls.
- Guarantee a Trail chest on the first trip without a fight. Major discoveries and guarded chests each have one persistent, shared set of 12 slots per world. Roll each once with its own world loot stream. Previously claimed major chests in older saves return empty so they can be used for storage. The Marsh chest and Wolf den stay locked until their guardians fall.
- Show a painted trunk with a glint and a brighter hover cue. Keep its name in accessible controls and the container window. Animate the three lid poses with a latch, hinge and wooden stop. Show the open pose directly with reduced motion. No overhead text. Players can put items in and take items out. Supplies, equipment, gold, gems and patterns stay in slots until taken. Special items transfer to the purse, gem collection or recipe book on withdrawal. Resolve transfers against the live contents and reject them when out of range or after loading. Never spill chest rewards onto the ground.
- The first person to open a fresh major chest earns 10 Looting XP, or 20 for a guarded chest. Small personal supply caches refill after one in-game day and award 5 XP per fresh find. A shared abandoned tent awards 5 XP once on first entry or demolition. Reopening or rearranging items awards nothing. Every Looting level above one adds five percentage points to the chance of one extra supply, up to 50%.
- Keep loose drops visible and selectable behind trees, stone and buildings. Fade overlapping scenery and prioritize the pickup at its position. The nearby prompt also collects its displayed drop by ID. Verify [mouse, touch, prompt and waystation interaction](pickup-depth-preview.mjs).
- Small caches spill each supply, coin stack, gem, pattern and gear item as a personal drop. Click a drop or press F for the nearest collectible one. Preserve gear identity, visibility and pickup rules through saves. An abandoned tent is a shared interior. Roll once for personal floor loot (50%), an empty room (25%) or a monster (25%). Allow retreat. Three axe hits from outside when no player is inside permanently dismantle the tent. Spill the unclaimed contents without changing ownership, release surviving monsters at their current HP, and drop 3 wood and 1 leather. See [camp tests](camps.test.ts) and [camp journey](camps-preview.mjs). Monster loot remains personal. An intentional pack drop and ordinary harvesting bundles are shared. Equipment survives death with the existing gold and supply penalties.
- Baseline gear chances are 100% for discoveries and guarded chests, 45% for supply caches, 28% for camps and slimes, 34% for caps, 42% for wolves, 14% for Maplewilds boars and 25% for guards. Luck improves gear and rarity rolls. After four finds without equipment guarantee a piece. After five sub-rare pieces guarantee at least Rare. Guarded treasure is Rare or better and one or two levels above the zone ceiling. Strong monsters can exceed the ceiling by one. All four sets have renewable sources.

The Trail chest always contains one piece of gear. Roll Common 52.5%, Uncommon 35%, Rare 12% and Epic 0.5%, regardless of item level or Luck. Reserve Legendary and Mythic loot for Whisperwood and Moonstone Ridge. For other sources divide a uniform roll by 1 plus Luck as a fraction, 0.035 times item level and another 0.65 for a guardian chest. Cumulative thresholds for Epic or better are 0.6% outside Whisperwood and 2% inside. Whisperwood awards Legendary or better below 0.3% and Mythic below 0.05%. Apply the Rare floor for guards and bad luck after checking the highest tiers. See [probability and quest checks](equipment-progression.test.ts).

Use the same painted maple coin for the purse, treasure, stored prizes and gold amounts. Play a short metallic double clink once per observed increase in the local purse. Respect muted effects. Loading, opening a chest, spending and other players’ gains are silent for this cue. See [gold pickup checks](gold-preview.mjs).

## Gear progression

Standard items remain level 1 equipment. Generated items retain their base sprite and gain a persistent ID, source, item level, minimum player level, optional skill requirements, modifiers, sockets, durability and upgrade count. Require the item level to equip. Rare or better finds at level 4 or higher have a 50% chance of an additional skill requirement at level 1 plus the item level divided by four, rounded down. Preserve legacy outfits, tool wear, pack positions and starter recipes. A locked-by-level tool must never block basic crafting.

| Rarity | Modifiers | Sockets | Parts recovered |
| --- | --- | --- | --- |
| Common | 0–1 | 0 | 1 |
| Uncommon | 1–2 | 0–1 | 2 |
| Rare | 2–3 | 1 | 3 |
| Epic | 3–4 | 1–2 | 4 |
| Legendary | 4–5 | 2–3 | 5 |
| Mythic | 5–6 | 3 | 6 |

| Set | Two working pieces | Four working pieces |
| --- | --- | --- |
| Autumn Ranger | +10% ranged damage | 20% arrow recovery |
| Fenwalker | +15% speed in marsh mud | 30% shorter poison and slow effects |
| Deepwood Hunter | +10% beast damage | +20% critical damage |
| Iron Sentinel | +5 armor | +25% knockback resistance |
| Timberland Pioneer | +15% gathering speed | +15% extra yield chance |
| Merchant's Fortune | +10% gold found | +10% shop discount |

Unique powers can appear on wolf and guardian-chest finds. Hearthguard grants knockback resistance, Galeheart grants movement speed, Foxfire grants critical damage and Orchard Star grants an extra yield chance. Broken gear loses its generated bonuses and set contribution. The original armor value of its base item still applies.

Use [slot-specific stat pools](gear.ts) for new modifiers, unique powers, gems and recipe improvements. Generate a spear with damage as its primary stat. Secondary stats can include critical chance, critical damage, knockback dealt, beast damage, attack speed, parry and tool preservation. Spear powers are Foxfire, Wildfang and Briar Guard. A working spear gives a 5% passive chance to parry incoming melee hits within 60° either side of facing. Cap this at 12%. A successful parry prevents damage and displacement and plays a blue-white deflection with a metallic ring. Broken weapons, hauling, rear hits, slams and spores cannot parry. Cap attack speed at +40%, building progress at +60% and preservation and the two bonus skill XP chances at 50% each.

Keep one pack grid visible across the equipment, crafting, shop and contextual tabs. Place clothing slots around the avatar and tools below. A tab change keeps a nearby container or workstation available. Opening an inspector or selecting a recipe spends nothing. Preserve physical slot indices while sorting and filtering. Check [equipment and station drops](pack-drag-preview.mjs) and [container transfers](storage-ui-preview.mjs) in isolated browser profiles.

Equipment details show requirements, comparisons, stat changes and Equip or Unequip. Play a private, item-specific sound on successful equipment changes. Keep service controls at workstations and basic repairs in Craft. Preserve inventory sorting and filters. Omit placeholder text for absent modifiers. Use a small diamond per socket. Show detailed gem choices when socketing. Show the set name alone until the player equips two working pieces. Permanently record each discovered threshold separately at two and four active pieces, even after removal or breakage. Only active thresholds grant stats. Inspecting a comparison never unlocks a bonus. See [gear pool tests](gear-pools.test.ts) and [browser checks](gear-preview.mjs).

### From stone to bronze

The first gear choice follows the patrol and Trestle Bench. A single finished item on either route unlocks the Smelting Furnace and Charcoal Kiln. Keep Moss and Flint independently available. The [workshop tiers](works.ts) share the normal supply, hammer, upgrade and cancellation rules. Gear workshop upgrades require one copper and then three bronze. The furnace takes two copper for Tier 2 and three bronze for Tier 3, the Bloomery. The first upgrade triples the construction work and the second takes six times the initial work, except at the furnace, where both take three times. It is already the heaviest site. The kiln has one tier.

After Reed’s patrol and construction of a Trestle Bench, show both the settlement and workshop paths in **Quest journal → Active**. Pin one at a time with **Track quest**. Rescue Moss and work toward a fletcher and storehouse at any point during metalworking. Keep the unfinished workshop path available after the rescue. Keep Reed’s equipment lesson, charcoal and Flint available after finishing bronze if still incomplete. See [route checks](quest-routes.test.ts) and [desktop and phone tracking](quest-routes-preview.mjs).

Offer **First planks** as an optional lesson. Point to four wood, a working axe, the bench and the finished tray in turn. A resident completing a batch also satisfies this lesson. After casting bronze, offer **A bronze saw**. Guide the player to two bronze ingots, one wood and a working hammer. Installing the saw improves only that bench. Keep the earlier axe recipe available at every unimproved bench. Existing planks work in all recipes.

Cast bronze from nine copper and one tin into ten ingots. Copper seams give six ore so one trip to Willowfen covers the first pour. Ingots and blooms stack in one tray slot.

Iron follows bronze. Mine rusty ironstone in Whisperwood or on Moonstone Ridge, smelt two with one charcoal into a bloom at the Bloomery, then hammer the bloom into a bar at Ember’s forge. Raw ore never goes into a new recipe outside a furnace. Two older uses remain, Ember’s ore repair and the fitting that settlements from before the workshops can still make. Ember’s blade takes two bars. Make iron spear points, bow plates and Ember’s armor from bars at the forge, never at the Trestle Bench. Ironstone keeps the old `ore` ID, so saves keep what they hold. A bronze batch under the old mix is handed back once on loading. Keep the [progression invariants](progression-invariants.test.ts) true for every new recipe. They cover reachable workshop tiers, smelting order, metal conservation, salvage and resource sources.

Keep the [quantity walk](progression-quantities.test.ts) free of dead ends. It plays the main progression from the first axe to the Ember blade with real gates, costs, yields and tool wear. Everything through the furnace must be affordable from Home Vale before regrowth. Later shortages are pinned as free relief, a wait or a purchase. Change that list deliberately with the balance.

Every material, recipe, building, furnishing, animal, creature, gem, lamp and path needs an entry in [the source ledger](claims.ts): a cited historical claim, an abstraction or a fiction tag. The claim records belong to Tangent (domain `amberstory`): change or add one there, pull it with `ground/pull.sh` into [the lock](ground/claims.lock.json), which is never edited by hand, and rebuild SOURCES.md. [ground/check.sh](ground/check.sh) checks the recipe graph against the claims' machine forms, such as stone before copper before bronze before iron. So does each step inside a recipe, in [recipeLinks](claims-coverage.ts). List every new exported data table in `contentTables` in the same file, with its claims group or the reason it needs none. The [claims test](claims.test.ts) and the Atlas fail and name whatever is missing. An honest abstraction or fiction label is enough to pass, so never invent a source. Read [SOURCES.md](SOURCES.md) before changing a recipe for realism. Only the operator marks a claim reviewed, on Tangent's claims page; `npm run claims:review` says where. See [ledger checks](claims.test.ts).

[Random command sequences](sequences.test.ts) check that items are conserved, that falls and rescue always leave someone able to lead, and that trades and absences are safe in shared worlds. Give each new item container and each new way to gain or spend items a place in the [census](sequence-census.ts) and [ledger](sequence-ledger.ts). Turn a shrunk failure into a [regression test](sequence-regressions.test.ts). When a station is destroyed, end hand crafts there and return materials being carried to it. A raid costs the building, never what it held: return hides on the rack, finished goods and supplies delivered for an upgrade. A departing member returns everything they had while led, including pack, outfit, gold, gems and worn tool parts, keeping the better piece of each.

Use [33 patterns](smith-patterns.ts) for axes, pickaxes, hammers, spears, clubs, flails, hats, body armor, gloves, leggings and boots. Track crafted material separately from rarity and item level. Repair and salvage at the matching workshop. Stone and Wildwood have no extra upgrades, copper allows one and bronze two. Preserve item identity and tool wear during transfer. See [manual progression](metalwork.test.ts) and [gear service](smith.test.ts).

The [production queue](industry.ts) owns up to six orders per station. Load ore when a hot batch begins and charge equipment materials on completion. Pause without losing progress on fuel exhaustion. A physical worker can start a passive batch and move on, while shaping needs continuous attendance. Flint uses town storage. Manual work draws from local supplies. See [production tests](industry.test.ts), [Willowfen](mining.test.ts), [manual browser journey](metalwork-preview.mjs) and [delegation](industry-preview.mjs).

#### Woodworking

At a Trestle Bench, split four wood into two planks in four seconds of active work. Require an equipped working axe and charge one use on completion. A copper or bronze axe takes two seconds. Fit a bronze saw with two bronze, one wood and a hammer strike after the first bronze pour. The fitted bench makes four planks in four seconds without an axe. Keep player output in the local tray and resident production in storage. Preserve the existing plank ID, bench service levels and checkpoints. See [woodworking tests](woodworking.test.ts), [continuous campaign](metalwork.test.ts) and [browser checks](woodworking-preview.mjs).

Use the materials available when each object is made. Keep lamps off the hide tent and out of empty starter rooms. Show wood pegs, stone edges, clay and lashings before smelting. Show the bronze saw only where installed. Keep loot, NPC possessions and the existing Ember story distinct from local workshop technology. Preserve the original art and use [the shared sprite mapping](material-art.ts).

#### Planned later metals

Let the Bloomery also take bog iron from Willowfen and iron ore from Moonstone Ridge. Wrought iron should favor heavy implements. Let Ember teach charcoal refining for steel and longer edge life. Reserve silver alloys for monster hunting, moonsteel for gem work and Embersteel for a masterwork at Ember’s forge. Keep the current Ember quest, regional resources and item IDs intact until these later recipes are implemented.

### Station levels and tiers

Keep the physical building’s existing `level` as its construction tier. Use `workXP` for experience on that individual station, starting at zero on old saves. Credit completed player and resident batches once, at one XP per second of base work rounded to the nearest integer, minimum one. Award one for instant services. No XP for queuing, pickup, transfer or cancellation. Keep experience through tier upgrades. A station reaches level 2 at 100 XP. Each next level costs 25 more. After n levels gained, the speed bonus is 25% × n / (n + 9). Apply it to timed work without changing materials, durability, output or service caps. See [station XP](station-xp.ts).

Show the tier, station level and XP progress bar without permanent numeric XP, service limits, speed text or batch controls. Reveal active benefits on hover, keyboard focus or tap. Leave the initial level without a benefits tooltip. Explain tier restrictions when an affected item is selected. Keep workshop action buttons still on hover. Progress in the menu follows the actual batch and pauses. Keep the tray available after completion. The tier button exposes costs, shortfalls, benefits and live work at the same site. Deliver from the pack, hold to hammer or let a resident build. Allow resuming paid projects and preserve existing cancellation rules. See [upgrade checks](station-upgrade-preview.mjs), [live progress](station-menu-preview.mjs), [quest guidance](gear-lesson.test.ts) and [station leveling](station-xp.test.ts).

Show all eligible stone and Wildwood choices on either route for Ready for the wilds. Guide dependencies, the queue, fuel and collection of the actual piece through bronze. See [guidance tests](gear-lesson.test.ts) and [both browser routes](gear-lesson-preview.mjs).

### Station service tiers

The workbench, forge, jeweler, Hafting Bench and Leatherworker’s Frame have one physical work slot apiece. Describe accepted gear in each empty slot. Show all equipped items above the scrolling pack and mute incompatible items. Use drag, Shift-click, tap or inspection to transfer a single actual item. Staging an equipped item removes its effects. Keep it at that station across travel, reload and reconnect. Return it explicitly to the pack or original equipment slot, with safe fallback when occupied. Block a return that would lose equipment. Only the owner sees the item. Preserve work slot identity during service and count its UID once in checkpoint validation. Reserve the six output slots for production. Confirm salvage before consuming gear. Basic field repairs remain in Inventory.

Both Inventory and station panels use the selected gear UID. Check the active building, level and supplies in the shared simulation on each action. Workbenches accept item levels 6, 12 and 100 at building tiers one, two and three. Forge and jeweler limits are 10, 16 and 100. Construction projects raise a single building’s cap on completion. A higher level station across town cannot provide access. Never alter an existing item to fit the cap.

Axes, pickaxes and hammers use the workbench. Physical weapons and armor through item level six can also use it. The forge handles physical weapons and armor at all supported levels. Accessories, unique powers and installed gems require the jeweler for upgrades and repairs. A vacant socket alone does not require the jeweler. Socket work always uses the jeweler. Salvage and modifier recipes keep their existing station rules and check the item level. Reforging checks the resulting level at Ember’s forge. Only upgrades at the forge complete Ember’s upgrade lesson.

See [station limits and upgrade tests](station-service.test.ts) and [comparison and station upgrade journey](service-preview.mjs).

### Station lessons

Visit a physical station to service gear. Validate location and supplies again on each action. Keep basic starter tool crafting and field repair in Inventory. Parts take four seconds of active work, stack to 20 and occupy real slots. A binding uses 2 fiber, a spearhead 2 stone and 1 wood, and a fitting 1 copper and 1 wood after a gear workshop reaches level two. Spend at completion.

- At the Trestle Bench after crafting your first gear, optionally claim one worn practice spear, make and collect a binding, repair the spare and salvage it. Repair costs one binding per 40 lost durability rounded up, at most three. Salvage consumes an unequipped piece, returns its gems and yields spearheads for spears, fittings for other tools or armored pieces and bindings otherwise. Gear made at Ember’s forge instead returns one of its own ingredients, an iron bar for metal pieces and leather for the beret. Confirm valuable salvage. The first salvage after repair teaches Keen, Sturdy and Thrifty.
- At Ember’s forge, select the anvil to hone an edge or work on gear. Upgrade the primary stat by one up to +5. Each rank costs that many fittings plus a spearhead for spears or a binding otherwise. Armor upgrades add 10 maximum durability while preserving existing wear. The blade quest teaches Swift, Fierce and Heavy. Improvements replace a chosen modifier with a compatible learned effect at its item cap. Charge one binding and one spearhead for spears, or one binding and one fitting otherwise. Reject duplicates and ineffective changes.
- After the Ember blade, teach upgrading, then building the jeweler’s bench with 10 wood, 6 stone and 1 iron bar. Grant one amber with the first bench. Teach gem setting using a socketed find or the forge’s guaranteed beret pattern. Rubies add damage, sapphires movement, emeralds gathering, amber Luck and diamonds critical chance. Only compatible gems fit. Active raids take precedence.

A forge unlocks the beret pattern. Find the four armor patterns in treasure and monster rewards. Forge Rare gear at the lower of the player's level and the active forge cap, with the normal four-second idle timer and no additional skill gate. Preserve the gear and its condition through equip, swap, transfer, checkpoint restore and multiplayer.

## From the first delivery to the town watch

1. Initially offer Forager. Show the resident’s live status beside their name, including Idle when unassigned. Opening Fern’s profile highlights the actual Assign Forager button with a gold mushroom badge. Mark only the active job green with a check. Clear the pointer after assignment. Keep future job unlock tips in Town → Workforce and off individual Activities cards. Remove the final priority to unassign a worker. Use the same guidance for the first Spearman and Fletcher. Fern’s first actual haul unlocks Wood, Stone and Build, plus tanning with a rack. Teach the player to weave and give the first basket while Fern is out gathering. Woodcutters need axes, miners need pickaxes and builders need hammers. Each working copy wears down independently. Stop work and explain missing or broken tools. Foragers and farmers can work by hand.
2. Meet Reed in the Maplewilds after Fern’s first haul. The first tent and meeting Reed pay a combined 20 gold. Invite him there with 10 carried food and 15 gold. Guide the player to another free bed. Reed brings a locked wooden spear. Assign Spearman and reach a patrol point with an equipped spear outside a raid. Selecting the job alone earns no patrol reward.
3. A completed patrol and workbench unlock Planks, Fiber and Moss’s rescue. Cut grass by hand for one fiber or use a sickle for two. Grass renews after two in-game days. All deposits mature on the calendar while occupied, except under buildings or active sites.
4. Approach Moss in the northwest Maplewilds for a personal two-wave encounter. After two seconds, two level 2 wolves enter from the edges. Allow five seconds to regroup before another two wolves and a slime arrive. Stagger arrivals by 24 ticks. The attackers pursue throughout the region. Moss stays safe and provides covering fire within 335 units, leaving the finishing blows to the player. Falling or leaving the Maplewilds resets the unfinished fight. Keep ordinary enemies separate. Victory grants the spare bow, 20 arrows and the town arrow recipe once. Hold overflow for collection in Inventory. Moss camps by the home gate indefinitely until invited, then takes a bed and joins as an archer with a separate bow and 20 arrows.
5. Keep Weapon and Ranged equipped together. In Auto mode, click a monster or boar to approach within 320 units and fire. Within 113 units switch to melee. A shot uses one carried arrow and trains Archery on hit. Base damage is 10 plus two per Archery level above one, with equipment and hunger modifiers. Combat remains the melee skill. A bow kill completes First volley.
6. Store carried arrows in stacks of 20. At the physical Trestle Bench, make one bundle each of shafts, flint points and feather fletching. Collect each bundle before assembly. One wood, one flake and one feather represent the three bundles’ inputs. Assemble them with one fiber and one pine resin. Show the point, feathers and bindings as the work advances, with a feather brush and a wooden clatter. Verify the [bench and walking route](arrow-bench-preview.mjs). The [Atlas evidence](claims.ts) describes two Copper Age arrows. Birch-bark tar is attested on the find. Pine resin, the dedicated station, time and batch scale are game abstractions. Collect the arrows from the workbench. Count only deposits after this craft toward the first 10 delivered. Player shots draw from the pack. The town stock serves resident quivers. Invite the next settler after Moss joins and the delivery is complete. Assign that settler as Fletcher. Training a fletcher unlocks the storehouse separately from Pip’s invitation.
7. Teach basic tools and the hunting spear by default. Share learned recipes across the town. Show the next job requirements in Workforce and the next recipe requirements in Craft and hide undiscovered treasure patterns. The first farm delivery unlocks wooden spears and bows. Advanced armory weapons also require recruiting Ember and building a forge. A personal replacement bow uses 3 wood, 3 fiber and 1 leather at home with a workbench.

## Quest rewards and leveling

Use a stable ID per quest. The simulation grants the reward to its player at completion and stores the tick in the player’s history. Opening the journal, switching hints, checklist progress, cancelled crafts, upgrades and repeating an objective give no extra quest payout. Gathering supplies for a building, placing the plan, delivering supplies and finishing stages are parts of one construction quest. Pay on completion of the building. Ordinary action XP remains independent. The two Ember storyline payments replace their previous fixed quest payments.

| Quest | Player XP | Additional reward |
| --- | ---: | --- |
| Gather your bearings, craft the axe, equip the axe | 5 each | |
| Chop your first tree | 10 | 3 Logging XP |
| Gather for the pickaxe, craft it, equip it | 5 / 8 / 5 | |
| Mine your first rock | 10 | 3 Mining XP |
| Gather for the hammer, craft it, equip it | 5 / 10 / 5 | |
| Clear a space | 12 | |
| Build the tanning rack | 15 | 2 wood |
| Gather for the spear, craft it, equip it | 8 / 12 / 5 | |
| Hunt a boar | 20 | 5 Combat XP |
| Collect the hides, tan two leather | 8 / 15 | |
| Build the first tent | 25 | 10 gold |
| Place Fern’s bedroll | 15 | |
| Welcome Fern | 25 | 5 food |
| Give Fern a job | 10 | |
| First food delivery | 15 | Wood, Stone and Build jobs |
| Build a weaving station | 15 | |
| Weave a gathering basket | 15 | One basket at the weaving station |
| Give Fern her basket | 20 | Basket orders |
| Explore the Maplewilds and meet Reed | 25 | 10 gold |
| Second tent, welcome Reed, first patrol | 20 / 20 / 30 | Reed’s spear |
| First plank batch, install a bronze saw | 10 / 20 | |
| Build either gear workshop, finish one piece | 20 / 30 | Two fiber and eight gold |
| Collect copper ore, build a furnace, smelt copper | 20 / 25 / 30 | Five Mining XP |
| Invite Flint, build a kiln, make charcoal | 25 / 15 / 15 | |
| Make copper gear, smelt tin, cast bronze, craft bronze gear | 40 / 25 / 45 / 60 | 20 gold |
| Claim spare, repair equipment, salvage equipment | 5 / 15 / 20 | A spare spear and three workbench recipes |
| Upgrade equipment, build a jeweler’s bench, set a gem | 40 / 45 / 50 | Amber on first bench |
| Rescue Moss | 50 | 15 gold, 6 wood, 2 leather, bow, 20 arrows, one feather and arrow recipe |
| Equip bow, first volley, welcome Moss | 5 / 25 / 25 | Moss brings personal equipment |
| Craft ten arrows, deliver ten, train a fletcher | 15 / 30 / 35 | |
| Build a workbench, build a cottage, make a bed | 25 / 30 / 15 | |
| Build a storehouse | 45 | First shelf included |
| Optional wagon workshop, two wheels, assemble cart, place a chest at home | 35 / 20 / 40 / 60 | 15 Carrying XP on placement |
| Recruit Pip | 30 | |
| Establish a farm | 40 | 4 wood and 2 food |
| Confirm a field plan, assign Pip | 20 each | |
| First harvest | 35 | 5 Foraging XP and basic weapon recipes |
| Furnish a hearth | 20 | |
| Recruit Ember | 50 | Ore repair recipe |
| Build a forge, assign Ember, visit the blacksmith | 50 / 30 / 40 | |
| Gather ironstone | 60 | 5 Mining XP |
| Forge the Ember Blade | 100 | Ember blade and 30 gold |
| Defend your town after forging the blade | 150 | Warden’s plume, a pin with 1 armor |

Send supply rewards to storage. Before the first container, use the pack if the reward fits. Protect excess rewards until storage is available. An equipped damaged tool can be restored for one ore through Inventory → Craft after Ember joins. The plume goes to the pack or waits in storage until there is space. Keep it out of the shop. The defense quest bonus stacks with the regular raid payment of 15 XP and 20 gold.

Show the active payout and completed quests in the journal. Record inferred older completions with tick −1, without retroactive grants. Keep earned history across saves and playtest checkpoints. The first render and initial room snapshot establish a baseline, without celebrations.

Award XP immediately in the simulation. Animate the visible player, town and skill values together with their respective fills. For particle trails, hold the original value until the first arrival, then move the leading edge and counter together. Briefly show full progress before rolling into the next level. Coalesce rapid gains without losing XP. Use short fills for ordinary gains. Reset to the authoritative total on load and respect reduced motion. See [timing](xp-flight.test.ts) and [browser checks](xp-flight-preview.mjs).

When a single action triggers several milestones, queue a quest banner, then a three-second gold player-level reveal with maple leaves, light rings, XP-bar glow and fanfare, then a local town reveal when applicable, then skill celebrations with their own icon, level and chime. Keep each skill banner visible for at least 4.5 seconds so the perk is readable. Keep movement and input available. Respect sound effects settings and reduced motion.

Player, town and skill levels each use their own ten-level tiers. Levels 1–9 retain the original celebration. At 10 add a star crest, rays and richer harmonies. At 20 add flanking maple leaves and curved particle paths. At 30 crown the crest. Keep each tier through the next nine levels. Later tiers increase glow, reach, particle density and duration with diminishing growth to bound rendering cost. Exact multiples of ten also trigger a bonus wave, a banner glint and a closing chord. Skills keep a smaller green effect. Reduced motion preserves the crest and level text without moving particles. See [tier checks](level-effects.test.ts) and [milestone playtest](level-preview.mjs).

## Invite-only multiplayer

Host a validated campaign copy or a fresh world. Keep the original browser campaign, active playtest and named checkpoints separate. Membership is bound to a seat. Use one owner, one AI rival and two human guests. Show a Amberstory QR code encoding the same one-use invite as the copy and share actions. Render locally. Invite links require explicit acceptance. Preview must never consume the invitation. Keep recovery and membership secrets out of shared links, ordinary telemetry and game snapshots. Only the owner manages access, player raids and backups. Removing access never recycles a town.

A world advances while any member is online. Pause personal needs, held input, residents, production and raid deadlines in unoccupied human towns. Do not give an inactive town a wall-clock catch-up when it returns. Visitors can explore without withdrawing the owner’s stored items. Keep private drops private. Require consent for trades between humans. Player raids start off. Keep the simulation authoritative on the server, send a fresh baseline at reconnect and never replay queued actions.

See [membership tests](world-store.test.ts), [access and simultaneous invite claims](world-service.test.ts), [offline simulation](multiplayer.test.ts), [wire tests](world-wire.test.ts), [desktop and phone play](multiplayer-preview.mjs) and [hosting handoff](multiplayer-handoff-preview.mjs).

### Wildlife skill progression

Base meat is rolled once per animal. Each eligible part independently offers at most one extra unit from Processing. Keep two hides on boars and antler on bucks only. Durations scale from two seconds for smaller parts and three for hides, antler and meat. See [size and save tests](carcass.test.ts).

| Size | Example | Raw meat | Time | Knife wear per part | Processing XP per part |
| --- | --- | --- | --- | --- | --- |
| Tiny | Squirrel | 1 | 40% | 0.25 | 2 |
| Small | Rabbit | 1–2 | 65% | 0.5 | 3 |
| Medium | Fox | 2–3 | 100% | 1 | 4 |
| Large | Boar | 3–5 | 140% | 1.5 | 5 |
| Very large | Deer | 5–8 | 180% | 2 | 6 |

Use [personal progression](progression.ts) for Hunting and Processing. The next rank costs 50 XP plus 10 per completed rank. Scale each bonus by completed ranks divided by completed ranks plus nine. The limits are 50% extra damage, 40% shorter detection distance, 80% extra processing speed and 35% chance of a bonus unit. Existing skills retain their costs. Old saves start both skills at zero XP. Verify [level boundaries and migration](field-skills.test.ts), [hunt credit](hunting-skill.test.ts) and [harvest behavior](carcass.test.ts).

## Playtest mode

The Campaign tab opens the interactive quest map. It shows all 79 quests. The journal uses the same layout with revealed quests only. The tracker’s branching icon centers its tracked objective. Choose a card to inspect requirements, highlight routes in either direction, and follow references to Atlas. Drag or use arrow keys to pan. Zoom with the wheel, a pinch, or plus and minus. Fit shows the whole graph. Chapters folds the map into ten chapter cards. Select one to expand its quests. Each view remembers its selection, pan and zoom during the session. List view remains available in both places.

Use [unlock rules](unlock-rules.ts) for connections. Chapter order is presentation only. A building or resident link points to the relevant milestone. Check the current building or person separately from the recorded quest. Solid connections mark required paths and dashed ones mark alternatives. The details show AND and OR groups. Browsing never grants credit or loads a save. Campaign offers explicit Before and After actions, or a named earlier checkpoint when one recorded save covers the nearest required branches. Ambiguous cases stay browsable. The two tool maintenance sessions remain separate. See the [interaction check](quest-map-preview.mjs) and [journal check](quest-routes-preview.mjs).

The Campaign tab uses complete solo saves captured by [the Traditional driver](atlas-tools/checkpoints.ts). Replay each interval from a decoded checkpoint, check earned quests and preserve both neighbors. Keep the generated files in the build. Save only the active selection and explicit checkpoints to browser storage. The maintenance exercise releases the journal after repair. See [the campaign browser test](campaign-playtest-preview.mjs).

Prepared feature and stress scenarios generally start with all four assembled tools and pre-existing tool milestones, with no XP payout. Preserve scenario-specific equipment, including flails. The opening material and component exercises start without tools. First-tree reward exercises start with the axe, and focused component tests prepare only the parts and tools needed for the exercise. Keep saved campaigns and checkpoints unchanged when revising presets.

From solo play, open **Settings → Device → Playtest** or press **F8**. Choose Campaign, Feature tests or Stress tests. Filter by First steps, Exploration, Workshops, Equipment, Town and defense, Time and light, Field tests, HUD, or Rewards. The active preset is highlighted. Without an active test, resume starts a fresh world. Keep sandbox instructions local to the playtest and never let them grant quest rewards. Use the flask next to Settings to reopen the menu. Show the scenario and time controls inside the menu. Hold simulation time while the menu is open. Players can pause, advance one simulation tick (50 ms), and select 0.5×, 1×, 2× or 5× speed. **Return to main game** resumes the normal solo slot.

| Preset link value | Starting state |
| --- | --- |
| `priorities` | Drag Build above Forager for Fern. The hammer and supplies for a weaving station are ready. |
| `forage` | Assign Fern, then start her basket while she gathers food. |
| `depleted` | All wild food is picked. Assign Fern and build a weaving station with the supplied materials. |
| `reeds` | Hand-gather river reeds and forest ferns, then weave. |
| `weaving` | Use Fern’s missing-basket icon to weave and give a basket. |
| `reed` | Invite Reed in the Maplewilds with a second tent at home and the full gift in your pack. |
| `repair-lesson` | Take Reed’s spare spear at the workbench and learn to recover parts. |
| `rescue-wave`, `rescue-regroup` | Resume at the initial warning or the five-second break before wave two. |
| `rescue` | Approach Moss in the Maplewilds. A free bed awaits at home. |
| `fletcher` | Reed and Moss are on guard. Assign Ivy to make arrows with stored arrow parts, fiber and resin. |
| `archery` | Equip the bow alongside a spear and practise archery and crafting. |
| `military` | Rally two spearmen and a stocked archer during the raid warning. |
| `breach` | The wall is down, an archer has no arrows, a guard is wounded and militia join the fight. |
| `supply` | Watch a fletcher supply the archer and build a reserve at the bench. |
| `hunger` | The food supply is empty. Replenish it or assign a farmer to restore meals. |
| `supply-cache` | Open the cache and pick up its contents from the ground. |
| `camp-loot` | A tent with supplies to collect or spill. |
| `camp-empty` | An empty tent with salvageable materials. |
| `camp-monsters` | An occupied tent for testing combat, retreat and demolition. |
| `roads` | Paint, pave and remove town paths. Compare handcart speed on dirt and cobble with 100 stone available. |
| `companions` | Select Fern and Reed in Town, set independent priorities, form a party and use quick orders. |
| `party-copper` | Fern works the north vein in Willowfen. Trade nearby or send her home to unload. |
| `party-defense` | Resume the encounter. Reed intercepts a slime while Fern retreats, then both resume their tasks. |
| `escort` | Reed is walking home near a hostile slime. Revive him with carried food if he falls. |
| `watch` | Provoke a boar in range of an armed spearman. |
| `tusker`, `matriarch`, `briarking`, `titan` | Paused near the four regional guardians. |
| `crossing-wild` | Clear the eastern approaches to King’s Crossing. |
| `crossing-build` | Build the southern bridge in three stages. |
| `crossing-trade` | List goods and staff a market stall. |
| `crossing-night` | Protect a stocked stall after sunset. |
| `social-meeting` | Talk, share a meal or make a promise, then switch characters and compare opinions. |
| `social-rumor` | Follow one report and get independent confirmation. |
| `social-repair` | Offer restitution to someone the founder harmed. |
| `social-merchant` | Compare quotes and opinions when switching at the traveling merchant. |
| `social-conflict` | Test deliberate hostility, protection and rescue in a separate solo world. |
| `social-treaty` | Negotiate with a neighbor using real stocks and agreements. |
| `marketday` | Delivery supplies at King’s Crossing. |
| `tailoring` | Regional supplies and a home forge. |
| `fall-near`, `fall-away`, `fall-all` | Practice a rescue in the clearing, from another region or after the entire group falls. |
| `night-watch`, `last-stand` | Watch Reed fight after his spear breaks, or follow an assault after a character falls through dawn and rebuilding. |
| `sunrise`, `sunset`, `midnight` | Watch phase lighting, visual coverage and settlement danger. |
| `bench-upgrade` | Resume a Trestle Bench upgrade with three wood delivered. |
| `bench-practice` | Make the final batch to reach station level two, then collect it. |
| `splitting` | Visit the bench with a working axe and split wood for the first tray of planks. |
| `copper-bank` | Mine the western Willowfen seam, pick up copper and invite Flint with six food. |
| `alloying` | Use the upgraded furnace with tin ore, charcoal and copper ready. |
| `bronze-saw`, `sawmill` | Install a bronze saw with a hammer or use the fitted bench to cut four planks. |
| `artisans`, `smelting`, `bronzework` | Choose a gear workshop, run a manual furnace or delegate bronze casting. |
| `sleeping`, `exhaustion`, `regrowth`, `night-hunt` | Sleep in the tent, inspect fatigue, inspect calendar growth or meet nocturnal enemies. |
| `fen-night` | Resume on the home trail in Willowfen and evade the reedlurker. |
| `willowfen` | Paused on the marsh road between Home Vale and King’s Crossing. |
| `ridge` | Paused near the crystal mine between Whisperwood and King’s Crossing. |
| `explore` | Fern has a job. Follow the Maplewilds marker to Reed. |
| `loot` | Trail chest nearby in the Maplewilds. |
| `cart` | A furnished settlement with workshop supplies. Build two wheels, assemble a cart and bring home the Trail chest. |
| `loaded-cart` | The Trail chest is already aboard. Follow the western trail home, then place the chest. |
| `parry` | Paused in front of a wolf. Resume or step once for a guaranteed opening spear deflection. |
| `forge` | Inside Ember’s forge with an anvil, known patterns and all upgrade parts. |
| `jeweler` | Beside the jeweler’s bench with a socketed beret, spear and compatible gems. |
| `duel` | Level 3 slime in striking range. |
| `gear`, `sets` | Start at a workbench with parts, all three stations and either a worn spear and varied gear or four complete sets with hidden bonuses. |
| `quest-reward` | Click Fern and invite her with the three food in the pack. |
| `level-up` | Pick a branch to reach player level two. |
| `skill-up` | Pick a branch to reach Foraging level two. |
| `combo` | Press F for the tree quest, player level two and Logging level two. |
| `level-10`, `level-20`, `level-30` | Press F to reach the selected level for both the player and Carrying. |
| `bedroll` | A newly built tent, 1 wood, 2 fiber and 3 food for Fern. |
| `storehouse` | Fletcher trained, three stages of storehouse materials in the pack. |
| `storage` | Inside a storehouse at the first shelf with an extra shelf, supplies and a spare axe. |
| `before-fern` | Tanning rack complete. Tent cover supplied, 150 of 160 work done. One hammer strike starts Fern’s 80-tick arrival. No food in pack or storage. |
| `recruitment` | Fern waiting at the gate with a spare bedroll and no food. |
| `fresh` | Empty tool slots and pack. |
| `craft` | Materials for an axe. |
| `build` | Tools equipped, two trees and one rock cleared, ready to place a rack. |
| `town` | Four workers, Pip and a working farm. |
| `raid` | Fortified town ready to call a wave. |
| `large` | 199 workers and Pip, upgraded cottages and a farm. |
| `flail-novice`, `flail-master` | Resume the same fight with weapon proficiency 1 or 10. Compare the club in the pack. |
| `compare-gear` | Inspect stone weapon and tool recipes at a Hafting Bench. |
| `batch-handoff` | Start a batch at the bench and leave it to Fern. |
| `hive` | Inspect combs, harvest surplus, retreat and check the field satchel. |
| `riverbank` | Gather a nodule on exposed gravel and inspect the river with F8. |
| `flint-trail` | Travel from depleted Home Vale to the next region for loose flint. |
| `flint-axe` | Make all four tools from components, compare bindings and disassemble an axe. |
| `throw-chain` | Throw the flint spear, then use the bronze and stone spares, pebbles and sticks. Pick up the original spear to restore it. |
| `spear-hunt` | Switch the equipped spear to ranged, throw at a rabbit and retrieve it. |
| `small-game` | Start with pebbles ready and branches in the pack. Try the squirrel and bluebird. |
| `dressing-small` | Compare squirrel and rabbit portions, time and knife wear. |
| `dressing-large` | Compare a boar with a buck. Keep both hides and the buck’s antler. |
| `deer-hunt` | Compare a buck and doe with a bow, arrows and a knife in the Maplewilds. |
| `spear-resin` | Find a standing pine and collect raw resin on a leaf, then make the point and cord and assemble the flint hunting spear. |
| `worn-binding` | Continue the recorded settlement after installing a spare plant cord. Feature tests retain the separate sinew practice exercise. |
| `held-work`, `craft-priority` | Pause and resume work at the bench or follow Fern completing a binding order. |
| `busy-day` | Compare exertion costs on a character approaching the meal and fatigue thresholds. |
| `crossing-exits` | The path to Willowfen passes through the nearer Maplewilds exit. |
| `crowded-sites` | Inspect nearby sites with no supplies, partial supplies, complete supplies and partial work. |
| `xp-stream` | Collect four piles of logs in succession to cross player, Logging and Carrying level thresholds. |
| `settlement-clearing`, `settlement-tent`, `settlement-camp` | Compare an open clearing, one shelter and a tent camp at 125 town XP. |
| `settlement-hamlet`, `settlement-village`, `settlement-town` | Compare a cottage, a village with a workshop and an established town at the same XP. |

In an active playtest, **F8 → Loot controls** generates a selected item, a four-piece set or a persistent outdoor chest. Item requirements still apply. The test chest uses the regular 12 slots and transfer rules. Opening, depositing, hauling and installing it preserve a single copy. Never overwrite the contents when Spawn chest is pressed again.

Use `?playtest=before-fern` to start the preset, or `?playtest` to resume the active test. A preset replaces only the active test slot. Keep the campaign and its appearance untouched. Never apply a preset to a multiplayer room. Use fixed initial simulation randomness and retain its position, inventory accessors and active resident detours on checkpoint restore. Visual and audio variations are independent.

Named checkpoints are local full-world snapshots. Require confirmation before overwriting a named checkpoint or deleting one. Keep a separate rolling automatic checkpoint for each milestone, including the last tent strike, the completed tent, Fern’s arrival, her spare bedroll, the first resident, first food delivery, weaving station, basket gift, patrol, rescue, first volley, arrow delivery, fletcher assignment and completed storehouse. Also record the first planks, workshop, gear, copper discovery, furnace, copper, copper gear, Flint recruitment, tin, bronze, bronze gear, bronze saw, workbench, practice spear, first repair, salvage, chest opening, two- and four-piece set discoveries, Ember blade, first upgrade, jeweler, gem setting, wagon workshop, wheels, cart, loading and delivery. Importing a playtest JSON file adds a checkpoint without activating it. Ordinary campaign saves are not playtest files.

## Recruitment and settlement

The first tent or furnished bed brings Fern to the east gate after four seconds. She waits indefinitely. Reserve the first bed for the player. Use Furnish to craft a second bedroll inside the tent from 1 wood and 2 fiber before Fern can join. The journal tracks a free place, the gift, and the invitation, then teaches the first job assignment. Prefer painted icons with current and required quantities over repeated resource labels. Use the Town bed icon and count only compatible open beds, excluding the player and occupied places. In an invitation, show every check and explain each icon on hover or focus. Hovering or focusing a blocked invitation shows only the unmet icons and counts. Keep the requirements readable on touchscreens and in the journal, tracker and gate roster. See [invitation checks](invite-preview.mjs) and [cursor checks](pointer-preview.mjs).

Gate invitations draw food from storage first, then the pack. Specialists live out in the world until invited and require carried food. Check the player's zone, distance, available home and requirements again when they confirm. An unsuccessful invitation costs nothing.

| Visitor | Where to invite | Housing | Other requirements |
| --- | --- | --- | --- |
| Fern | East gate | Spare bedroll in the first tent | 3 food |
| Moss | Home camp after rescue | Tent or cottage | Free bed only |
| Later settlers | East gate | Tent or cottage | 10 food and 15 gold |
| Reed, first defender | Maplewilds | Tent or cottage | 10 carried food and 15 gold |
| Pip, farmer | King’s Crossing after first patrol | Tent or cottage | 6 carried food and four planted cells |
| Ember, smith | Maplewilds | Cottage with a hearth in the same room | 6 food and Pip in town |
| Saffron, merchant | King’s Crossing | Cottage | 6 food and at least three residents |
| Rowan, warden | Whisperwood | Tent or cottage | 6 food and a working wall or a watchtower |

Track met contacts with pending invitations under Recruitment in the Quest Journal. Allow simultaneous contacts, including Reed, Moss and gate visitors. Show one guided main quest and active side quests for finding Pip and building or using the wagon. Each quest and recruit folds independently in each view. Preserve fold state through live progress updates. Keep old exploration payouts and resident identities. See [Reed’s patrol and Pip’s invitation](patrol-preview.mjs). On the HUD place their live checklists below the active quest. Keep the two headings independently collapsible and remember their state across reloads. Clicking the quest or a recruit opens the corresponding journal entry. Hide Recruitment when nobody is waiting. Reuse the conversation checks and show the location, role and number of requirements met. Update progress without changing the active quest or allowing remote invitations. Clear only the matching entry when a resident joins. See [recruitment checks](recruitment.test.ts) and [Maplewilds playtest](contacts-preview.mjs).

Once the story conditions are met and at least 30 seconds have passed since the last invitation, the next settler arrives, waits two minutes and returns one minute after leaving. Keep the timer in the save. Show a settler’s trait and preferred job before invitation. Recruiting a specialist during the visit leaves those details unchanged. Recruiting a specialist and assigning their workplace are separate actions. Losing a workplace releases its specialist for reassignment.

### Companion expeditions

Any settled resident can join outdoors in their own town. Preserve their bed, kit, cargo, town priorities and job progress while travelling. Pause their contribution to town staffing and specialist services. Keep a separate ordered list for Defend, copper, tin, ordinary ore, stone, wood, food, fiber and collecting. Follow when nothing is available. Use the existing equipment and six personal inventory slots. Auto issue can borrow a qualified tool from stock on departure. Keep locked equipment with its owner.

Search within 300 units of the leader, finish a last swing within 375 and catch up past 400. Target one real node, avoid other harvesters and spend durability. Keep a broken item icon and warning above a companion until the item is repaired or replaced. Retreat unless assigned to Defend. When a weapon breaks, is absent or runs out of ammunition, prefer a usable backup, then fight at close range for 20% damage. Respect committed attacks, ammunition, armor, neutral creatures and bee exclusions. Regroup follows without working, Hold stays in place, Resume restores priorities and Return home walks the trail back. Downed companions need a nearby revival with one food. Feed from personal supplies or the nearby leader’s pack in the field. Wait outdoors during indoor visits. Transfer nearby or unload gathered goods into available town storage on arrival. Keep excess goods in personal slots.

Leadership starts with one slot. At 50 XP per level, unlock a second at level 3 and a third at level 8. Award 2 XP per completed harvest and 3, 6 or 12 XP per assisted regular, elite or guardian kill. Award each participating leader once. Train the resident’s occupational skills separately. No XP for travel, issuing orders or collecting loose drops.

See [expeditions](party.test.ts), [harvesting](companion-gather.test.ts), [defense](companion-combat.test.ts) and [party controls](companion-ui-preview.mjs).

### Travelling residents

Reserve a bed and issue the recruit’s equipment on invitation. Walk the actual map route through trail exits and around town structures. Travel continues offscreen during simulation. Hostile monsters can target recruits within 240 units when no player intercepts. Preserve location, health, reserved housing and preassigned duties across save and restore. Display HP and location in the HUD and World menu. At zero HP the recruit waits indefinitely for their player to revive them nearby with one carried food. Restore 50 HP with 60 ticks of protection. Begin jobs, patrols and indoor services on arrival. See [escort simulation](escort.test.ts) and [escort playtest](escort-preview.mjs).

### Homes and work

- Give each newcomer a specific compatible home, preferring simpler accommodation. Use the hide-and-fern ground mat for tent bedrolls, including the placement preview and quest. Reserve framed beds for cottages. A tent starts with one bedroll and has room for a second. Its 704 × 396 painted hide interior uses packed earth and straw. Scale uniformly, keep feet between y=16 and the flap at y=168, and constrain furniture to the compact floor with a clear central approach. Show only valid placement cells. Older tent layouts move inside the new walls without changing pouch IDs or stock. The first bed remains reserved for the player even while traveling. Each placed cottage bed houses one, three or six residents at building levels one, two or three. Legacy cottages without a furniture list count as two beds. Preserve old room identities and existing residents when loading a save.
- In Town, let the player move a resident to a vacancy or swap compatible occupants. Keep the assignment through reloads. If housing is lost, try other suitable homes. Residents without shelter start resting one minute earlier.
- Town uses six painted icon tabs with hover and keyboard labels. Residents shows population including the player, occupied and total beds, unassigned residents, available workers, food and arrows. Count unassigned jobs independently of momentary activity. Exclude wounded residents, militia, haulers and specialists from immediately available labor. Show town XP, next unlock, usable storage, free slots and net food outlook above the paginated roster. Include recruited specialists only. Put livestock and upgrades under Buildings. Keep Workforce, Armory and Defense separate.
- Clicking a resident in the world or on the roster opens Activities, Equipment, Inventory and Skills. Activities groups the unlocked icon buttons by Food, Materials, Production, Crafting and Defense. Farmers work in Production. Keep specialist assignments on their own profiles. Inventory shows both inventories, actual cargo and personal arrows. Skills show retained levels and XP toward the next level.
- Show a tent or cottage with a level badge on each home button. In the player’s outdoor town, selecting it highlights that home for eight seconds or points toward it offscreen without moving the player. Disable the button elsewhere. Keep a separate move or swap control. Exercise both mobile and desktop layouts in [the Town journey](town-preview.mjs) and a 200-person settlement in [the recruitment journey](recruitment-preview.mjs).
- General workers switch jobs freely. Retain XP separately for every occupation and return unused ammunition when leaving archery. Named specialists retain their workplace roles and can join the militia. Preserve cargo during job changes and temporary defense duty.
- In Activities, drag a job into the priority list or drag a row to reorder it with a mouse or touch. Show the insertion point before release. Click a job to assign it alone. Shift+Enter appends a focused job and arrow buttons move it. Use the first job with available work, suitable equipment, supplies, a safe route and room for output. Recheck higher priorities as work changes, preserve deliveries and wait when all choices are blocked. When storage blocks delivery, show the painted crate with a warning triangle and an accessible explanation on the nameplate, roster and resident sheet. Every resident tab should explain the held cargo, how to free a slot and when delivery resumes. Link to Town storage and highlight an existing project, unlocked plan or appropriate storage furnishing. Missing work tools should point to Craft when needed. Shortcut guidance ends when the menu closes and never changes the tracked quest. See [resident guidance](resident-help.test.ts) and [alert playtest](resident-help-preview.mjs). A builder with Forager second should gather between supplied plans. Respect equipment locks and return borrowed tools. Save the order separately from the active job. See [worker tests](residents.test.ts), [equipment tests](armory.test.ts) and the [Activities playtest](priority-preview.mjs).
- Each 600 XP adds a skill level up to level five. Each additional level adds 5% to work rate. Preferred work and Quick learner each double XP. Fleet-footed adds 10% walking speed, Diligent adds 10% to work rate. Resident equipment level is one plus total job XP divided by 600 rounded down. Relevant training satisfies equipment skill requirements.
- Workforce changes staffing once per explicit action. Recommendations identify an eligible idle worker and job, account for supplies, tools and tutorial milestones, and recheck the choice on click. Count controls assign or release people in the selected role. Exclude ordered assignments from staffing changes. Never redistribute workers in the background. Loading a former automatic policy retains jobs and equipment locks while clearing recurring targets. Food reserves and automatic gear issue remain separate controls.

### Physical storage and town progression

Start with 24 pack slots. Award one more slot at Carrying levels 2, 3, 5, 8, 13, 21, 34 and 55. The Expedition pack lining adds six slots. Preserve previously equipped Trail and Expedition packs (+24 and +60) without offering new pack upgrades. Keep occupied slots from earlier saves and named checkpoints at their original indices. They count toward the current limit and can be emptied but cannot receive new stacks. Quick stack tops up matching material stacks in the open container and leaves empty slots untouched. See [capacity tests](capacity.test.ts) and [storage tests](storage.test.ts).

Build the storehouse from 8 stone, 14 wood and 6 planks in three stages after the first fletcher assignment. Every new tent has a pouch, and every new storehouse has a built-in shelf. Storage follows the building ID and furniture position in the room's item list. Moving a shelf preserves its contents. The town view lists each container and its contents, with a locator for its building. Manual deposits and withdrawals require visiting the actual container in the correct town and room. Construction deliveries still use the pack or the assigned builder. Crafting at home uses town materials first. Residents eat, refill quivers and draw eligible equipment from stock.

| Container | Slots | Availability |
| --- | ---: | --- |
| Tent pouch | 6 | Built in |
| Hauled treasure chest | 12 | Place in town from a loaded handcart |
| Outdoor crate | 10 | Town level 2, 6 wood |
| Cottage chest | 10 | 2 planks and 2 wood, keeps the separate 10 gold bank |
| Shelf | 16 / 24 / 32 | One included, extras cost 3 planks and 2 wood |
| Storage rack | 32 / 48 / 64 | Town level 3, 5 planks and 2 ore |

Each slot holds up to 20 units of one material, including arrows, or one piece of stored equipment. Preserve item identity, modifiers, locks and wear. A full stack can leave a remainder in the pack. A worker carries any outstanding delivery to another available building or waits until space opens. Only credit a completed haul once. Keep displaced stock and overflow rewards safe and automatically store them when space becomes available. Residents and a player at home can eat food that is waiting for space, and rescuers can carry it, so losing the storehouse does not starve the town. Ordinary raid losses still apply independently.

Show a circular gold progress ring around the settlement icon only inside a settlement or its interiors. Resolve the town from the zone owner, including when visiting another town. Show its level number and reveal the settlement name on hover or focus. Start a fresh baseline after travel between settlements or loading a save. Celebrate an observed local level gain with the current settlement picture, new level, applicable unlock, maple burst, meter glow and bell fanfare. Discard queued town reveals after leaving. See [town HUD journey](town-level-preview.mjs).

Use [completed structures](settlement.ts) to choose the same settlement picture in the HUD, Town panel, level celebration and mapped towns. A clearing becomes a shelter with one tent, a camp with two or more, and a hamlet with one cottage. A village needs two cottages and a workshop. A town requires its hall, a cottage and either another cottage or a workshop. Re-evaluate even if XP has not changed. See [settlement comparisons](settlement-preview.mjs).

Town XP is independent of personal XP, job skills and influence. Each level costs 100 times the square of the current level. Town levels 4 and 6 unlock the second and third storehouse tiers. No main quest requires a town level. Repeatable XP is uncapped. Award it on completion, never for assignment, moving furniture or transferring items.

| Completed work | Town XP |
| --- | ---: |
| Wild food or fiber, wood, stone | 1 / 3 / 5 |
| Farm by tier, Pip by tier | 6 / 12 / 24 and 12 / 24 / 48 |
| Planks, tanning, trade, fletching | 8 / 12 / 12 / 18 |
| Basic kit, forge kit, defender kill | 20 / 70 / 60 |
| Recruit, new furniture, upgrade | 45 / 15 / 80 |
| Ordinary building, storehouse, forge | 25 / 100 / 150 |

Verify [physical storage](storage.test.ts), [town XP](town.test.ts), [tent and storehouse progression](tent-preview.mjs) and [desktop and phone transfers](storage-ui-preview.mjs).

### Calendar resources and trade

The [resource calendar](resource-calendar.ts) sets absolute deadlines for residents and players. No visit extends a timer. Keep saved deadlines intact, block early clicks, show growth stages on the painted ground without floating countdowns and release a mature node only after the covering building or plan has gone. See [resource, recovery and cargo tests](resource-calendar.test.ts), [growth preview](growth-preview.mjs) and [market preview](market-preview.mjs).

Count game days from harvest. Branches and grass need 2 days, mushrooms 3, herbs 4, pebbles 5, loose flint a random 180 to 360, reeds and ferns 7. Ordinary trees need 60 days, stone 90, Whisperwood trees and ironstone 120. Regional flax, vines and wool take 7 days, moonlilies 10, sap and bark 14, glowcaps 3, heartwood 60, iron and bog iron 90, ancient wood 120, silver 150 and moonstone 180. Tool quality adds one unit per five levels plus one for reinforcement, capped at three extra. Apply the regional bonuses only to final yields. At home, once per day, recovery can top up only missing starter supplies with no accessible matching hand patch, up to one wood, two stone and one fiber. Allow two fibers when there is no prepared plant cord.

### Foraging and weaving

Foragers first look for safe herbs or mushrooms. When none are available they walk to separate clear areas within the safe radius and search for 120 work ticks. Check for renewed patches every second. Abort a threatened search without producing food. Hand searches yield one meal and searches with a working basket yield two. Real herbs yield three or four, mushrooms six or seven. Keep depletion timers intact and count only actual deliveries. Finish the introductory delivery even at dusk. Preserve the ongoing search and cargo when saving.

Place outdoor plans using the painted silhouettes at their finished size and orientation, with two world units of clearance. Check unfinished plans too. The preview and server share the same rules. Reserve the east approach and check resources at ground level. When an upgrade would crowd its neighbors, keep the existing exterior size and apply the upgrade benefits. Regenerate outlines with `node --import tsx scripts/build-footprints.mjs` after changing exterior art. See [placement tests](placement.test.ts) and the [browser preview](placement-preview.mjs).

After welcoming Fern, unlock an outdoor weaving station costing 4 wood and 2 fiber. A missing basket is optional equipment, shown by a clickable painted basket and warning in Activities and Equipment. Open the recipe directly. After assigning Fern, guide gathering and building in parallel with her first trip. Reeds grow by the river and ferns by the forest. Harvest one per patch by hand. Leave cut stems, then show shoots and growing foliage until the patch matures. Show remaining time on approach or hover. Reeds and ferns take seven game days, even in occupied areas. All clients use the same deadline. The Maplewilds offer seven more patches of each plant. When home patches run short, guide the player east for supplies. See [growth tests](growth.test.ts) and [Maplewilds routes](weaving-nodes.test.ts). Keep spawn locations outside the construction zone and append new nodes to preserve established indices.

At the station, spend 3 reeds and 2 ferns on completion of four seconds of active work. Use the hand-weaving animation, rustle, progress icon and completion chime. Each unissued basket holds one pack or container slot. Collect the finished basket from the weaving station. Transfer it to Fern in her Inventory nearby. A forager who can use the basket equips it automatically, consuming the selected stack once and locking a single 100-use basket in the tool slot. Other items stay in the resident’s personal slots. Unlock subsequent basket orders and gifts to other foragers after this lesson or a prior expedition. Honor previously earned baskets. See [simulation](weaving.test.ts), [gathering](weaving-preview.mjs) and [resident controls](basket-ui-preview.mjs).

### Handcart and wheel making

After the storehouse, an optional side quest opens alongside the main story. Build the wagon workshop for 8 wood, 4 stone and 4 planks. Make two wheels at the workshop, each taking four seconds, 2 wood and 1 plank. Collect each finished wheel into a separate pack slot. Assemble the handcart in six seconds with those carried wheels, 4 wood, 2 planks and 1 leather. Pause interrupted work and spend materials at completion. Collect the finished handcart into the pack and hitch it at the workshop to deploy it. Honor wheels already made in older saves. Award each milestone once.

See [cart simulation](cart.test.ts), [cart journey](cart-preview.mjs) and [Maplewilds visual checks](trails-preview.mjs). The player pulls one handcart. Walk at 65% speed empty or 50% loaded and spend hunger at twice the idle rate empty or 2.2 times when loaded. Use physical paths between zones. Unhitch to fight, roll, jump or enter a building. A parked cart stays in place with its load. Death parks the cart at the fall location. Mark it for recovery. Save the cart, cargo and workshop progress.

A handcart can carry up to 100 units of mixed staple goods, transferred up to 20 at a time near the cart or while hitched. A purchase may go directly to a nearby cart. Check its capacity and the player’s funds before spending. Reject simultaneous bulk cargo and a chest, including on imported checkpoints. Load a nearby open chest without emptying it. Remove that chest from the wilderness and close all open views in one action. No pack pickup or breaking a chest. Place the full chest on clear ground nearby in the player's own town. It becomes physical town storage with the original contents, including special items. Loading, parking and placing never refresh treasure.

Future work only. Reinforced axles improve durability, improved wheels reduce the speed penalty and larger beds add cargo capacity. Companions and trained pets may eventually help pull, once their own systems exist. The first cart has no wear or upgrade requirement.

### Food and hunger

Use the [simulation clock](clock.ts) for all calendar deadlines. Dawn at 06:00 begins a new day. Night starts at 22:00. Each year has four seven-day seasons, starting in spring. Preserve elapsed ticks when opening an older world. Never catch up from wall time. Pause an empty room.

Recover at home by taking a two-hour nap once per day or sleeping until dawn at night. Require unanimous online votes. Simulate each tick, interrupt for threats and allow early waking. An idle day and night cost 52 rest. Work and movement slow below 50, damage drops below 30 and exhaustion starts below 15. Keep player control at zero. See [sleep and migration tests](clock.test.ts).

Show resident activities as painted icons. Keep name and activity accessible on focus, hover and inspection. Group sleepers at their dwelling outdoors. Inside, show each resting resident on their assigned bedding, reserving the player’s place. Use the same indoor position for nearby transfers. See the [bedside check](resting-preview.mjs). Show light coverage when planning lamps. Exclude lit spots from night spawns, retain existing enemies and keep town encounters smaller than wild hunts. Protect the first night at home. See [night](night.test.ts), [lighting](lighting.test.ts) and [browser journey](time-preview.mjs).

Each 30-minute day has 36,000 ticks. Each character has a hunger meter and an independent partial tick counter. Lose one point every 24 idle seconds. [Activity rates](activity.ts) apply only the strongest concurrent effort. Reduce extra costs by 2.5% per Fitness rank up to 25%. The calendar reports current hunger and rest multipliers. Check every clock phase image and fall back to a vector moon or sun when loading fails. At 25 or below, immediately eat one food when available and return to 100. At home residents eat from town storage. Travelling companions use their own food first, then a nearby leader’s pack. The player draws from storage first at home and can use their pack anywhere. Eating to heal remains a separate four-food action that also restores hunger. Pause hunger while disconnected.

| Hunger | Pace | Additional consequences |
| --- | --- | --- |
| 26–100 | 100% | Normal |
| 11–25 | 85% | Look for a meal |
| 1–10 | 70% | Severe shortage |
| 0 | 50% | Lose 1 HP every five seconds, never below 1 HP from hunger |

Use the same [condition multipliers](clock.ts) for players and residents. At 35 HP or lower reduce work and damage by 10%, rising to 20% at 15 HP or lower. Injury leaves escape speed unchanged. Multiply injury, hunger and fatigue once each. Show a temporary cue inside the profile when an effect starts or changes severity. Open any meter or the clock for current effects and their combined rates. Show residents’ effects in their individual sheets. Below 30 rest, residents take a break until 55 when safe. Finish a deliverable load first. Guards wake for threats and alarms. See [condition checks](conditions.test.ts) and [phone and desktop journey](conditions-preview.mjs).

Wilderness patrols are anchored at dens or night spawn locations. Unoccupied mobile dens patrol a short route by day and a wider one after dark. Rooted enemies stay planted and guardians stay close to their treasure. Ordinary wilderness detection increases to 2.25× after dark and 2.6× in deep night. Nighttime pursuit gains 25% speed, a short alert and a longer leash. Keep telegraphed attacks, town safety and dawn despawning intact.

Pace affects walking, work, gathering and combat. Hunger alone cannot cause permanent death or departure. Continue the daily shelter and safety check. An unmet need adds 20 stress, a healthy day removes 40. At 40, 60 and 80 stress reduce productivity to 90%, 75% and 60%. At 100 the resident leaves, returning equipment and cargo. If the last general worker leaves, Fern can return after 15 seconds.

Foragers search within 500 units of town center and avoid threats within 135 units along their approach. Town herbs and mushrooms regrow while occupied. A forager can gather eight meals per day, ten with a basket. Count food at harvest and preserve the count through reassignment and reloading. Leave a patch intact when it would exceed the remaining allowance and search clear ground instead. A basket adds 25% work rate and one extra food per patch. A planned field has one worker place per four cells, rounded up. An assigned Pip can work alongside them. Work is seasonal, with a separate reserved cell per worker. Check the actual tiles for work and yield. Use ten rolling three-minute bins for food production. Include harvested food and meals produced at home. Ignore transfers, gifts and rewards as income. Estimate daily meal demand from each resident’s recent exertion and the player’s when home. Show other spending from storage separately. Estimate days to empty as stored food divided by the daily shortfall. Show Sustainable when production meets demand. Keep the configurable reserve of 0–10 days (default 2).

### Raid readiness

Protect a town without housing and a working wall or tower until its first attack begins. A canceled warning does not count. After a raid begins, breaking the wall no longer suspends raids. Wait for a remaining or rebuilt structure to attack. Rival AI towns can attack during the last eight hours before the next monster check. Each nine points of stored wealth adds one attacker, up to one per wave. Raiders prefer stocked buildings after breaching the wall and engaging defenders. See [food and danger checks](food-danger.test.ts).

From the fifth raid, some attackers have a [role](raider-roles.ts). Roles replace ordinary attackers and never enlarge a wave. Monster raids keep an ordinary first wave. The same rules apply to the player and to rivals.

| Role | What it does | Answer |
|---|---|---|
| Shield bearer | Has 60% more health. Cuts tower damage to a quarter for itself and raiders within 130 units. | Fight it hand to hand. |
| Raider archer | Shoots guards and leaders within 270 units, over a standing wall. Shots at a player land where they stood. | Step aside or block, then close in or shoot back. |
| Pillager | Comes through the north woods, out of reach of towers at the gate. Spoils one crop, or takes half of the largest stack in the nearest stocked building, up to 10. Then leaves the same way. | Catch it. Stolen goods return to storage. |

The warning and the Defense panel list the roles to expect. Bigger raids alone did not trouble a maintained town, because towers stopped attackers before they reached anyone. See [role checks](raider-roles.test.ts).

### Night watch and settlement damage

[Risk](night-risk.ts) is measured at dusk. Add three per settled resident, two per productive site, two per town level above one and one per five player levels capped at five. Use the same counts for the forecast and the simulation. Add the integer part of 4 × log₂(1 + shelved material units / 64). Exclude packs, overflow, decorations and the storage buildings themselves, homes, paths, walls, towers and unfinished work. Night one is safe and night two allows a single 16 HP visitor. At 0%, 25%, 50%, 75% and 100% coverage, apply 100%, 70%, 40%, 20% and 5% pressure. At full coverage roll once at dusk and admit visitors only from dark edges. Keep formal raids independent.

King’s Crossing has five daytime attackers on the eastern side of the trade route. Clear them once. Wilderness visitors target activity near travelers, staffed sites and provisions. Guards defend nearby merchants regardless of settlement. A thief carries one actual listing until killed or escaped. Only opted-in or already engaged stalls remain vulnerable when the owner disconnects. Regional fixtures consume carried supplies and light their own area for everyone. See [regional defense](regional-defense.test.ts) and [lighting walkthrough](regional-lighting-preview.mjs).

| Score | Threat | Ordinary cap | Deep cap | HP range |
| --- | --- | --- | --- | --- |
| 0–9 | Quiet | 1 | 1 | 16–24 |
| 10–24 | Low | 1 | 2 | 24–32 |
| 25–44 | Moderate | 2 | 3 | 30–42 |
| 45–69 | Dangerous | 3 | 4 | 38–52 |
| 70–99 | Severe | 4 | 6 | 48–65 |
| 100+ | Extreme | 5 | 8 | 60–80 |

Active sentries intercept even with bare hands. Prefer usable weapons, then backups, then fight at 20% damage with short reach. Respect gear locks, auto-issue and wear. Militia can respond without losing their ordinary jobs. Visitors pursue exposed residents including sleepers after a player falls. Ignore travelers in other areas, wounded residents and offline towns. After a member falls at home, idle residents without cargo fend off night visitors already in striking distance. They do not patrol or give chase. Hold automatic rescues near danger to the casualty or the rescuer. A rescuer with an enemy close by defends or shelters first, then carries on. Someone standing or lying against a building can always be reached from the clear ground beside it. One carried food gives a fallen member 50 HP and three seconds of protection.

When active defenders, civilians and exposed players are gone, attack reachable structures every eight seconds for five damage. Keep night damage separate from organized raid casualties and loot penalties. Preserve rubble on its footprint through saves, with protected equipment, output, furnishings and workshop XP. Rebuild for half the base wood and stone rounded up plus one wood per additional tier, or confirm clearing for a fraction of the original materials. Repair with a hammer and one wood per ten HP rounded up, up to forty HP. Workers use stored materials under Repair or idle Build. After an incident show the report at dawn, retain it in Defense, and count each affected person and structure once.

A town prepared for a week alone has three armed militia with Rescue first and spare spears, an outer wall, tended lights, a farmer and stored wood. It should withstand at least three raids in seven days, feed everyone and retain its buildings and residents. The same town without these preparations can still fall. See [seven days alone](town-survival.test.ts).

See [watch combat](night-defense.test.ts), [forecast](night-risk.test.ts), [rebuilding](night-damage.test.ts), [reports](night-report.test.ts) and [browser checks](night-watch-preview.mjs).

### Armory and military supply

Auto issue draws unlocked equipment from physical stock. Prioritize guards and archers, then militia. Issue primary weapons before backup spears. Check item and skill requirements, preserve rolls and wear, and replace worn-out gear when compatible stock exists. Newly stored gear is immediately eligible. Respect explicit town stock locks and preserve existing protected stock. Manual issue pins that slot. Return, unlock, repair and reclaim through Town. Keep military equipment and player equipment in exactly one location, including during save restoration, casualties and job changes.

Armory orders consume materials from storage on entry to a serial queue of up to 20 orders. Cancelling refunds the order. The required workplace must exist for the order to advance. Repair worn town-made kit with 1 wood and 1 fiber.

| Order | Workplace | Cost | Seconds | Effect |
| --- | --- | --- | ---: | --- |
| Wooden spear | Town | Pointed shaft, plant cord | 4 | 6 damage, 105 reach |
| Stone spear | Player inventory | Store a hunting spear | — | 9 damage, 115 reach |
| Iron spear | Forge | Pointed shaft, iron point, binding | 8 | 14 damage, 125 reach |
| Bow | Workbench | Stave, bowstring, leather | 6 | 8 damage, 290 range |
| Reinforced bow | Forge | Stave, bowstring, leather, bow plate | 10 | 13 damage, 340 range |
| Basket | Weaving station | 3 reeds, 2 ferns | 4 | +1 food per trip, 25% faster work |
| Hoe | Workbench | 2 wood, 1 flint flake, 1 plant cord | 5 | Farming |
| Sickle | Workbench | 1 wood, 1 flint flake, 1 plant cord | 5 | Farming and cutting fiber |
| Fletcher’s knife | Workbench | 1 wood, 1 flint flake, 1 plant cord | 4 | +30% fletching speed |

A fletcher needs a workbench. Each ten-second base cycle consumes the same three stored arrow bundles, fiber and pine resin at completion for 10 arrows. Stop at or above the target (default 100, adjustable from 0 to 2,000 by tens). Always recheck stock before paying for a batch. Archers refill personal 30-arrow quivers between raids and expend one arrow per shot including misses. An empty quiver or broken bow means switching to an issued backup spear or fighting unarmed.

During peacetime, armed spearmen and archers within 320 units of both the player and a hostile target in their home zone assist the player. Require a real engagement. Ignore neutral animals, preserve personal drops, apply normal attack range, skill, ammunition and weapon wear, and resume patrol when safe. Raid warnings and raids take precedence. A zone with a bed and a resident who has arrived suppresses wild animal respawns. Existing animals and livestock remain. Resume normal respawns upon abandonment and preserve boar wounds when disengaging. See [settlement watch checks](settlement-watch.test.ts).

Spearmen and archers train on patrol and rally north, east or south on warning. They respond to raids immediately without productive duties. Melee defenders intercept enemies and archers try to keep their distance. Each combat skill level above one adds one damage. Archery accuracy ranges from 82% to 98%. Equipped militia keep working behind an intact wall and deploy on a breach. Other civilians shelter. At zero HP, wait for rescue before returning to duty. An overrun can leave a defender fallen. Keep the member, their equipment and ammunition, and retain the existing town storage losses.

## Art direction

Inspect [original sprites](art-source/style-reference.png), [equipment](art-source/equipment-reference.png) and the closest original in `public/art` first. Reuse a match. New objects, including prototypes, use transparent painted bitmaps with fine warm contours, textured shading, upper-left light, the same elevated view and readable silhouettes. Avoid flat geometric substitutes. Interface glyphs, meters, lighting, shadows and particles may be procedural.

Use consistent artwork across equipment, sprites, drops, prices and markers. Distinguish standing plants from harvested materials. Keep moving shadows separate. Preserve grip points, foot anchors, mirrored hit masks and facing.

## Settings and solo pause

Settings → Sound & display and the Mechanics Atlas share a browser-local appearance preference on the same origin. Automatic uses the device clock. Light starts at 07:00 and Candlelight dark mode starts at 19:00 by default. Both times are editable and may wrap past midnight. Light, Dark and System override the schedule. Keep world lighting and simulation time independent. The downloaded Atlas embeds the same controller for offline use. Theme changes respect reduced motion. Use semantic properties in [candle-theme.css](candle-theme.css) for new surfaces and preserve sprite colors. Check [schedule boundaries](theme-init.test.ts) and [browser coverage](theme-preview.mjs).

Pause the solo clock in Settings and its child panels, including F8 worlds. Preserve the previous playtest speed and pause state. Escape opens Settings in rooms while the shared simulation continues. Return to Settings when backing out of a child. Resume on deliberate close or Resume, and stay paused if Save and resume cannot write the campaign. Keep Escape contextual. Escape cancels a held action, placement or the topmost panel first. Hiding the tab pauses a solo campaign without replacing the current panel. Require an explicit resume after returning, with no elapsed-time catch-up. Direct gameplay menus continue advancing the clock. Keep network and playtest clocks independent. Device-local sound levels and zoom do not enter world saves.

See [pause rules](solo-pause.test.ts) and [desktop and phone walkthrough](settings-preview.mjs).

## Input and visual conventions

The wheel over the world changes camera zoom. Settings → Sound & display has zoom and reset controls. Keep browser zoom shortcuts and scrolling inside panels independent. Combine level and percentage, an icon-only character switch, health, hunger, rest and a graphical day dial on the character card. Hover or focus a meter for its name and value. Follow the sun and moon from rising to setting. Open the calendar for precise time. Drag the quest journal and recruitment cards independently by their headings. Shift + Home on a heading restores its default position.

Show the active equipment on the weapon shortcut and both weapons in Auto when available. Keep action names accessible and bindings inset. Anchor world markers to the same fractional camera as their sprites. Check the [field controls](field-controls-preview.mjs) on desktop and touch.

Use the action list and defaults in [control-map.ts](control-map.ts). Device preferences live outside the campaign in `maple.controls.1` and `maple.touch.1`. Gameplay keys, auxiliary mouse buttons and standard gamepad buttons resolve to actions. Keep text editing and accessible menu activation available. Preserve the default pointing gestures, held work, simultaneous joystick movement and touch actions, and release on focus loss. Verify [binding changes](controls-management-preview.mjs) and [keyboard and touch](woodland-preview.mjs) in isolated profiles.

Controller focus follows the nearest eligible rendered interaction. Use the painted position for a sign and keep its actual travel destination. X and A act on the highlighted target. Bumpers cycle unique interaction and combat targets clockwise and counterclockwise. Show a thin outline on the selected sprite, with a small marker for targets without sprites. Keep target text available to screen readers. In controller mode prioritize usable menu actions, omit redundant close controls and use B to return one layer. In controller mode hide the cursor until real mouse movement, then reveal it for two seconds after the last movement. A mouse click or keyboard input returns to desktop controls. See [controller menus](controller-menu-preview.mjs). The right stick changes selection, and LT locks a combat target. Allow 64 units of movement after aiming. A used object stays preferred through panel visits and movement up to 220 units. Keep weapon range, depletion and zone changes authoritative. Respect ammunition, equipped reach, neutral wildlife and enemy identity. The pad weapon chord can return to Auto. Keep dedicated path and field controls. Check [target selection](pad-target.test.ts) and [the controller journey](controller-target-preview.mjs).

Share the walnut, parchment, warm brass and pine-green materials from [woodland.css](woodland.css) across menus. Use painted navigation icons and legible action hints. Preserve disabled, warning, rarity and quest states. Match wildlife stride to movement, use the painted wing and bounding poses and joint motion in [creature-motion.ts](creature-motion.ts), and preserve the base pose for reduced motion.

## Harvest feedback

Use the actual swing duration for the player’s eight poses. On pose four, play the existing impact sound, burst and recoil together. Keep the intact resource through the windup of the last strike, then tip trees away from the player, scatter stone and ore, and lift picked plants. Respect reduced motion and simulation pauses. Feedback is transient and never delays simulation rewards or wear.

## Verification

Run commands from the repository root with Node 24, ImageMagick 7 and Playwright Chromium. Set `CHROME` for a custom browser.

- `npm run check` runs TypeScript, the asset inventory, negative controls and simulation tests. The normal test and production build also reject unreviewed files.
- `npm run verify` adds a temporary sprite rebuild, an isolated production build, browser assertions and review images. It leaves the live server and real saves alone. Run the feature-specific browser checks above against the running game with `PORT=5174 node --import tsx <file>.mjs`.
- For art changes follow the [sheet workflow](art-source/README.md). Inspect `.art-review/{compare,slots,facing,clearing,craft,plans,work,garrison}.png` and the affected action in motion. Check style, small-size readability, silhouettes and alignment in both directions. Passing hashes and texture checks alone cannot establish artistic fit.

For art-only changes preserve rules, balance and save formats. For intentional design changes update the spec and an independent regression case together.

### Exploration HUD and movement

Show animal health only during the same eight-second combat window used by monsters. Keep flight free of alert icons and hide routine resident and visitor labels until interaction. Retain urgent aid and equipment warnings. The traveling merchant stands beside the cart and shares its trade interaction. Use the Character button in the footer, put desktop secondary actions beside Settings and keep touch actions in reach. Anchor short notices at the left. Zoom out to 50% where the terrain covers the viewport, clamping both axes after any camera adjustment.

Measure the distance each creature moves on the rendered terrain between frames, including interpolation. Keep planted feet at ground level and overlap the near and far leg layers of horses and pack mules. Check the [browser journey](field-hud-preview.mjs) on wide and narrow screens.

## People, news and settlement diplomacy

Use Diplomacy → Relationships to choose a person or open their profile from Town, an invitation or the traveling merchant. The current leader’s journal and promises follow that person across a switch. Show descriptions first and exact values on request. Ordinary conversation is safe. In solo worlds only, hostile actions require a separate confirmation. A fallen civilian can be revived for one carried meal. Permanent death requires a second deliberate choice, and an intervening guard can prevent it. Founders retain emergency recovery. Essential vacancies receive a new person without inheriting the deceased person’s relationships.

[Identities](social-identity.ts) are local to the world. Use the stable town and individual ID, never an array index, display name or current job. The traveler is shared. Each town has its own recruitment contacts and gate visitors. Keep the same identity from first meeting through recruitment and specialist work. An inactive person can have a distinct location and inventory.

[Social events](social.ts) record one actor, one affected person, location and time. The two parties remember direct experience. A witness must be standing nearby in the same room. Personal affinity, trust, respect and fear are directional, with a seeded starting opinion and personality. Record only changed pairs. Repeated minor favors give diminishing returns. Fear fades over days, and restitution can help rebuild trust. Sharing food with a hungry person counts as help. Companions may refuse a leader they distrust or fear. Food requests draw on actual personal supplies. A promise follows its maker for one day even if the player switches. Private obligations pause with an offline town.

At 400-tick intervals a rotating set of speakers considers nearby people in spatial buckets. An account carries its original witness, so circular retellings do not count as corroboration. Trust affects credibility. A second independent account upgrades an existing memory. Keep up to 32 recent memories per person and 512 incidents per world, prioritizing major events. The room sends the current character’s journal, commitments and relevant opinions. Never send another character’s complete history.

[Settlement decisions](diplomacy.ts) keep existing friendship and truce rules. Track political trust, threat, reliance and grievances in each direction. Personal wrongdoing can lead to a complaint when the affected town’s founder has credible evidence. Acknowledgment and compensation are settlement choices. A private attack alone never orders a raid. Timber agreements exchange 11 wood for 10 gold, mutual defense provides arrows when available, joint works permit help on construction, and guest access covers field camps and workshops. Town supplies stay private. Merchant adjustments depend on the individual customer and the seller’s knowledge.

Use [social tests](social.test.ts), [civilian tests](civilian.test.ts), [diplomacy tests](diplomacy.test.ts), the [social browser journey](social-preview.mjs) and [agreement browser journey](accord-preview.mjs). The [Atlas social study](atlas-tools/social-study.ts) isolates social time for a month with fixed encounter positions. It measures information flow and directed relations separately from full survival simulations.

## Rival settlements

[Rival leaders](rivals.ts) plan on staggered two-second intervals. Willowmere aims for 30 wood and 14 stone, Briar Glen for 24 wood and 18 stone. Both plan four fiber and at least two days of meals, with a 12-meal minimum. Unpaid stage costs raise demand. Work stops at the target, subject to a final bundle and in-flight deliveries. Leaders prefer home, then Maplewilds, then Whisperwood. They walk to Moonstone Ridge for stone only. Pebbles and branches count toward stone and wood. Keep 60% of each shared node type standing, rounded up. Keep a quarter at home, rounded down. Check availability again at the swing to arbitrate simultaneous harvesting. These floors restrict automated collection only.

[Rival towns](rival-town.ts) grow and defend themselves with the player’s commands, prices and materials. Recruit for 15 gold and ten meals once there is a free bed and a stocked larder. Aim for five residents plus one per raid survived, up to eleven. Allow building and wall tier two after three raids and tier three after six. Assign foragers for the population, then a gatherer per shortage, then guards. Everyone at home joins the militia. A first armed patrol teaches the bench patterns. Then the leader builds a Trestle Bench, shapes shafts, twists cord and orders wooden spears for the whole watch. Repair a spear at 12 durability or less. Mend the wall after 40 damage, then repair damaged buildings and rebuild rubble. Hold two stone back from building sites for tool repairs. Buy missing food, wood or stone inside the town’s own market with earned gold while Saffron is working there. The leader fights intruders in town and shelters at 45 HP. In daylight between raids they fetch a merchant who fell on the road. A cottage destroyed in a raid leaves no rubble and its replacement needs a leather bed, so a rival can still decline.

Walk through the same exits as players. Rivals have individual hunger, fatigue, bedtime, repairs and risk of death. Their sleep never advances human time. A legacy leader receives its basic physical tools once. Preserve already worn tools, construction deliveries, depleted nodes and existing political agreements. Existing hostility gates and cooldowns continue to apply. [Regression tests](rivals.test.ts) exercise the planner and the [browser check](rivals-preview.mjs) exercises World map and Diplomacy. Multiplayer exposes the public decision without exposing the supply ledger.

## Local diagnostics

The [equipment report](equipment-report.ts) uses the same active character as the wardrobe. A local solo campaign with diagnostics enabled reports its restored outfit immediately on load. While visible it checks for changes every two seconds and refreshes unchanged gear every 30 seconds. Include manual F8 playtests and label the source as playtest or campaign. Skip browser automation and shared rooms. Settings → Device → Pause diagnostics stops new reports. Equipped items, issued kit, uniform pieces, appearance and condition stay in the existing rotating local logs. Exclude bags, save contents, checkpoint names, credentials and other members.

The [stdio MCP server](equipment-mcp.mjs) exposes `get_equipment`, `get_game_state` and `get_rival_history`. Run `npm run --silent equipment` in the game checkout to query it directly. The [reader](equipment-reader.ts) returns the most recent complete observation and marks it stale after 45 seconds. The [round-trip tests](equipment-report.test.ts) cover switched characters, privacy and incomplete reports. Run `PORT=5174 node --import tsx equipment-report-preview.mjs` against the built game to check delivery and the diagnostics switch.

The [game report](rival-report.ts) samples a visible, customized local solo or F8 session at startup, on visibility return and every ten seconds when diagnostics are enabled. Run `npm run --silent game:state` or `npm run --silent game:history`. The [reader](game-reader.ts) returns the newest complete report or up to twelve samples from that session in chronological order. Include the tick, clock, movement, vitals, tool wear, recent events, current shortages and shared forest count. The event windows overlap. No raw saves, typed input, checkpoint names or multiplayer sessions are included. Reports older than 45 seconds are stale.

## Meals and food stocks

Open the calendar from a vital meter to see the pantry. Pack and home batches annotate the existing material totals. Old food is travel rations. Picking mushrooms and herbs, harvesting grain, roasting meat and using the hearth supply specific dishes. Honey uses field stock. Raw meat uses the existing carcass material. A meal pays once and sets fullness and lasting power for that character. Healing still costs four food. Heavy work costs twice the old hunger rate without changing fatigue. See [pantry tests](pantry.test.ts).

### Keeping food
Meals lists the first expiry for each kind of food. Mushrooms, stew and raw meat last two days, herbs and roast three, flatbread four, grain five, dried and smoked portions seven, travel rations fourteen and honey twenty-eight. Use the oldest available meal first. Dry mushrooms, herbs or grain anywhere. Smoke a roast at a fueled campfire. Processing replaces one portion in place. A town cellar costs 10 wood and 15 stone and halves the rate of aging on the shelves. Taking food out preserves the time it has already spent there. Atlas tracks spoilage and preserved stock.

### Hungry residents on the road
A settled resident who runs out of hunger warns the town, then warns again after two hours. Three hours at zero starts a journey to a neighbor. Restock before departure, catch up with a meal to bring them back, or follow the signs and protect them against monsters. Their bed stays reserved until they arrive or die. On arrival they join the new workforce with their name, skills and social identity. Town equipment and supplies stay with the original town. Vacant specialist roles get new candidates. The founder and the currently led character are exempt.

### Training at mealtimes
Open Time and rest → Meals. The character you lead can eat an extra portion at full capacity for a Gluttony rank. Each rank adds 10 capacity up to 150. Movement is 20% slower above 100. Another rank requires both a day and dropping below 50. Automatic meals never train it.

Begin a fast to pause automatic meals. Six uninterrupted hours at 1–25 hunger award a Fasting rank. Each rank extends the time between hunger points by 5%, up to 25%. Existing hunger penalties apply. Eating, switching characters or reaching zero interrupts the fast. Another award requires both two days and eating above 75. Atlas tracks both ranks and qualifying minutes.

### A year in the valley
Spring, summer, autumn and winter last seven days each. The first dawn in a migrated world counts as Spring 1 without moving the simulation clock. Growth and all needs still run on the same ticks. In winter the fields rest, each picked wild food node yields a single portion, and foragers find one portion per day or two with a basket. Each home with beds burns one stored wood at dawn or when supplies arrive. Unheated households and travelers use 25% more food.

Time and rest shows the same winter estimate the rival planners use. Budget 1½ meals per person per day for the remaining winter, including the leader. This is a planning margin for effort and cold. The real hunger, healing, food aging and heating rules still determine consumption. The counter includes stored rations, smoked food and dried food. A portion can still expire before spring.

Rivals pay for cellars, dry one portion at a time, and maintain homes and defenses through the same actions available to players. Autumn and winter take priority over hiring. Downed residents need an in-range rescue with a carried meal in both player and rival towns. The Atlas checks whether each rival still has more than half its winter starting population on their feet at the next spring dawn.

Time and rest reports the season, current heating and wood requirements. Atlas → Simulations → Playtest timeline → First winter compares two defended town presets starting at the first winter dawn. Each has a cellar and 75 stored wood after setup. Start with 65 or 31 dried portions. Repair broken spears at spring dawn with five carried fiber and stored wood. The comparison covers the full winter and the first spring day, including the fourth raid. The smaller reserve must run short and recover without losing people or buildings.


### Fields and fences
In Build → Fields, drag out a rectangle or select a single cell on the 32 × 24 grid. Make a hand hoe in Supplies after building a Trestle Bench. It costs two wood, two flakes and one plant cord. Plan + work queues a walk to each selected tile. Clear debris, till, sow, weed and harvest as work comes due. Confirm four planted tiles to establish a farm, then meet Pip at King’s Crossing. Confirm a planting plan for Pip and assign the specialist in Town. A farm shed adds capacity for 24 more seeds per crop per level. A furnished legacy farm receives outdoor rows and a shared hoe on migration. Its indoor decorations no longer yield free food or timber.

Barley and peas feed the town. Flax yields fiber. Each crop spends a seed and returns one on successful harvest if storage allows. A lost crop loses its seed. Repeating a crop depletes soil faster. Rotate, allow managed fallow time, or apply compost once between harvests. Spoilage contributes one compost per two portions. Mix another with two fiber. Heatmap colors represent fertility below 40, 40–69 or at least 70. Winter pauses fields and leaves debris where unharvested crops stood.

The Farm priority yields to the next eligible task when no fieldwork is due. Pip has a separate fallback in Town. Fence lines connect on cell edges. Gates open for workers and close behind them. Animals seek exposed crops and raiders can breach panels, steal produce or trample plants. Damage leaves recoverable soil. Use the Atlas field comparisons and Playtest timeline → Fields to check the costs and outcomes. Keep the manual, automated and restored-world behavior covered by fields.test.ts, fences.test.ts and fields-preview.mjs.

The five additional source records (field-rotation, field-peas, field-compost, field-flax and field-fences) are in Tangent and pinned in the lock, awaiting the operator's review there. They are proposed evidence records, not operator approvals. Timing, exact costs, the numerical fertility model, gate behavior and raid outcomes are game rules.

### Launch and offline access

The first playable world accepts input before full artwork arrives. Initial previews use the original camera coordinates and texture dimensions. Travel and indoor entry keep working during the download. The first interactive scene starts installation checks. A release is eligible for use offline only after verification. Updates wait for existing tabs to close. Network requests for rooms, private Atlas routes and diagnostics must never enter the release cache. Keep active, automatic, named and solo saves outside the updater.

Run these checks after a production build with ImageMagick 7. Use disposable browser profiles. The timing check compares the first working HUD at 10 and 2 Mbps with 100 ms latency, then tests offline input. Pass BASELINE=1 and DIST pointing to a saved older build to measure the same HUD without launch markers.

```sh
node --import tsx launch-preview.mjs
node --import tsx scene-art-preview.mjs
node --import tsx avatar-loading-preview.mjs
node --import tsx offline-preview.mjs
```


### Tactical play and workshop modules

The [tactical design](docs/tactical-play-proposal.md) separates stamina from daily rest. Commands pay on the simulation clock. Keep cooldowns on the actor across weapon changes. A counter consumes a fresh press against the attacker that opened the window. A held button alone cannot authorize a material handoff or counter. A combat target can stay selected beyond reach without taking movement control. Releasing a held mining action stops repeats. Centering the stick after approach must preserve them.

The first building module is a tanning crossbar. The pack holds a real crafted item until it is fitted to one rack. Give each rail its own input, timer and output. Prevent dismantling a loaded rack and return half the components on removal. Show the crossbar in the scene.

### Installed play and station shortcuts

The installed app requests fullscreen at launch. Older standalone shortcuts can enter fullscreen on the first gesture unless the player opted out. Keep the manifest identity, origin and saves stable. The online Atlas loads its index first and fetches pictures and studies as needed. Its public offline export remains self-contained.

At a station, Y on a controller, N on a keyboard or the header button performs one displayed action. Collect finished output before loading a compatible item. A focused compatible input takes precedence over the first match. Keep manual recipes, upgrades, dismantling and hold actions explicit. A blocked shortcut shows the reason and highlights the relevant control.

Settings opens on Game. Multiplayer has a dedicated entry outside Customize. Sound & display and Device keep their controls mounted when changing sections. LB and RB switch sections. Keep the selected section through rerenders. The Controller tab shows common actions first and exposes all bindings through its category picker. Keyboard and Touch use separate layouts with pointer dragging or select-then-place. Preserve the old shared layout on migration. Atlas is the gameplay reference.
