# Amberstory

Build a riverside settlement from the first flint flake to a working bronze industry. Recruit residents, equip a night watch and explore six connected regions in an isometric browser RPG. Play solo or host a separate invite-only world.

[Download the offline Mechanics Atlas](https://github.com/ZacxDev/Amberstory/releases/latest/download/Amberstory-Atlas.html) or open **Settings → Atlas** while the game runs · [Launch snapshot](atlas-history/launch.json) · [How the atlas works](atlas-tools/README.md)

[![Amberstory Mechanics Atlas showing how crafting connects to other game systems](docs/mechanics-map.png)](https://github.com/ZacxDev/Amberstory/releases/latest/download/Amberstory-Atlas.html)

## Character control and rescue

Select your portrait, press **U** or click the left gamepad stick to open **Switch character**. Choose **Take control** on a member of your settlement. Use **[** and **]** to cycle. These bindings can be changed in Controls.

You take over where the character is standing. They use their own inventory, equipment, skills and health. Town stock, building projects and quest history remain shared. Open the roster while controlling a resident to set separate town and field priorities for the founder. Use **← Founder** to return when the founder is able. An unassigned founder away from home walks back when outdoors and waits when indoors.

When your character falls, control passes to the nearest able member in that area. If necessary it passes to a member in another region. The fallen character loses half their carried gold and ordinary ore and 35% of other carried materials, rounded up. Equipment stays with them. Bring **one food** and use **Rescue** nearby. Recovery restores 50 HP and gives three seconds of protection. You keep control of the rescuer.

A fall shows who fell, where they are, what was lost and who you now control. Only automatic transfers grant the new leader three seconds of protection. **Track rescue** guides you across regions while preserving the existing quest. The map marks the casualty. Use **Approach** or **Revive** when you get there. After a rescue, choose **Return** or keep playing as the rescuer.

Practice [a nearby fall](http://127.0.0.1:5174/?playtest=fall-near), [a fall away from home](http://127.0.0.1:5174/?playtest=fall-away) or [emergency recovery](http://127.0.0.1:5174/?playtest=fall-all) under F8 → Stress tests.

After someone falls at home, idle residents without cargo can fight off night visitors at close range. They do not patrol or chase enemies.

Enable **Rescue first** on a background character to let them fetch food and reach a casualty along outdoor trails. They avoid casualties guarded by nearby enemies, and defend themselves or shelter before going on if an enemy comes close. To rescue someone indoors, enter the same room and help them directly. When everyone falls, including before the first recruit, choose **Emergency recovery at home**. The founder returns with 70 HP and six seconds of protection. There is no second charge. Other members still need rescue.

Multiplayer control is limited to your settlement. Run the updated server and client together for this feature.

## Solo diplomacy

Open **Diplomacy** to trade or exchange gifts with Willowmere and Briar Glen. Each town tracks friendship separately. Only hostile neighbors can initiate raids. Sending guards makes a neighbor hostile. Gifts or trade can restore peace.

### Rival decisions

Expand **Rival decisions** in **World map** or **Diplomacy**. Each town shows its current plan, destination and reason. Solo play also shows supplies held versus targets, projects, tool condition and recent events. A dotted line identifies a shortage. An unexplored region appears as Away.

Rivals provision their own households, repair their tools, walk to exits and sleep at home. They prefer local materials. They leave at least 60% of each shared resource type standing in the Maplewilds, Whisperwood and Moonstone Ridge. They recruit residents, arm guards with spears they make, mend walls and buildings and buy shortages with their market’s gold. Beating raids lets them grow. Already depleted land keeps its regrowth date. Starvation, lack of housing and unsafe towns can cost the neighbors residents. Hungry emigrants from AI towns seek another provisioned AI town or leave at Crossroads. They never join your town automatically.

Older solo campaigns gain Briar Glen on load. Hosting a copy reserves its seat for a friend and leaves the AI town and its relationships in the solo save.

## Run locally

Use Node.js 24 and npm. From the repository root run

```sh
npm ci
npm run build
PORT=5174 npm start
```

Open [Amberstory](http://127.0.0.1:5174/). A campaign belongs to its browser origin, including the port. Keep using the same origin to resume. For development use `PORT=5174 npm run dev` instead of the production server. Both servers use port 5173 when PORT is unset.

### Fast launch and offline play

Use ImageMagick 7 on the build machine for compact startup artwork. The production client opens with preview textures and loads the original paintings as you play.

On HTTPS or loopback, **Settings → Device → Offline play** shows the automatic download. Wait for “Solo and F8 ready offline” before disconnecting. Use Check now to request an update, or pause downloads on limited connections. After an update finishes, close all game tabs and reopen to switch versions. Browser storage can be evicted. Keep the same browser profile and origin, and avoid clearing site data. Saved games are separate from downloaded files.

The public Atlas is an optional download. Online rooms and private Atlas tools require a live server. For a workstation reached through SSH, see the [optional laptop mirror](scripts/laptop/README.md).

Read [the design contract](DESIGN.md) for gameplay rules and their regression tests. Run `npm run check` for type, asset and simulation checks. Full `npm run verify` also needs ImageMagick 7 and Playwright Chromium (`npx playwright install chromium`). The server stores multiplayer state locally in an ignored directory. Keep saves, local diagnostics and access codes private.

## Explore the mechanics

Run `npm run atlas` and open `atlas-output/index.html`. Choose System, Light or Dark in the header. Open [**Health** and **Experiment**](atlas-tools/VALIDATION.md) to check the fresh campaign, inspect pacing and try production changes offline. Compare [playstyles](atlas-tools/PLAYSTYLES.md) to see which choices change the route to bronze. Open **Insights** for playtest ideas grounded in the current snapshot. Select a system, search for a recipe or quest, compare progression and coverage, inspect difficulty curves and export SVGs. Try **Catalog → Bronze axe** to see the production chain from ore to finished gear.

[Atlas commands and snapshot history](atlas-tools/README.md) · [Evidence and measurement definitions](atlas-tools/GRAPH.md)

## License

Original code and documentation are [MIT licensed](LICENSE). The [project art](ART-LICENSE.md) is licensed separately under CC BY 4.0.

## Settings and solo pause

Open the gear or press **O** to pause your campaign. **Esc** opens Settings during play. It first cancels a plan or an active hold, or backs out of an open menu. Settings stays paused when you open Controls, the Quest Journal or another panel from it. Return to Settings and choose **Resume** or **Save and resume**. Closing Settings also resumes play.

Switching to another browser tab pauses your campaign until you return and choose **Resume**. Ordinary menus opened directly keep time moving. Multiplayer stays live. Solo playtests also pause in Settings and retain their previous pause and speed controls.

Use Settings → Multiplayer to host or join. Adjust music and effects in Settings → Sound & display. The speaker buttons mute each channel without losing its level. Scroll the wheel over the world to zoom. Settings → Sound & display also has zoom, reset and fullscreen controls. Sound and zoom preferences stay on this device.

## Playtest timeline

Open **Time and rest** to compare stored rations and preserved food against the winter target. Dry produce in the pantry and build a cellar to slow spoilage. Keep wood for heating and a carried meal for rescuing a fallen resident.

Open **Settings → Rival settlements** to play back a timber shortage or follow one year across four seven-day runs. Under **Supplies**, select item icons to show or hide individual materials. **Only** isolates one chart and **All** restores every item. Scroll through the supply, population, combat, work, gear and skill charts. Select a point on any graph to move the shared clock or press **End** to see final totals. Under **Movement & decisions**, select **Harvests** and press **Later** to jump to the next cut. Choose **My F8 playtest** on the same site and browser for recent observations from your current playtest. Earlier saves begin recording when you resume them. The offline Atlas file includes only the seeded runs.

Open **Settings → Simulations** or **Atlas → Balance → Simulations → Playtest timeline**. Switch between the automatic player, the prepared and unprepared towns, and **My F8 playtest**. Choose a metric and move the time slider to read all indicators at that moment. **Latest** follows the newest sample. **Save CSV** exports the displayed runs.

An active F8 playtest saves its timeline in this browser on the game’s origin. The chart refreshes in a second tab as the game saves. A new scenario or restored checkpoint starts a new timeline. The downloaded Atlas contains the built-in studies only.

## Controls and shortcuts

Hover or focus the heart, food or moon meter to check its value. Use the arrows on your portrait to switch characters. Drag the Quest journal and Recruitment headings to position each card. Focus a heading and press Shift + Home to restore its position. The weapon shortcut shows your active weapon, or both weapons in Auto when available.

Open the gear button → **Controls**, or press **O** and choose Controls. Select a primary or alternate binding, then press a key or mouse button 2–5. Delete clears the binding. If a binding is taken, choose Swap or Cancel. Search by action or category. Right-click a secondary action to rebind it directly. Drag buttons into position or into Hidden. You can also select a button and then its destination. Keyboard and touch layouts are saved separately. The Controller tab opens on common actions. Change the category for more bindings. Classic restores Space for interaction, J for jumping and E for switching weapons. Each row has a reset button. Keyboard, controller and touch preferences stay in this browser across worlds and checkpoints.

| Default | Action |
| --- | --- |
| WASD or arrows | Move |
| E, F, Shift, Space | Interact or hold to work, pick up, roll, jump |
| M, K, Q | World map, skills, quest journal |
| I, C, X | Character, equipment, hand crafting |
| T, P, V | Town, companions, building plans |
| U, [ and ] | Open character roster, previous character, next character |
| B, L, Y, H | Atlas, lighting, diplomacy, defense |
| R, G | Switch weapons or flip plans, toggle the furnishing grid |
| O, Esc, F8 | Settings, back, solo playtests |

**Action menu** · Hold Start, press the backtick key or tap Menu. Build, Town, Diplomacy and Defense share a grid with Character, Map, Party and Journal. Tap Start for Settings. At a workstation, the controller starts on the first usable item in your pack. Chests still start on Take All.

**Combat** · A basic spear recovers in 0.75 seconds. Hold attack for ordinary strikes. Hold LT in melee or press Z to face a threat and guard. Guard just before impact or roll through the hit, then release and press attack again while Counter is displayed. A counter hits for about 1.75 times normal damage with shorter recovery. Heavy attacks can break an early guard. Step aside from charging boars, back away from tusk sweeps, flank a raised shield, and wait out lingering spore clouds. See Atlas → Simulations → Spear and boar for a repeatable test.

**Stamina** · The thin meter under health pays for rolls, swings and work. Take a breather for a second to start recovering. Walking recovers stamina more slowly than standing still. Keep holding a task to resume after a breather. Daily rest is separate. A hunting knife reduces time and exertion when skinning.

**Resident requests** · Choose Add to end or Replace when assigning another duty. A crafter missing materials can approach you. Check the quantities, then press X or N for Give, LT + X or comma for Give All. Give All covers the outstanding batch up to what you carry. Use the same two buttons on touch.

Controller input starts audio. If the browser requires a tap, choose **Tap to start audio**. On a Galaxy tablet, open [Amberstory](https://maple.zacx.dev/) in Samsung Internet, tap **Install web app** beside the address bar and choose **Add**. Launch Amberstory from Apps for fullscreen play. An older standalone shortcut can still request fullscreen on the first input the browser accepts. Solo saves and F8 slots stay in the browser that created them.

**Workstations** · Press controller **Y**, keyboard **N**, or tap the header button to do the action shown. Finished output comes first. To choose between compatible inputs, focus the one you want. The button shows what’s missing or still running. Press again after the job finishes to collect it. Each press performs one action.

In Character → Craft, opening a tool plan focuses the available component or assembly action on controller. Hold X or A while the ring fills around the part. Release to pause, then hold again to finish.

Trees share six hits. A basic axe spends six durability on an ordinary tree, seven on a Willowfen willow and eight on a resin pine. Tougher trees take proportionally longer. A reinforced or metal axe removes the extra effort. Select the trunk to chop or cycle to the beads with LB or RB to gather resin first.

Use a standard gamepad's left stick to move and right stick to aim or move the building preview. X or A uses the highlighted target. Keep the left stick held to pick up items while running. A tap just outside reach stays on that item for up to 0.6 seconds as you run past. Hold to repeat work on that target. A thin outline highlights your target. Signs and other targets without a sprite get a small marker. When several are nearby, LB and RB cycle through them in either direction. The game keeps favoring the last target you used as you move nearby. A combat lock persists out of range without chasing. Move back into range yourself, retreat to disengage, or use the bumpers to switch. Choose another target or move away to release it. B rolls or cancels, Y opens inventory and R3 jumps. LT locks a combat target and RT attacks. Select opens the map and Start opens settings. The D-pad opens the journal, skills, companions or town. In menus use the stick or D-pad to navigate, A or X to choose, B to go back and the bumpers for tabs. Controller focus begins on an action. Move the mouse to show the cursor for two seconds without losing controller focus. Click or use the keyboard to switch back to desktop controls.

With a ranged weapon ready, hold LT and tap Y to cycle Auto → Ranged → Melee → Auto. Auto uses melee up close and shoots or throws farther out. Ranged favors targets inside the weapon’s reach, including close targets. Use the right stick to point at a different target or tap LT to release a lock. A throw always takes a fresh press.

Tap the ground to move or select **Controls → Touch** to enable a movement circle and five action buttons. Adjust size, opacity, side inset, height and left-handed layout there. Tap-to-move remains available.

Monster and boar nameplates appear for eight seconds after you or a companion deal damage. Other players have their own timers. Watch for attack warnings even before you hit back.

## Build your own roads

Open **Build → Paths** outdoors in your town. Click or tap for one tile, drag to paint, or toggle **Line** to draw a straight route. Drag along a second row to widen it. The quote shows which tiles are blocked and how much stone the rest will cost. Release to apply. **Erase** returns the full stone cost. Use **Undo** or Ctrl+Z to reverse your last edit, then **Done** or Esc to leave the tool. With a standard controller, aim with the right stick, hold A to paint, cycle brushes with the bumpers, toggle Line with X, undo with Y and finish with B.

| Surface | Cost | Walking speed | Handcart speed |
| --- | --- | --- | --- |
| Dirt | Free | Normal | Normal |
| Cobblestone | 2 stone per tile after completing a Trestle Bench | +15% | +60% |
| Boardwalk | Existing regional crossings | +10% | +35% |

The bonus applies while on that surface. A loaded cart goes from 50% of normal walking speed on grass to 80% on cobblestone. Residents can take a quicker paved route to work. Paths use no building slots. Clear trees and rocks first. Low vegetation clears when you paint and will grow back after removal. Building over a path refunds the covered cobblestone. Refunds go to your pack first, then town storage or pending supplies.

Try **F8 → Field tests → Pave the town** with 100 stone, a bench and a handcart. Starting a preset replaces the active test. Your solo campaign and named checkpoints stay separate.

## Bring a companion

Open **Town → Residents**, choose a settled resident, then open **Companion**. Pick tasks, drag them into priority order and select **Join party** while outdoors at home. Their town work pauses. Auto issue draws eligible gear from town storage. Give a miner a pickaxe and a defender a working weapon. Bow users need arrows. Pack food in the resident’s Inventory or keep some in your pack and stay nearby.

Try [setting up a party](http://127.0.0.1:5174/?playtest=companions), [mining copper](http://127.0.0.1:5174/?playtest=party-copper) or [defending the leader](http://127.0.0.1:5174/?playtest=party-defense). The last example starts paused.

- Tap a portrait for individual orders or use the party controls for everyone. **Regroup** suspends work and keeps companions close. **Hold** keeps them in place. **Resume** restores their priorities.
- Companions gather outside town, take breaks when exhausted and follow through region exits. A defender prioritizes danger. A broken item appears above the companion with a warning triangle. If a weapon breaks, defenders use a working backup or fight unarmed at 20% damage. Other companions retreat toward you. Bring one food to revive a fallen companion.
- Trade nearby using **Inventory**. Heading home together unloads gathered supplies. **Return home** sends companions back along the trail to unload and resume their town jobs. If storage fills up, check their six personal slots for leftovers.
- Leadership starts with one slot. Completed harvests and assisted kills earn XP. Unlock two slots at level 3 and three at level 8.

## Invite friends

Start from the browser that has your campaign. The default loopback server creates local worlds. For guests on other devices, use a server accessible to all participants. Looped-back addresses on their devices refer to their own machines.

1. Open **Multiplayer** using the two-person button. Enter a nickname and choose **Host a copy of this game**. You can also start a fresh world.
2. Confirm the copy and allow the new game tab. If the popup is blocked, select **Open newly hosted world**. Your solo game and named checkpoints stay on this device. Changes in either world are independent.
3. In the hosted tab, open **Multiplayer → Create invite link**. Let one friend scan the Amberstory QR code, or choose **Copy link** and send it privately. The room address in your address bar only works for existing members.
4. Your friend opens the link, chooses a nickname, selects **Join world** and makes a character. They start in their own town. Travel to King’s Crossing to visit other towns. Create another link for your second guest after the first one joins.

Invite links work once. Anyone with one can claim an available town, so share it privately. A preview alone leaves it unused. Only the owner can create, replace or revoke an invitation. A replacement invalidates the previous invitation. Removed players lose access permanently and their town stays reserved.

Each world supports three human towns and one AI settlement. Friends can return without the host. The shared clock pauses when the last person leaves. Offline towns stay protected and production pauses. Human players must accept trades. Player raids start disabled and the host can change them under **World settings**.

Open **Multiplayer → My worlds** on the same browser to resume. Keep your **Multiplayer → Private access** world ID and recovery code somewhere safe before switching devices or clearing browser data. Recovering your town signs out the old browser and issues a new private code. Never send a recovery code as an invitation.

The owner can restore compatible snapshots from **World settings → View backups**. Restoring changes progress for everyone. The server keeps up to six rolling snapshots on the same volume, saves on disconnect, and saves about every five seconds during play.

## Daylight and shelter

Follow the sun and moon across the dial in the character card. Click it to see the calendar, time until the next change of light and your sleep options. Dawn starts each day at 06:00. Daylight lasts 20 minutes and night lasts 10. A month lasts 30 days. Closing solo play pauses the world. A shared world runs while anyone is connected.

Walk up to your bed at home. Take one two-hour nap per day by 20:00 or sleep from 22:00 until dawn. Everyone online must agree to the same kind of sleep. Hunger, production, growth and patrols continue during sleep. Nearby danger or a raid warning can wake you early. Missing a night slows work and movement. A second missed night also makes fighting harder. Hover over Rest to check current effects.

Press **L** to check light coverage before sunset. Protect homes and approaches with overlapping pools of light. Keep wood and lamp oil in storage for a Lamplighter. Your first night at home is protected. Later, dark ground can attract a few monsters even in a settled area. Lighting prevents new arrivals in its radius. Even fully lit areas can draw attackers from dark edges on 5% of nights. Outside town, place lights with carried supplies. Their light helps everyone traveling nearby. Guards can deal with creatures already there. Expect stronger enemies in the wild, especially from 02:00 to 05:00.

Hover or focus a resident’s painted badge to read their name and activity. Tap it to inspect the resident. Sleeping residents share a badge at home.

### Night watch

Open **Defense (H)** to see your threat rating, lighting, watch and militia. The forecast updates through the day. At 22:00, the game locks in that night’s rating. Settled residents, productive buildings and town levels matter most. Player level contributes at most five points. Hiring defenders, building towers and laying roads add no separate difficulty penalty. Lamps reduce the chance of arrivals as you light more ground. Complete coverage prevents new visitors while existing attackers remain.

The first night is safe. Night two allows one visitor at a time with 16 HP. From night three the caps range from one to five during ordinary darkness and one to eight during deep night (02:00–05:00). Stronger towns can encounter Hollow Hounds, Nightfangs and Phantoms. The alert shows active attackers and wounded residents.

Guards, archers, militia and defending companions use working weapons, then a backup, then fists at 20% damage. Auto-issue can draw an eligible replacement from unlocked supplies. Tap a broken item alert in Defense to inspect the resident’s equipment. When you fall, the battle continues. Residents wake and try to shelter or defend. At zero HP they stay down until rescued.

When nobody is left in reach, visitors can destroy buildings until dawn. Click the hammer over rubble or open Defense. Rebuilding restores the same structure, its level, furnishings, workshop progress and work item. Clearing is permanent and returns a portion of the building materials. Use a hammer to repair nearby buildings or assign **Repair** with stored wood and a working hammer. Ordinary night attacks do not trigger organized raid defeat penalties. Review the last attack under **Defense** or click the report at dawn.

Try **F8 → Time and light → Last spear** for weapon breakage and **After the fall** to practice switching and rescue during a night attack. Selecting a preset replaces the active playtest only.

Try [sleeping](http://127.0.0.1:5174/?playtest=sleeping), [night hunting](http://127.0.0.1:5174/?playtest=night-hunt) or [regrowth](http://127.0.0.1:5174/?playtest=regrowth) in the isolated playtest. F8 offers time controls there.

## Playtest without resetting your campaign

Choose **F8 → HUD** to inspect nearby worksites in **Busy building sites**, collect four piles of logs in **Rapid XP gains**, or compare six settlement pictures at the same XP. Selecting a preset replaces the active playtest. Named checkpoints and the campaign stay separate.

### Play from a campaign milestone

Press **F8 → Campaign** for the Traditional route on seed 5174. Each chapter opens a list of quests. **Before** starts at the preceding earned milestone and **After** starts when the reward is recorded. Some steps share a starting point. The world includes your actual supplies, buildings, people, wear, discoveries, XP and both neighbors at that moment. Choose any direction from there.

Try [Replace a binding](http://127.0.0.1:5174/?playtest=worn-binding). Open the warning above Character, select the axe and hold to install the spare plant cord. The journal returns to **Tools of the trade** in the same settlement. [Preventative maintenance](http://127.0.0.1:5174/?playtest=preventive-binding) starts with five uses left. Starting a new playtest replaces the active test, so save a named checkpoint first if you want to keep the current one.

**Feature tests** has prepared scenarios, including [Binding practice](http://127.0.0.1:5174/?playtest=binding-practice) with a spare sinew cord. **Stress tests** has unusual settlements, hazards and shortages. **Continue story** dismisses a practice prompt in the current world. The campaign and your named checkpoints are separate.

Use the category filter under **Feature tests** to find a preset. Choose [Before Fern](http://127.0.0.1:5174/?playtest=before-fern). Click the hammer once to finish the tent. Fern arrives four seconds later. Gather 1 wood and 2 fiber, enter the tent and furnish a second bedroll. Bring 3 food to invite Fern.

- Open the flask next to Settings to restart, switch scenarios, or return to the main game. Choosing a preset replaces the active test. [Resume playtest](http://127.0.0.1:5174/?playtest) continues the last test instead.
- The menu holds time. Use **1 tick** to advance 50 ms, or choose a speed and resume. Loaded checkpoints start paused. Open the flask and choose **Resume** to run again.
- Name a checkpoint before trying a different route. The game also keeps the latest checkpoint for each major milestone. **Export current** downloads your test as JSON. **Import checkpoint** adds it to the list for loading.
- The main campaign and test world have separate storage. Checkpoints live in this browser at this address. Keep exported copies of important checkpoints. These scenarios recreate starting conditions and cannot recover a missing historical save.

Try [the town watch](http://127.0.0.1:5174/?playtest=watch), [escort rescue](http://127.0.0.1:5174/?playtest=escort), [a supply cache](http://127.0.0.1:5174/?playtest=supply-cache), or an abandoned tent with [loot](http://127.0.0.1:5174/?playtest=camp-loot), [an empty room](http://127.0.0.1:5174/?playtest=camp-empty) or [an ambush](http://127.0.0.1:5174/?playtest=camp-monsters).

For equipment, try [Reed’s lesson](http://127.0.0.1:5174/?playtest=repair-lesson), [Ember’s forge](http://127.0.0.1:5174/?playtest=forge), [the jeweler](http://127.0.0.1:5174/?playtest=jeweler), or [a spear parry](http://127.0.0.1:5174/?playtest=parry). The parry starts paused. Click **Paused** to watch the wolf’s first attack, or step one tick from F8.

[Train Ivy](http://127.0.0.1:5174/?playtest=fletcher) after the arrow delivery, or [haul a loaded cart](http://127.0.0.1:5174/?playtest=loaded-cart) home without repeating wheel assembly. The [full preset list](DESIGN.md#playtest-mode) describes each starting point.

Jump to [Fern’s first delivery](http://127.0.0.1:5174/?playtest=forage), [Reed’s patrol](http://127.0.0.1:5174/?playtest=reed), [Rescue Moss](http://127.0.0.1:5174/?playtest=rescue) or [Moss’s bow](http://127.0.0.1:5174/?playtest=archery). Run `PORT=5174 node --import tsx rescue-preview.mjs` and `PORT=5174 node --import tsx ranged-ui-preview.mjs` for the encounter and inventory journeys.

Run `PORT=5174 node --import tsx playtest-preview.mjs` to exercise the menu, Fern, restore, file exchange and save isolation in a temporary profile.

## Character and movement

Choose your hair, eyes, skin, starting clothes, hat and pin in the opening preview. Starter outfits are clothing only. Choose a cream beanie, forest beret, sun hat, sailor cap or no hat. You can change hair, eyes and skin later through **Settings → Customize character**. Manage worn items through **Character**. Existing saves keep their outfits, including previously worn knight gear.

- Hover over an icon or use **Tab** to see its label. The arrow changes to a pointing glove over interactive targets. When placing a building, aim with the center of the gold sight.
- Click a target or its label to walk over and act once. Hold to keep chopping, mining, hammering or attacking the same target. Release to stop. A door, chest or conversation opens once per press. Start a drag on empty ground to steer. WASD and arrow keys also move.
- **Shift** performs a combat roll in the direction of movement or the last facing direction. It dodges enemy attacks briefly and has a 3.5 second cooldown.
- **Space** jumps in place or while moving. Its starting cooldown is 1.5 seconds. Rolls and jumps also have buttons with recovery timers.
- Both moves cancel harvesting and earn 1 Fitness XP on successful use. The first ten Fitness level-ups each reduce roll recovery by 0.1 seconds and jump recovery by 0.05 seconds, and raise the jump arc. Movement stays within room and river boundaries.

## Music and impact effects

Click or press a key to start “Lantern Brook”, an original 32-bar instrumental loop synthesized in the browser. Open Settings to mute music or sound effects independently. The browser remembers both choices across solo play and online rooms.

Harvesting, combat and pickups produce sound and animation on successful actions. The server sends these events with room updates. Only players in the same zone see and hear them. Rabbits and deer roam in the shared simulation and flee when tapped or approached. Hunt boars or use a spear for regional game marked as huntable in the Atlas. Reduced motion settings limit particle travel and suppress the extra wildlife hops, monster recoil and loot flight.

## Founding a settlement

The equipment update starts a fresh solo town in `maple.world.7` and a fresh active playtest in `maple.playtest.2`. Character appearance carries over. The earlier town and named playtests stay separate.

The quest tracker shows the active objective, progress for each step and a short tip. Follow the gold item badge from the toolbar to the relevant menu action. It stays still when reduced motion is enabled. Click it to open the full journal. Quest prompts like **Hunt boar** appear only for the relevant step. You can still click a boar or workstation directly at other times.

Build shows unlocked plans first. Once six plans are available, filter by Housing & storage, Workshops or Town. Find Paths and Lighting under Landscaping. Each plan shows supplies available in your pack and accessible storage against the required amount. In-progress counts show only materials delivered for the current stage. Green checks mean you have enough. You can place a plan early and deliver the rest later. Hover over a disabled action to see what it requires.

Gold markers show the nearest available source of each material needed for gathering. Click a marker to walk over and harvest. After harvesting, click the pickup marker or press **F** nearby.

Open **Character** from the bottom bar, the backpack in the header, or **I**. Use the arrow beside Character to jump straight to a tab. Your gold appears beside the title. Start empty-handed. Gather a branch, a flint nodule from exposed river gravel and two handfuls of long grass. Open **Character → Craft → Flint axe**. The card counts the parts you already have.

1. Choose **Head**. Hold **Knap** to make a flake, then hold **Shape** to turn the flake into a head.
2. Select **Binding** to view its recipe. Use the arrow beside it to compare materials, choose **Plant cord** and hold **Twist**. The **Handle** slot accepts your branch as it is.
3. Hold **Assemble** until the tool is complete. When the parts come together, click **Equip**.

Missing something? Select the part and choose **Find flint**, **Find grass** or **Find branch**. Follow the gold marker, gather the material and choose **Return to axe**. The guide is separate from your quest. On a phone, tap **Backpack** to show matching materials.

Only slots with alternatives have an arrow. Hover over a material or use the arrow keys to preview it. Each tool remembers your last choice on this device.

Hold through each part and final assembly. Release to pause, then hold the same button to continue. Loading a save also pauses hand assembly. Spend materials only when each item finishes. Use the quantity controls to make spare parts.

| Flint axe binding | Durability when new | Plank work rate |
| --- | ---: | ---: |
| Plant cord | 100 | 100% |
| Sinew cord | 130 | 110% |
| Woven binding | 140 | 115% |

A warning above **Character** turns amber at 20% and red when an equipped tool stops working. Open it and select the marked item. Each assembled tool shows three bars for its head, binding and handle. Pick a worn part, make a replacement or use a spare, then hold **Replace** for two seconds. Release to pause. The preview shows which part limits the next service interval. A replacement binding consumes the old cord. Usable heads and handles retain their wear for your next assembly. Inspect resident equipment in Town and move close to fit a new part.

Inspect your axe to see the wear on its head, handle and cord. The first part to fail stops the tool. Replace that part or take the axe apart. Disassembly consumes the cord. Fresh usable parts go back to your pack. Your next axe automatically reuses any salvaged worn head and handle with their remaining condition. Reinforcing a flint axe at the bench doubles its handle lifetime.

### Hunting and throwing

Press **R**, tap the weapon button beside Roll and Jump, or use **LT + Y** on a standard controller. Change the binding in Controls. **Character** lets you choose melee and ranged weapons independently. An equipped bow takes priority when switching to ranged. With an empty ranged slot, switch to throw your spear. Loose sticks and pebbles work in either slot and still count toward wood and stone recipes.

Approach slowly enough to keep your distance. Small animals scatter when you move nearby. Hover to see your chance of a hit, then click the animal to attack. Successful throws train **Throwing**. Bow hits train **Archery**. Both skills improve accuracy, speed and damage. A miss still spends ammunition. Follow the recovery label or press **F** nearby to retrieve a thrown item. A spear may travel with a wounded animal.

After each throw, the strongest usable throwable you carry becomes ready for the next press. This includes spare spears, pebbles and sticks. Recover the original weapon to use it again. Choosing another weapon manually clears the automatic return. Only an explicitly preferred bow can take over when you run out of throwables. Try [Throwing practice](http://127.0.0.1:5174/?playtest=throw-chain).

Try [First throw](http://127.0.0.1:5174/?playtest=spear-hunt), [Small game](http://127.0.0.1:5174/?playtest=small-game) or [Buck and doe](http://127.0.0.1:5174/?playtest=deer-hunt). A preset replaces the active playtest. Save a named checkpoint first if you want to keep it.

Open **Skills** with **K** to see two personal skills. Both cost 50 XP for the first level and 10 more XP for each subsequent level. Each level adds a smaller bonus than the last.

- **Hunting** grants 2 XP for a hit that reduces an animal below its previous lowest health. A kill awards participating hunters 5, 10 or 15 XP by animal size. At level 10, deal 25% more damage to wildlife and approach 20% closer. Rolls, jumps and swings still startle animals.
- **Processing** grants 2–6 XP per portion based on animal size. At level 10, process 40% faster and have a 17.5% chance of one extra unit per eligible portion. The hunting knife doubles that speed. Each portion keeps its own chance from the first attempt. Antlers stay at one per buck.

### Field dressing and cooking

Click a carcass or its knife icon, tap the nearby prompt, or press **F**. Hold an action to collect a part. You can release to pause, choose another part or come back later. Each player who contributed to a boar hunt gets their own carcass. It stays until all its parts are collected. Boars give two hides, raw sinew and three to five pieces of raw meat. Huntable foxes, muskrats and hares give fur and meat. Mountain goats give wool and meat. Collect one bone from smaller animals, two from boars and goats, and three from deer. Birds give feathers. Both deer yield hide, sinew and meat. Only bucks yield an antler. These new materials can be stored for future recipes.

Use **Character → Craft → Fieldcraft** to make a hunting knife from one flint nodule, one wood and one fiber. Keeping it in your pack halves processing time. Each part costs 0.25 to 2 of its 20 durability points depending on animal size. The knife is optional.

| Animal size | Base meat | Dressing time per portion | Knife wear per portion | Processing XP |
|---|---:|---:|---:|---:|
| Tiny | 1 | 40% | 0.25 | 2 |
| Small | 1–2 | 65% | 0.5 | 3 |
| Medium | 2–3 | 100% | 1 | 4 |
| Large | 3–5 | 140% | 1.5 | 5 |
| Very large | 5–8 | 180% | 2 | 6 |

Compare [small game](http://127.0.0.1:5174/?playtest=dressing-small) and [large game](http://127.0.0.1:5174/?playtest=dressing-large) in F8.

Place and fuel a campfire at home using **Build → Landscaping → Lighting**. Stand beside it and hold **Roast** under Fieldcraft. One piece of raw meat becomes two food in four seconds.

Dry raw sinew on the tanning rack, collect it after 60 seconds, then twist it into sinew cord. After Reed’s patrol you can make woven bindings and order spare plant-bound axes at the Trestle Bench. Residents with **Crafting** can pick up unattended orders using town supplies.

Most prepared feature tests start with all four tools assembled and equipped. The flail tests keep the spear in the pack. Choose **F8 → Feature tests → First steps → Component workshop** to make all four tools from raw materials, **Resin and cord** to practice the spear recipe, or **Binding practice** to repair a worn axe. Restart a preset to use its new kit. Selecting a preset replaces the active playtest. Your solo campaign and named checkpoints stay separate.

Every hand tool needs its own prepared head, a branch and a binding. A spear also needs one **tree resin** as natural glue. Look for amber beads low on the trunk of a standing pine. Click the beads or use **Find resin** in the spear recipe. Hold **Loosen** to scrape the hardened resin with your axe, then hold **Collect** to lift it onto a leaf. The axe loses one durability. A full pack leaves the resin on the tree. Come back for more after seven game days. Chopping down a tree gives wood only. Resin is consumed on assembly and cannot be recovered by disassembling the spear. Open the finished tool in **Character → Craft**. Shape its head, twist two plant fibers into cord, then choose **Assemble**. You can also use a spare head or cord you already made.

| Tool | Make the head from | Durability with plant cord |
| --- | --- | ---: |
| Flint axe | One knapped flint flake | 100 |
| Stone pickaxe | Two stone | 100 |
| Stone hammer | One stone | 150 |
| Flint hunting spear | One knapped flint flake | 80 |

Select the tool to replace worn parts. Reinforcing the handle at the Trestle Bench costs two planks, three stone and one fiber. It leaves the head and cord untouched. Older tools retain their original repair rules. The town workshop uses stored flint flakes, plant cord and wood for hoes, sickles and fletcher’s knives.

Put spare tools in town storage for residents. Each woodcutter needs an axe, each miner a pickaxe and each builder a hammer. Check **Equipment** if someone stops working.

1. Chop two trees and break a rock in total. Collect the bundles. Click **Build** on the bottom bar, then **Place plan** beside **Tanning rack**. Press **R** or click **Flip** to mirror the preview. Click open ground when the preview turns green, then click the plan to deliver supplies and hold the site or hammer icon to build. Red means the spot is blocked. Try another spot or press **Esc** to cancel. The rack uses 6 wood and 2 stone. Craft the hunting spear and drag it into the **Weapon** slot. Click **Hunt boar**, hold **E** to fight and harvest the carcass for two hides and raw sinew. Click **Open rack**, drag one hide into the slot and click **Collect leather** after 15 seconds. Repeat for the second hide.
2. Place a tent. Its poles cost 6 wood and the cover costs 2 leather. Your tent comes with a hide-and-fern bedroll and a small pouch. Walk inside, choose **Furnish → Bedroll** and place a second bedroll for Fern using 1 wood and 2 fiber. Gather herbs or mushrooms and pick up at least 3 food. Meet Fern at the east gate, check her requirements and invite her to settle. Assign Fern as a **Forager** from her status label or **Town** to start filling storage. Keep food in town storage for daily meals.
3. While Fern gathers, build a **Weaving station** for 4 wood and 2 fiber. Pick 3 reeds beside the river and 2 ferns at the forest edge. At the station, choose **Weave basket** and stay still for four seconds. Click the finished basket above the station. Drag it into your pack or **Shift-click** it. Meet Fern and open **Inventory**. Transfer the basket to her side to equip it. After her first food delivery, follow the marked dirt path east to the Maplewilds. Open the Trail chest and talk to Reed. Provide another bed at home and bring 10 food in your pack and 15 gold to Reed in the Maplewilds. Choose **Spearman** and wait for Reed to reach the patrol point with the spear. Build a workbench with 8 wood and 4 stone.
4. Return to the northwest Maplewilds. Two wolves arrive first. Regroup for five seconds, then watch for two more wolves and a slime. Follow the edge arrows and stay near Moss for covering fire. Hold Interact to fight at close range. Leaving the Maplewilds or falling resets the fight. Equip the spare bow in **Ranged** and keep your spear in **Weapon**. Click a distant enemy to fire from your pack of 20 arrows. In Auto mode, a close click uses melee. Dodge or step back and land a finishing shot from range. If the rescue fails, return to try again. Claim any gifts that did not fit from **Character**.
5. Invite Moss at the camp near the east gate with one free bed. Open **Character → Craft** at home and use 1 wood and 1 fiber to make 10 arrows. Collect the arrows from the workbench. Click a pouch or outdoor crate and deliver 10 arrows. Provide a bed and another 10 food and 15 gold for the next settler. Assign **Fletcher** and keep wood and fiber in storage. **Fiber** workers gather grass by hand or double the yield with a sickle.
6. Once the fletcher is assigned, build a storehouse with 8 stone, 14 wood and 6 planks. Enter to use the first shelf. Equip a working axe and choose **Split** at the Trestle Bench. Collect 2 planks per 4 wood from its tray. A cottage takes 6 stone for its foundation, 12 wood for its frame and 4 planks for its roof. Make a bed with 2 more planks and 1 leather.
7. After Reed’s first patrol, find Pip on the east side of King’s Crossing. Build a farm, leave a bed free and bring Pip 6 food to invite him. Furnish the farm with Produce and assign Pip in Town. After the first delivery, prepare a spare bed in a cottage with a hearth, take 6 food to Ember in the Maplewilds and staff the forge. Talk to Ember to start the blade quest and bring two iron bars smelted from Whisperwood ironstone. Saffron waits at King’s Crossing and Rowan in Whisperwood.
8. Use Defense to fortify the eastern approach, upgrade walls through level three and repair damage. Build watchtowers within range of the gate. The first automatic warning comes one game day after you have both housing and a working wall or tower. A tent or a cottage with a bed provides housing. Once an attack has begun, raids can return even if the wall falls. Rival towns can attack during the last eight hours before the next monster check. Only rival settlements send soldiers.
9. Hold E near enemies. Eat from Skills to restore health. Successful defenses pay 20 gold. When you fall, the next able member takes control. Bring food to rescue fallen characters.

WASD, arrows or click to move. E interacts at close range. Esc closes menus and cancels placement. World shows routes and standings. The first character setup pauses solo play. The simulation continues in other menus and during the death screen.

## River gravel and travel

Follow the river to find dark flint nodules among the pale gravel. You can walk on the exposed shore. Shallow and deep water block movement. Once you pick a nodule, it is gone for good. When you need more, follow the crafting guide to a different region. Keep spare heads and recover usable ones from old axes.

Gravel slows walking slightly. Sand and mud slow loaded carts considerably. Lay a road on dry ground for a quicker route. The soil remains beneath the road.

Open **F8 → World inspection** in solo play to inspect the terrain beneath the pointer or your character. Choose a layer and toggle the grid. The inspector shows ground properties and travel rates before fatigue, cart load or other effects. Flint habitat highlights suitable gravel, including places you have already searched. Close the inspector with **×**.

Under **F8 → Exploration**, try **River gravel** to gather at the bank or **Beyond the home bank** to start with the local deposits exhausted. Starting a preset replaces the active playtest slot. Campaigns and named checkpoints stay separate.

## Workshop assembly

Use **Heads and weights** at the Hafting Bench to shape stone, copper or bronze. Pick up the finished part, then choose a matching tool or weapon under **Assembly**. Clubs and flails share a weight of the same material. A flail also uses plant cord. Stone spears use the spearhead from the Trestle Bench. A flint hunting spear uses a knapped flint point. Spear assembly at the Hafting Bench also consumes one tree resin alongside the binding.

For a replacement bow, make a stave and a bowstring at the Trestle Bench, then assemble them with leather. Put parts in town storage for Armory orders. To make a reinforced bow, also prepare a bow plate. Iron spear orders use a shaft, an iron point and a binding.

## Guided crafting

Hover a recipe’s item picture, focus it with Tab or tap it to compare the result against your equipped item. Random gear shows possible outcomes. Hold to make hand tools, components, fieldcraft recipes and baskets. Other station recipes continue while idle, even with a menu open. Moving or taking another action interrupts it. Stop moving to resume, or choose **Pause** to stop until you select **Resume**. Heating a loaded furnace or kiln and tanning a loaded hide continue unattended.

At a workstation, click **Make** to add one batch. Repeated clicks add to the last matching order. Select the arrow beside Make to type a quantity, pick a shortcut or choose **Max**. Check total output, ingredient counts and work time before queuing. You can request more than you have supplies for. Production waits when ingredients are missing or the tray fills up.

At the weaving station, **Queue basket** saves an order even before you have supplies. Use the arrow for a batch. When supplies are ready, **Hold to weave** starts or continues the order. Release to pause your work. Returning with ingredients never starts weaving by itself.

Give a resident **Crafting** in Town to cover unattended workshop orders. Residents bring supplies from town storage, collect loose items and gather safe nearby materials by hand in the same clearing. They leave your pack alone. If the job is blocked, they move to the next priority. Completed personal orders stay in the workstation tray. Resident stock orders use town storage. The pause icon stops the whole queue, including resident work. Flint handles metal orders.

Choose the **compass icon** beside a recipe. The separate **Crafting guide** shows what you have, how much you still need and where to gather it. Your Quest Journal stays in place. Click the gold markers to walk over and gather. Hover over an ingredient or focus it with Tab to read its name and shortage. Choose **View recipe** to return, or click the **×** in the Crafting guide header to cancel guidance and restore your quest markers. This does not cancel a craft in progress. The guide is temporary and never spends supplies on your behalf. Missing repair and reinforcement materials can also be tracked from an item’s details.

Residents show a warning triangle over the item that blocks a priority. Open their profile to see what to do. The action buttons can take you to a specific recipe, storage, building plans or equipment. A blocked higher priority can stay visible while a resident works on a different job.

## Construction and furnishings

In **Build**, choose **Place plan** even if you have none of the listed supplies. Deliver them in stages as you gather them. Use **Flip (R)** to mirror the preview, then click a green location. Depleted deposits can be built over. Placing a plan costs nothing. The orientation persists through construction and reload.

A bundle marks a site awaiting supplies. Its ring shows how much of the current stage you’ve supplied. Once the hammer appears, the ring tracks construction. Hover or focus the marker to see material counts and progress. Clicking or tapping shows the same details briefly while you act. Click the worksite or use **Deliver** to walk there and contribute what you carry for the current stage. Extra materials stay in your pack. Open the container that holds the supplies and transfer them to your pack, then return to the plan. Once supplied, click to hammer once or hold the site or its hammer icon to keep building. Release to stop. Holding **E** nearby also works. Each strike makes a wooden knock and scatters chips. Gold sparks and a chime mark the completed building. Each stage needs hammering or an assigned builder. Builders deliver from storage and work on supplied plans. Removing a plan refunds its current stage only. Upgrades preserve the room layout.

You and each assigned builder need a working hammer. A basic hammer does 10 work points per strike. A level 10 hammer has triple the base power before bonuses. Reinforcing a basic hammer or upgrading a found hammer increases its power. Check the current stage and its progress in **Build**.

Production badges stay visible in your clearing even during unrelated quests. Amber shows the item being produced, progress and any countdown in seconds. A working rack shows just the output icon and a progress bar. Open it for the remaining time. A green check on an item icon means it is ready. Click the leather icon to open the finished batch. Blue indicates a delivery or a batch waiting for a worker. Automatic payouts briefly show what was stored or earned. When indoor goods restock, click the ready indicator to enter the building and use the indicated station. Reduced motion keeps the progress labels and disables the animated effects.

Each tanning rack starts with one slot. Craft a crossbar from two planks and two plant cords and install it on that rack to cure two loads independently. Empty both slots before dismantling. You recover one plank and one cord. Drag a hide or raw sinew onto the slot, or Shift-click it in your pack. On touch, select the item and tap the slot. A hide takes 15 seconds of game time at base speed. Work continues after you walk away. Finished leather stays on the rack until you collect it. Assigned tanners use the same slot for stored hides and deposit their finished batches into storage.

Outdoor plans show the finished building at its actual size. You can tuck a weaving station beside a tanning rack. Leave a narrow gap between their painted edges and keep the eastern approach clear. A red preview means the spot is blocked.

Enter a finished building and open **Furnish** to craft and place individual pieces. The floor snaps to a 24-unit grid. **G** switches between grid and free placement, **R** mirrors the piece and **Esc** cancels. Leave space around other pieces, the host and the exit. Moving a piece is free. Click placed furniture to use it. The chest can protect 10 gold, the hearth cooks stew and the anvil sharpens your weapon for 90 seconds.

## Maplevale

**World map** opens the illustrated valley. Fog hides unvisited terrain, names and markers. Enter a region on foot to reveal it in your own save. Select a discovered region to preview a route and use **Set waypoint** to highlight one trail at a time. Click the gold exit in the field to follow it. The next marker adjusts when you change regions. The waypoint clears on arrival and your quest resumes. Zoom with + and −, drag or scroll to pan, and click the percentage to reset. **Pin region** keeps a personal bookmark on this device.

Two roads leave Home Vale. Take the original trail to the Maplewilds for Reed or the southeastern road to Willowfen for reeds and ferns. Both routes reach King’s Crossing. In the north, the road from Whisperwood crosses Moonstone Ridge and descends to King’s Crossing. The mine entrance marks the ore fields. Walk up to tents, caches and major chests to record them on your map. The local guide also shows contacts, traveling residents, settlements and parked carts.

Try [Willowfen](http://127.0.0.1:5174/?playtest=willowfen) or [Moonstone Ridge](http://127.0.0.1:5174/?playtest=ridge) under F8 → Exploration. Both start paused. As with any preset, save your active test to a named checkpoint first if you want to return to it.

## Atlas and regional actions

Inspect the wild hive beyond the northern trees in Home Vale. Watch the bees visit flowers and bring back nectar. Take individual capped combs or use **Harvest surplus** to keep enough food for the colony. Emptying its reserves for too long costs workers. A healthy flowering meadow can refill a medium hive in roughly three game days. Pollinated herbs and flax yield one extra unit.

Check the nearby bee count before harvesting. If bees give chase, use **Run away** or move away from the hive. Guards leave bees alone. A deliberate swat kills a worker. Leave the hive area to escape. Returning workers can join the chase for up to 20 seconds or five stings. Each sting kills the bee, deals 3 base damage and refreshes Poisoned for 10 seconds. Poison costs 1 HP every 2 seconds. Well-fed colonies grow back over time. Harvesting trains Beekeeping and keeps Honeycomb in the field satchel for existing recipes. Try **F8 → Field tests → Guarded hive**.

Press **B** to open the Atlas. Select a region in **World map** and choose **Regional actions** to work there. Approach animals, enemies and gathering spots to record them. Peaceful visitors can be observed. A working spear lets you hunt foxes, muskrats, snowshoe hares and mountain goats. A golden rabbit, silver stag or azure butterfly is worth watching for.

- **Explore** lets you approach discovered habitats and trade nightglass. Open the region in Atlas for wildlife and resources. Main roads see occasional monsters. Expect tougher encounters off the road. When you clear a den, its return timer continues while you travel.
- **Materials** shows uses, carried amounts and stored supplies. Regional ingredients have their own satchel. Choose **Walk and gather** for a local patch. Open a town storage container, then **Field satchel → Deposit all** to store supplies. At home the workshop uses the shelf first.
- **Sets** lets you tailor a specific piece at home or claim your first regional reward. Equip two or four working pieces for bonuses. Enter Ember’s forge with an unlocked set piece in your pack. The forge must support the resulting item level. Each reforge spends one iron, silver and spirit resin.
- **Workshop** makes six permanent improvements, trail cakes and healing tonics. Bring tonics for poison in the marsh.
- **Trade** at King’s Crossing buys and sells bundles of wood, stone, food, fiber, ore, reeds and ferns. Each day you can also buy up to four of each discovered specialty. Between 06:00 and 22:00, deliver three food and three wood for eight gold and a bundle of local goods, once per day.
- **Settlement** gives directions to the waystation site. After welcoming your first resident, bring eight wood and four stone to establish an outpost. Hire a patrol, then defeat the guardian and settle the region. Guardians can still return. Only the founding town can abandon a post.

For isolated practice use **F8 → Exploration**. Choose [Amber Tusker](http://127.0.0.1:5174/?playtest=tusker), [Mossback Matriarch](http://127.0.0.1:5174/?playtest=matriarch), [Briar King](http://127.0.0.1:5174/?playtest=briarking), [Geode Titan](http://127.0.0.1:5174/?playtest=titan), [Market Day](http://127.0.0.1:5174/?playtest=marketday) or [Regional workshop](http://127.0.0.1:5174/?playtest=tailoring). Each starts paused and replaces only the active playtest. Keep a named checkpoint for any test you want to resume.

## Exploring and finding loot

After Fern brings food home, click the glowing Maplewilds sign or its offscreen arrow to follow the dirt path. A gate appears once the town has a working wall. Once across, click **Talk to Reed**. The arrow stays at the screen edge when the destination is out of view. **World map** shows the routes. Click the destination labels along the paths to travel. Open **Quest Journal → Recruitment** to see each specialist you’ve met, where to find them and what they still need. Checkmarks update as you play. When ready, return to invite them in person. After Reed reaches his patrol point, take the southeast path from the Maplewilds to find Pip at King’s Crossing. Ember appears after Pip joins, Saffron after you have three residents, and Rowan once you have a working wall or tower.

The Trail chest always has gear, with a 0.5% chance of Epic. Legendary and Mythic finds can drop in Whisperwood and Moonstone Ridge. You arrive on the western dirt trail. Follow it left to return home. Look southeast for the glint on a wooden chest. Click it or press **F** nearby. Drag items between its 12 slots and your pack. Take gold, gems and patterns to add them to your purse, gem collection or recipe book. You can leave items behind and come back for them.

**Major chests are shared in multiplayer.** Anyone can take or leave items, and someone with a handcart can move the chest. Defeat the guardian to unlock the Marsh chest or the Wolf den. The first person to open a fresh chest earns Looting XP. Higher levels improve the chance of bonus supplies. Supply caches refill after one in-game day. Breaking one scatters personal drops on the ground, including any gold, gems, patterns and gear. Click a drop or press **F** near it. Gold, gems and new patterns can be picked up even with a full pack. Each surviving contributor in the area still gets personal monster rewards.

**Controller chest navigation** starts on Take all when the chest contains items. Use the D-pad or left stick to move through the grid. LB and RB cycle through every slot in the current grid, including empty ones. Press A or X to transfer the focused stack and B to close. From Take all, Down enters the pack. Move left from the first pack column to return to the chest.

**Abandoned tents** can be empty, contain loot or shelter a monster. Click to enter and use the flap to retreat. The first visit or demolition determines the contents for everyone, and the first finder’s items stay personal. Re-entering never rerolls the tent. To dismantle it, equip an axe and hold the outside axe button for three hits. All players must be outside. Three wood, one leather and any remaining contents land outside, including any surviving monster. The tent is gone permanently.

Enemy attack warnings appear even before your first hit. A monster or boar shows its name, level and health for eight seconds after you or your companion damage it. Each successful hit refreshes the timer for your party. Gold numbers show your damage. Red numbers with a minus show damage you take after armor. The Maplewilds have level 2–3 opponents. Whisperwood jumps to levels 7–9. Guarded treasure can contain equipment above the local level range.

### Bringing a chest home

Try [Wagon workshop](http://127.0.0.1:5174/?playtest=cart) in a separate playtest slot. After building the storehouse, open the quest journal for the optional wagon workshop quest. Build the workshop, make two wheels and collect both into your pack. Assemble the handcart, collect it into your pack, then hitch it at the workshop and walk to a chest, open it and load it. Follow the dirt trail home, then choose clear ground close to your character to place the chest. It adds 12 town storage slots and keeps its contents.

Pack food for the journey. Pulling a cart slows you down and uses twice as much food when empty or 2.2 times as much when loaded. Unhitch to fight or go indoors. If you fall, the loaded cart stays where you fell. Use the map to find it again.

## Weapons and travel

At the Hafting Bench choose a club for stagger or a flail for a slower swing that improves rapidly with practice. Copper and bronze upgrades keep your training. Open Equipment to select the Weapon slot or a working axe, pickaxe or hammer for melee. Select a tool here without moving it off the belt. Skills shows proficiency for each weapon family. At flail level 1, 5 and 10 the trained portion of damage is 35%, 100% and 122% of base power.

Follow the painted signposts. Hover, focus with Tab or walk near a sign to see the destination. Click or tap the sign to walk there and travel, or press E nearby. A short fade announces the destination and time. Reduced motion skips the fade. The sign can name a destination before the atlas reveals it. Walking past a path while approaching something else keeps your original target. Use **F8 → Field tests** to try the two flail encounters, recipe comparisons, held work, resident crafting, a demanding workday and crossing exits.

## Raids and recovery

An equipped spear pushes enemies farther than the iron sword or ember blade and costs durability. If the spear wears out, you fall back to your blade against monsters. A boar can be engaged with a working melee weapon, a tool or a ranged attack.

Watch the red ground markers. Wolves circle for a pounce, slimes leap and slam, mushroom caps retreat and aim spores, and guards sidestep before a bash. A provoked boar charges your marked position. Move outside the ring or roll through the impact.

Defense shows when a town is ready for a raid. You can call monsters early after meeting the housing and defense requirements. A 20-second warning names the attacker and their first approach. Click the warning to review defense. Follow trails back to town. The banner tracks the current wave, total enemies remaining, wall or town health and the next arrival. Monsters enter in three waves, guards in two. Waves begin 12 seconds apart, with 3 seconds between each arrival in a wave. The eastern approaches run from the northeast woods to the riverbank.

From your fifth raid, some attackers have a job. **Shield bearers** shrug off tower shots and cover raiders beside them, so meet them hand to hand. **Raider archers** shoot guards over the wall. Step out of the marked circle or block, then close in. **Pillagers** come through the north woods to spoil a crop or carry off up to 10 goods. Defeat one before it escapes to get stolen goods back. The warning and **Defense** list who is coming.

Hold E near attackers. They attack separate sections of the outer wall, then engage defenders and seek stocked buildings before empty ones. Large stockpiles raise the Night Watch forecast and draw more raiders. Hits on buildings also reduce town health. Use **Defense** beside a damaged structure with a working hammer. Each repair restores up to 40 HP and uses 1 wood per 10 missing HP, rounded up. A destroyed building and its furniture must be rebuilt.

Clear the last wave to earn 20 gold and 15 XP. Losing every building or all town health costs one resident if available, 35% of carried gold and 35% of each stored supply, rounded up. Banked gold and carried materials are safe from raiders. The town recovers half health and gets two minutes of protection. Repair or rebuild housing and defenses before new raids can start. The last battle report appears in **Defense**.

## Residents

Open **Town** to see population including yourself, occupied beds, unassigned and available workers, storage use, meals and arrows. The six icons open Residents, Workforce, Armory, Defense, Buildings and Storage. Building upgrades and livestock are under Buildings.

Click a resident in the world or the roster. **Activities** groups jobs by Food, Materials, Production, Crafting and Defense. Farming is under Production. **Equipment** manages issued gear. **Inventory** shows cargo and arrows. **Skills** shows job levels and XP.

Try [Work priorities](http://127.0.0.1:5174/?playtest=priorities). In Fern’s **Activities**, drag **Build** from Production above **Forager** in Priorities. Place a weaving station near the tanning rack. Fern forages until a plan has materials and she can get a hammer, builds it, then returns to gathering. Drag another job into the list or move a row to change the order. Clicking a job assigns it alone. With a keyboard, focus a job and press **Shift+Enter** to append it, then use the row arrows to reorder. If every job is blocked, she waits and keeps her list.

A crate with a warning triangle means the worker is holding a delivery. Free space in town storage and they’ll resume. The status beside a resident’s name shows when they’re idle. Remove their last priority to unassign them. Town → Workforce lists the next job unlock. Each worker has their own assignment. Choose Wood, Stone, Fiber or Forager to gather from nearby deposits. The worker walks there, swings, then hauls the final bundle to the storage crate or shelter. Players and workers share strike progress and share the same yield, including any pieces knocked loose early. Changing jobs while hauling preserves the pending delivery. If the town runs out of a resource, the worker waits for regrowth.

Assign **Build** to deliver stored materials and help finish projects. If the priority says **Needs hammer**, choose **Craft hammer** on the resident’s profile. Craft a spare using 1 wood, 1 stone and 1 fiber. Return to the profile, walk to the resident and choose **Give hammer**. The hammer stays in their personal inventory, so Fern can keep her basket. With Build first, a direct hammer handoff can start one ready site even during rest. Workers finish deliveries first when storage has room. If a load cannot be delivered, a builder can hold it while working on a reachable site. The crate warning refers to the paused delivery, and the resident’s activity and morning countdown remain visible. Delivery resumes when space opens. They return to their normal schedule when the site is complete or needs more supplies. With Auto-issue on, a builder can also borrow an eligible hammer from town equipment stock. **Needs supplies** means the next stage needs a direct delivery or materials in storage. Workers with lower priorities can keep doing those jobs while they wait. Choose **Planks** to use a workbench or **Tan hides** to use a tanning rack. Put the inputs in town storage first. A worker who runs out of materials keeps the assignment and waits for supplies. Select **Idle** to release the worker.

### Inviting neighbors

Inviting someone reserves their bed. They walk the trails to your town and can be attacked even if you leave the area. Follow the travel card in the HUD or **World** for their location and HP. Stay close and intercept monsters to protect them. If someone falls, follow their marker and bring **1 food in your pack**. Reviving restores 50 HP and gives them three seconds of protection. They keep their bed while waiting. You can assign a job during the journey. They start work after reaching home.

Fern waits at the east gate for a free place and 3 food. Later settlers ask for 10 food and 15 gold. Once their story requirements are met, they arrive at least 30 seconds after an invitation, stay two minutes and return a minute later. Food for a gate visitor can come from your pack or town storage. You must meet visitors in person. The icons show what you have and what you need. The bed icon counts open places that suit this neighbor. Hover a gray invitation button or focus its warning with Tab to see only what’s missing.

Meet specialists while exploring. They appear in the roster after joining. Bring 6 food in your pack for each specialist and leave a suitable vacancy. Pip needs a farm and can join before your first fletcher. You can meet him at King’s Crossing once Reed completes a patrol. Train your first fletcher before inviting Ember, Saffron or Rowan. Ember wants Pip in town and a cottage with a hearth. Saffron needs a cottage and three neighbors. Rowan wants a working wall or tower. Assign specialists to completed workplaces in Town. Pip needs Produce in the farm to bring food home. When a workplace is destroyed, its specialist returns to the available roster.

### Housing, work and meals

Newcomers automatically claim a home. The tent or cottage badge shows its level. Click it while outside in your town to highlight the home. Use the swap arrows beside it to move the resident or exchange homes. Each tent sleeps one person initially and two with an extra bedroll. Fit it on the highlighted ground, clear of the entrance. Build a cottage when the tent fills up. Your bed stays reserved while you travel. Upgrade cottages to increase capacity from one to three to six residents per placed bed.

Use **Town → Workforce** to review food reserves and staffing. Apply a suggested assignment with one click or adjust a job count directly. Staffing controls leave residents with fallback lists alone. Previous automatic policies keep their existing assignments and stop redistributing residents. Changing jobs preserves skill levels. Preferred jobs earn XP faster.

**Workforce** estimates your daily food balance from the last game day of production minus daily meals. It counts you while you are home. Ten meals stored with a net loss of two per day means about five days left. Sustainable means current production covers meals. Other spending is listed separately. Depositing food raises the reserve without inflating production.

**Health, hunger and rest** affect both players and residents. Brief warnings take the place of the location name. Tap any meter or open the clock to check active effects. At 35 HP or less, work and damage drop 10%. At 15 HP or less the penalty is 20%. Injuries leave your escape speed alone. Below 50 rest, movement and work slow down. Below 30, damage drops too. Keep food in town storage. Residents take breaks when tired and resume their jobs once rested. Guards respond to danger even during a break.

After dark, wilderness monsters patrol farther, notice you earlier and chase faster. Keep moving when you see an attack warning. Try **F8 → Time and light → Willowfen after dark** and resume to test the home trail.

An idle character needs one meal per day. Work and fighting increase hunger and reduce rest faster. Open the clock to check your current rates. Fitness reduces extra exertion costs by up to 25%. At 25 hunger, residents eat from storage. At home you use storage first, then your pack. On the road, carry provisions. If meals run out you slow down. At zero hunger you lose 1 HP every five seconds down to 1 HP. Shelter and safety still affect stress and can cause departures.

A forager gathers up to 8 food each day, or 10 with a basket. The supply resets at dawn. Set a second priority to keep the worker busy after the last haul. If you picked everything, they search clear ground for a smaller haul while the patches recover. A basket doubles these small hauls from one food to two, and adds one food to each herb or mushroom harvest. Click the warning basket on a forager’s Activities or Equipment tab to see the recipe. After helping Fern, you can also order baskets from the Armory.

Look above the workstation for the item, a hammer and a status icon. The hourglass means work is underway. Pause bars mean progress is saved until you can continue. Return to the weaving station to resume a basket. The green checkmark stays until you pick up the finished item. Each station holds six finished batches. When crafting tools by hand, look above your character instead.

Try [Picked clean](http://127.0.0.1:5174/?playtest=depleted), [River reeds](http://127.0.0.1:5174/?playtest=reeds) or [A basket for Fern](http://127.0.0.1:5174/?playtest=weaving).

**Farmer** is a separate job. Place Produce in a farm and assign one farmer per building level. Pip works in addition to those places and brings in 2, 3 or 4 food per harvest as the farm grows. Hoes and sickles improve output.

### Raising a town watch

1. Make pointed shafts, bow staves and bowstrings at the Trestle Bench. Store the parts along with plant cord and leather. After your first farm delivery, open **Town → Armory** to order wooden spears and bows. Store spare hunting spears or armor in a town container. Recruit Ember and build a forge to unlock iron spears and reinforced bows.
2. Choose **Spearman** or **Archer** on a resident’s card, or change the current counts in Workforce. Auto issue distributes real equipment. Open **Equipment** to assign or lock a specific item. Guards patrol and train instead of producing supplies.
3. With a workbench, order a bow and assign a **Fletcher**. Each batch turns 1 wood and 1 fiber into 10 arrows. Under **Town → Defense**, choose a reserve target and rally point. Archers restock their 30-arrow quivers between raids. Give them spare spears so they can fight after running out.
4. Toggle **Militia** on civilian cards and supply spears. Militia respond to night visitors and join organized raids when the wall falls. Other civilians seek shelter. Fallen defenders stay in place for rescue even if the town is overrun.

Try [Garrison](http://127.0.0.1:5174/?playtest=military), [Wall breach](http://127.0.0.1:5174/?playtest=breach), [Arrow supply](http://127.0.0.1:5174/?playtest=supply) or [Food shortage](http://127.0.0.1:5174/?playtest=hunger) without changing your campaign.

See the [game design contract](DESIGN.md#recruitment-and-settlement) for the full rules and verification cases.

## Inventory and storage

Press **I** to open your pack. The shirt icon shows six clothing slots around your character and a belt for four tools and a ranged weapon. The hammer opens personal crafting and the book opens Skills (**K**). Hover or focus an icon for its name. The pack remembers your sort order.

Opening a shelf, chest, rack or workstation adds a tab alongside those icons. Switch back to the tab while still in reach. Drag a material to a compatible recipe to highlight it or drag gear to a workbench to inspect it before committing supplies. Drop a hide on the rack to start tanning. The **Fill matching stacks** icon tops up partial stacks in the open container. **Store all materials** also fills empty slots.

 Change hats, pins, outfits, gloves, pants and boots individually. Worn pieces take no pack space. Drag a worn piece to an empty slot to unequip it. Equipping a replacement swaps the old piece into the same space. The character keeps a basic linen layer underneath. Drop gear from the equipped list or pack. Anyone nearby can collect the item with F or by clicking it. Solo saves preserve gear on the ground, in the pack and on the character.

Drag a piece of equipment onto the character to wear it. Each armor point absorbs one point of enemy damage per hit.

**Moving items** — Open a workstation to collect finished items, or a resident’s **Inventory** to see their six personal slots alongside your pack. The Town roster lets you inspect from a distance. Choose **Walk to** to get close enough to trade. Drag to a slot or **Shift-click** for a quick transfer. On a touchscreen, tap a stack. A forager equips a usable basket automatically. Personal items stay separate from hauling cargo, equipped gear and arrows.

Each slot holds up to 20 of one material, one basket, one wheel, one handcart or one wearable. Gold uses a separate purse. Pickups fill matching stacks first and leave any excess on the ground. Drag stacks to move, swap or merge them. Right-click to split off a quantity into the first empty slot. Drag outside the inventory to drop items. The quantity starts at the whole stack and can be changed before confirming.

When a worker is waiting for storage space, open their resident page. **View storage** lists the containers. Visit one and move a stack into your pack to free a slot. You can also follow the alert to a storage plan or furnishing. The worker keeps the undelivered items and tries again automatically. A missing work tool links to its recipe when a spare is needed.

Open **Town → Storage** to find a stack or locate its building. Visit the pouch, chest, shelf or crate to move items. Drag to a slot or select a stack to choose a quantity. Excess materials stay in your pack. Stored tools and equipment occupy one slot each. At home, crafting uses stored materials first. If space runs out, workers keep their deliveries. Displaced goods and excess rewards wait safely for new space.

### Town levels and expansion

The gold bar below your blue XP bar shows the town you’re in, including inside its buildings. It disappears in the wilderness. A level gain brings a bell fanfare, maple leaves and a banner announcing the new level and any unlock. [Invite Fern to see town level 2](http://127.0.0.1:5174/?playtest=quest-reward).

Recruit neighbors, construct and upgrade buildings, furnish rooms and complete production tasks to gain town XP. More complex work pays more. There is no daily cap. Open **Town** for level progress and your next unlock.

- Your tent pouch holds 6 slots. At town level 2, an outdoor crate adds 10. A cottage chest adds 10 and can also bank 10 gold.
- After training your first fletcher, build the storehouse. Its first shelf holds 16 slots. Place another with 3 planks and 2 wood. At town level 3, storage racks hold twice as much per fixture.
- Upgrade the storehouse at town levels 4 and 6 to raise each shelf to 24 and 32 slots respectively. All your containers remain separate.

Try [Fern’s bedroll](http://127.0.0.1:5174/?playtest=bedroll), [storehouse construction](http://127.0.0.1:5174/?playtest=storehouse) or [the storage tour](http://127.0.0.1:5174/?playtest=storage). In the storage tour, press **I** to inspect the open shelf.

Your field pouch starts with 24 slots. Each newly collected unit grants one Carrying XP. Transfers and picking up your own drops grant none. You gain a slot at Carrying levels 2, 3, 5, 8, 13, 21, 34 and 55, reaching 32 slots. The Expedition pack lining adds six more. Older saves keep their Trail pack (+24) or Expedition pack (+60). You can still move or use items beyond the new limit. Emptying those extra slots removes them.

## From stone to bronze

After Reed’s first patrol, build the **Trestle Bench**. Split four wood into two planks or twist two fiber into one binding. A flint axe with plant cord takes four seconds per batch. Copper and bronze axes halve that time. Collect the output from the bench tray. Choose the **Hafting Bench** for honed stone tools and spears or the **Leatherworker’s Frame** for Wildwood armor. You can build both. Craft one piece to unlock the furnace and kiln. Rescue Moss, learn from Reed’s spare spear or continue into metalworking. Choose the objective to track in the journal.

1. Take a working pickaxe into Willowfen. Reddish seams near the home trail yield copper ore. The richer seams and silvery tin deposits lie farther east. Mine until the deposit breaks and pick up the bundle. King’s Crossing sells replacement ore and charcoal.
2. Queue a copper ingot with **+** at a Smelting Furnace. Select wood or charcoal. **Light** spends one fuel. **Auto** refills while work is pending. One log gives 30 seconds of heat and one charcoal gives 120. A cold batch waits for more fuel. A hot batch can finish while you explore.
3. Collect manual output from the finished tray by dragging, tapping or Shift-clicking. Upgrade the gear workshop using an ingot, four wood and four stone. Deliver the supplies to the plan and use your hammer or a builder. Choose Copper and keep the new hearth burning while shaping equipment.
4. Upgrade the furnace with two copper, four wood and four stone. Smelt tin and combine nine copper with one tin for ten bronze. Ingots stack in one tray slot. Upgrade the gear workshop with three bronze, four wood and six stone. The bronze recipe tab opens when construction finishes.
5. Once you’ve cast bronze, you can also fit a **bronze saw** at an individual Trestle Bench. Bring a working hammer, 2 bronze and 1 wood. The fitted bench yields 4 planks per 4 wood without an axe. Residents use it too.

| Batch | Input | Base time |
| --- | --- | --- |
| Two charcoal | Four wood | 60s |
| Copper ingot | Two copper ore | 23s |
| Tin ingot | Two tin ore | 60s |
| Ten bronze ingots | Nine copper and one tin | 90s |
| Iron bloom | Two ironstone and one charcoal | 90s |

### Flint and work orders

Find Flint near the western entrance to Willowfen. Invite him with six food in your pack and a free bed. Assign him to metalworks in Town. You can do every operation yourself. Flint uses town storage and walks between delegated stations during his working hours. He can leave a hot furnace to shape a tool, then return when it needs more fuel. Ember remains the advanced smith.

Each production queue holds six orders. Current work and remaining batches appear under each recipe. Open the recipe arrow for **Quantity**, **Keep in stock** and **Process all** where available. Choose **You** or **Flint** before adding an order. Use the operator button on a queued job to hand it over. Delegating heated work enables refueling. The wood reserve protects the last logs at that station. The pause button preserves progress. Canceling a loaded batch returns its inputs. Fuel already lit continues to burn. Working hearths light the surrounding ground at night.

Try [choosing a workshop](http://127.0.0.1:5174/?playtest=artisans), [a copper pour](http://127.0.0.1:5174/?playtest=smelting) or [casting bronze with Flint](http://127.0.0.1:5174/?playtest=bronzework).

## Equipment and crafting

Press **I**. Hover or select a find to compare it with what you wear. Check the required character level and any required skills. The colored border shows rarity, from Common through Mythic. Equip two or four working pieces from the same set for bonuses. **Skills** shows your equipment bonuses. Choose **Equip** to swap items. Equipment changes play a short sound specific to the item type.

Select a piece in Equipment to compare its stats with what you wear. At a compatible workstation, drag an equipped item or backpack item into the **Work slot**, Shift-click it, or inspect it and choose **Place in work slot**. On touch screens tap the item, then the slot. The item leaves your equipment or backpack until you choose **Take item** or **Re-equip**. If you leave, return to the same station to retrieve it. Re-equipping never displaces a replacement. Your six finished-item slots are separate.

The station shows the services and costs for the item in its slot. The station’s tier limits the gear it can service. Use the arrow in the station menu to review a tier upgrade. Green means you have what you need, gray reveals what’s missing, a hammer resumes a project and a crown marks the highest tier. Deliver from your pack, then hold **Hold to hammer** or let a builder work from storage. Closing the menu preserves the project. Cancelling refunds only the current stage.

Each workstation also has its own experience level. The bar shows progress. Hover, focus or tap the level to see active benefits after the first level-up. You and your residents earn XP by finishing work there. The first 100 XP earn the first level-up, then the cost rises by 25 XP per level. A level 2 station works 2.5% faster. A level 10 station works 12.5% faster. The speed bonus approaches 25% and survives tier upgrades.

Try **F8 → Workshops → Resume a bench upgrade** or **Workshop experience**. For **Ready for the wilds**, choose any marked recipe at either workshop. Check its materials and use **Make** to queue it. Follow the progress in the menu and collect the highlighted result from Finished items.

| Station | Gear and services | Tier 1 | Tier 2 | Tier 3 |
| --- | --- | ---: | ---: | ---: |
| Hafting Bench and Leatherworker’s Frame | Crafted tools and armor by material | Stone or Wildwood | Copper | Bronze |
| Trestle Bench | Found axes, pickaxes and hammers, basic weapons and armor, salvage | 6 | 12 | 100 |
| Ember’s forge | Weapons and armor, including advanced pieces above level 6, set reforging | 10 | 16 | 100 |
| Jeweler | Accessories, gear with a unique power or an installed gem, gem setting | 10 | 16 | 100 |

An empty socket alone does not change the repair station. Once a gem is installed, use the jeweler for that item. The forge can also handle basic weapons and armor. Only the station beside you, or the forge you entered, counts. Your first upgrades at Ember’s forge still advance the forge lesson.

A working spear can deflect frontal melee hits automatically. Its base parry chance is 5% and gear can raise that to 12%. Bonuses from matching sets reveal themselves permanently when you first wear two and four working pieces. You need those pieces equipped for the bonus to apply.

1. After making your first gear, visit the **Trestle Bench** for an optional lesson. Take his spare spear, make a binding from two fiber, put the spare in the work slot, repair it, then salvage it for spearheads. This teaches Keen, Sturdy and Thrifty. Salvage destroys the selected item and returns any installed gems. For a basic tool, open **Craft** and select the worn tool to repair it.
2. Ember needs two iron bars for the ember blade. Raise the Alloy Furnace to a **Bloomery** with three bronze, four wood and six stone. Smelt ironstone from Whisperwood with charcoal, then hammer each bloom into a bar at Ember’s forge. Iron spear points, bow plates and Ember’s armor use bars too.
3. Visit **Ember’s anvil** to upgrade equipment with fittings and a binding or spearhead. An upgraded gear workshop unlocks copper and wood fittings at the Trestle Bench. Older Ember settlements can still use their ore recipe. Finish the Ember blade to learn Swift, Fierce and Heavy. You choose the modifier to replace and see the result before spending parts.
4. Build a **jeweler’s bench** after the Ember blade. Select a socketed item to see which gems fit. The first bench grants amber, which fits the beret you can craft at the forge.

Try [Reed’s repair lesson](http://127.0.0.1:5174/?playtest=repair-lesson) to practise with a spare. Drag or Shift-click gear into a town container. Eligible residents can use it when auto issue is enabled.

Try [Exploration](http://127.0.0.1:5174/?playtest=explore), [Trail chest](http://127.0.0.1:5174/?playtest=loot), [Combat numbers](http://127.0.0.1:5174/?playtest=duel), [Equipment workshop](http://127.0.0.1:5174/?playtest=gear) or [Sets](http://127.0.0.1:5174/?playtest=sets). In an active playtest, use **F8 → Loot controls** to create a piece by type, level and rarity, add a full set or spawn a persistent 12-slot test chest. A second click leaves the original chest and its contents alone.

## Hunting and livestock

Boars ignore you until provoked. Click once for one attack, or hold to keep fighting. Nearby spearmen and archers in your town help against your attackers, including a boar you engage. Raid duty takes priority. Press **F** near the hides to collect them.

Wounded boars keep their injuries if you leave. Boars and regional game return after a day. Small prey returns after half a day. Once a town has beds and residents, wild animals already there stay but new ones stop appearing. Respawns resume if the town is abandoned. Livestock still breed and gather food. If your town runs out of boars, hunt in the Maplewilds for hides.

Use a tanning rack to turn each hide into one leather. A hide tent needs two leather. Raw hides, leather and planks stack separately in your pack. Existing saves keep work gloves as wearable gear.

To raise boars, furnish a farm with **Produce**. Stand outside in your own town and choose **Town → Livestock → Tame nearest**. Your character approaches a calm wild boar and offers four food. Once you have two adults, choose **Breed** for six food. A piglet grows up in one minute. The herd has six places, with room for one growing piglet at a time.

Each adult forages one food for storage every 45 seconds. **Harvest 1 adult** removes a boar from the herd and deposits two hides and three food. Losing the furnished farm pauses growth and foraging until you restore it.

Rabbits, deer and boars each have four painted poses. Farm adults and piglets use the same boar poses at different scales.

## Gathering

Scenery fades when it covers a drop. Click or tap the item or its nearby pickup prompt to collect it. Click a deposit once to approach and strike once. Hold the deposit or its marker to repeat every 0.6 seconds. You can also hold E while nearby. Clicking within reach keeps your character in place. Start a drag on open ground to steer. Release, move or press Esc to stop gathering. Partial hits stay on the resource and other players can help or finish it. Every successful strike gives the contributor 1 skill XP and 1 player XP. Sometimes a swing knocks loose one or two wood or stone early. Collect this small stack as you work or return for it later. It stays separate from the final pile. Press **F** once per stack or click each pile. The final strike grants 3 more of each XP and drops the remaining yield. Click the stack to walk to it, or press **F** within reach. The first successful pickup awards 1 player XP per finished stack. Any remainder is still available to nearby players. Uncollected stacks survive travel and solo saves.

| Resource | Hits | Return in game days |
| --- | ---: | ---: |
| Fallen branch or grass | 1 | 2 |
| Pebble | 1 | 5 |
| Herbs | 1 | 4 |
| Mushrooms | 2 | 3 |
| Ferns or reeds | 1 | 7 |
| Tree | 6 | 60 |
| Ancient tree in Whisperwood | 6 | 120 |
| Stone | 10 | 90 |
| Ironstone | 12 | 120 |

Watch for shoots, saplings and rock fragments as deposits recover. The clock advances during sleep. You can stay in the area as the forest grows back. Construction sites and buildings keep the ground beneath them clear. Existing saves keep the deadlines of resources already harvested.

The Maplewilds have extra reeds and ferns and yield two extra stone per rock. Whisperwood trees give three extra wood. Moonstone Ridge rocks give six extra stone and its ironstone deposits yield three extra ore. Higher equipment levels and reinforced tools can increase yields further.

In **B → Trade**, use a nearby or hitched cart to load and unload supplies in batches of up to 20. The cart holds 100 units of mixed supplies or a single treasure chest. You can buy bundles directly into a cart at King’s Crossing. Hitched carts also have a **Cargo** shortcut. If you run out of local hand-gathering patches and lack basic tool materials, check **Trade** in your home clearing for emergency supplies once per day.

## Quests and rewards

Click the **Quest Journal** heading to open the book. Use its chevron to collapse the tracker. **Active** shows live objectives, **Quest lines** groups all 65 quest records into eight chapters, **Completed** lets you search earlier quests, and **Recruitment** keeps the invitations together. Select a recorded step to see its story, reward and neighboring steps. **Track quest** puts one active objective in charge of guidance. **Show on map** opens the relevant region. Each quest and contact has its own chevron in the HUD and full journal. Click the checklist or tip to open that entry in the journal. The game remembers each setting on this device. Unpin a side quest to restore the main guidance. Each invitation clears when that person joins. Open **Quest Journal** to see the next reward and your completion history. Each distinct quest, including the tutorial, pays its fixed bonus once. The game grants XP automatically and sends reward materials straight to town storage. For example, welcoming Fern earns 25 quest XP and stocks five food for your residents. Older saves keep their progress. The journal marks inferred prior completions without paying them again.

Recruit Ember to learn **Ore repair**. In **Character → Craft**, select a damaged basic tool and choose **Ore repair** to restore it for one ore. Defending your town after forging the Ember Blade earns **Warden’s plume**, a unique pin with one armor. If your pack is full, free a slot and open Inventory at home to take it from storage.

Try [Combined rewards](http://127.0.0.1:5174/?playtest=combo) and press **F**. You can move throughout the quest banner, player fanfare and skill celebration. Use **Settings** to mute effects. Reduced motion keeps the announcements without moving particles.

Every ten levels, player, town and skill celebrations become more elaborate. Compare [level 10](http://127.0.0.1:5174/?playtest=level-10), [level 20](http://127.0.0.1:5174/?playtest=level-20) and [level 30](http://127.0.0.1:5174/?playtest=level-30). Press **F** in each to trigger both reveals. Run `node level-preview.mjs` to check them in an isolated browser.

## Experience

Ordinary gains fill the bar quickly. For larger celebrations, the blue player bar, gold town ring and green skill bars fill as particles land. When a level fills, the remaining XP carries into the next level. Reduced motion shows the new totals immediately.

The ring around the settlement picture shows progress toward the next town level. The number shows the current level. The picture follows completed buildings. A maple tree marks a clearing, a hide tent marks the first shelter and two tents make a camp. A cottage marks a hamlet. Two cottages and a workshop make a village. A hall with a cottage and either another cottage or a workshop shows the town skyline. XP still determines the numeric town level and unlocks.

The blue bar below your portrait shows player level and progress. Hover over it or focus it with Tab for current XP, the next threshold, XP remaining, percentage and lifetime XP. Level 2 requires 50 XP. Each subsequent level costs 25 XP more than the last.

Logging, Mining, Foraging, Carrying, Fitness, Combat, Looting and Archery each have their own green progress bar. A bar appears when the skill gains XP and disappears 3.2 seconds after the last gain. Skills level up every 50 XP.

Player XP also comes from first visits and introductions, combat, quest milestones, construction, recruitment, repairs, trade, diplomacy, useful indoor tasks and raid defense. Passive income, walking, opening menus and rejected actions award no XP.

## Implementation and tests

- PixiJS 8 renders depth-sorted sprites with a WebGL preference. Walk phases follow distance traveled. The layered player art in `avatar.ts` uses six generated transparent sprite sheets in `public/art` styled from the original hero sprites. `avatar-heads.webp` contains the four hairstyles in three directions, with hair, iris and skin colors applied at runtime. `avatar-clothes.webp` supplies tunics, sleeves and boots. `avatar-gear.webp` supplies accessories, bags and tools. Deposits render independently of tools. The [equipment art notes](equipment-art.md) cover the hatless hair, hats and base layers. The background contains no trees. All trees share the harvest system and sort by trunk depth. The terrain baker and tree placement share the river geometry in `terrain.ts`. The 1536 × 1024 timber and stone room backgrounds fit a 1246 × 828 game area. Each of the six permanent building types has three distinct furniture sprites.
- `world.ts` contains the shared 20 Hz simulation. `rooms.ts` defines hosts, recruits, furniture positions and scenery. The room server sends an initial view, then compressed changes ten times per second with periodic fresh baselines. See [room service](world-service.ts) and [persistent storage](world-store.ts).
- `npm test` runs simulation tests. `npm run preview-test` uses Playwright to check the opening, forge, warning, death and multiplayer diplomacy. Run `node --import tsx civic-preview.mjs` and `node military-preview.mjs` for Town and raid logistics. Run `node treasure-preview.mjs`, `node --import tsx gear-preview.mjs` and `node loot-room-preview.mjs` for exploration, gear and personal multiplayer loot. Run `node rewards-preview.mjs` to verify the quest journal, animated level announcements, sound and reload behavior. Run `node --import tsx recruitment-preview.mjs` to check Fern’s invitation, reassignment, reload and a 200-resident town. Run `node --import tsx combat-preview.mjs` to check equipped swings, early pickups and dodging a slime. Run `node starter-preview.mjs` for the fresh opening through crafting and hunting. Run `node --import tsx build-preview.mjs` to check plan unlocks, disabled controls and material counts. Run `node --import tsx hold-build-preview.mjs` to test click-and-hold construction. Run `node quest-preview.mjs` to test gathering and placing the first plan using quest helpers. Run `node equipment-preview.mjs` to test equipment transfer, dropping, pickup and persistence. Run `node movement-preview.mjs` for a separate browser check of drag steering, abilities, customization and save persistence. Use `node construction-preview.mjs` for furniture and `node --import tsx residents-preview.mjs` for worker behavior. Run `node --import tsx production-preview.mjs` to check simultaneous producers, collection and reduced motion. Run `node --import tsx wildlife-preview.mjs` to check rabbit clicks and flight in both directions. Run the server first and set PORT for both commands if changing the default.
- Rebuild the sprites and illustrated backdrops from the painted sheets with `npm run bake:sprites` and ImageMagick 7. Terrain is included. To regenerate the outdoors run `npm run bake` which starts its own temporary server. Both browser scripts use Playwright Chromium or a local executable set with CHROME.

Residents route around buildings and construction sites on the way to work and back to storage. Player movement is free within each map. Depth sorting handles visual overlap, without solid collision or pathfinding around every prop. Each new building has its own layout. All buildings in one settlement draw on the same town supplies. The AI uses timed decisions.

## Local gameplay diagnostics

When playing on the same machine via HTTP loopback, the game records events by default. Open Settings to pause diagnostics or mark the moment of an issue. The marker is optional. The game does not log raw keystrokes, screenshots, browser identity, page URLs or multiplayer invite codes. Remote players do not send diagnostics.

Logs persist in the git-ignored `.diagnostics/game.ndjson` beside this README. At 2 MiB the server rotates the file to `.diagnostics/previous.ndjson`, replacing the previous archive. The server does not provide a read endpoint. To review an issue, find the latest relevant marker or click and filter on its random per-page session ID. Automated browser checks can also create sessions and markers.

Each record has a client time in milliseconds, server receipt time, simulation tick, zone, player position, viewport and zoom. Movement is sampled. Canvas clicks include world coordinates (cx, cy), selected target coordinates (tx, ty) and drawing depth. Strike, interruption, reward, command, scene and error events provide context. The log is a diagnostic history, not a video replay.
