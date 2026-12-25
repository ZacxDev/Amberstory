# Amberstory sprite sources

[Sprite preview](preview.png) · [Standing art rules](../AGENTS.md) · [Original game references](style-reference.png) · [Original equipment](equipment-reference.png)

The built-in image generator produced [props.png](props.png), [fauna.png](fauna.png) and [armory.png](armory.png) from the reference images and prompts below. Run `npm run bake:sprites` in the game directory with ImageMagick 7 to export the transparent sprites, room backdrops and valley illustration into `public/art/`. The four tool sprites use the `avatar-` prefix. Both the inventory and hand animations use those files. All three animal rows face left. Flip once to face right.

## Updating art

1. Read [the design contract](../DESIGN.md) and inspect both references. Keep the originals intact. Add painted PNG source sheets here and register their square cells, output names and sizes in [sheets.json](sheets.json). Animated rows share a bottom-aligned frame.
2. Run `npm run bake:sprites` to validate and stage the complete export before writing WebPs. Run `npm run art:review` to see the candidate in the game and beside the references. Neither command accepts new hashes.
3. Inspect the PNGs in `.art-review/` and exercise the affected interaction. Correct drift first. Transfer only intentionally reviewed source and sprite hashes from `.art-review/candidates.json` to the corresponding entries in [reviewed.json](reviewed.json). Keep original and reference entries protected. Record the source and prompt here.
4. Run `npm run verify`. The export comparison is byte-exact. If only encoding changed, compare the ImageMagick and WebP versions before replacing files. Existing outputs were encoded with ImageMagick 7.1.2-37.

## Props sheet prompt

Create a transparent PNG sprite atlas, exactly 4 columns x 3 rows, landscape 4:3. Image 1 is the master style reference for Amberstory, particularly the original herb, stone, stump and workbench. Image 2 is the original equipment style and orientation reference. Match the original art as if drawn by the SAME artist for that very game. Original cozy 2.5D hand-painted pixel RPG game sprites, charming tactile miniature illustrations, fine dark sepia one-pixel contours, slightly chunky steps at edges, tiny clusters of soft dappled highlights and shadows, honey warm sunlight from top left, muted earthy browns, subdued grey cool stone. Subtle natural grain, softly painted dimensional forms, legible down at 32px. No exaggerated thick outlines, no flat vector graphics or emoji, no background, no checkerboard, no ground shadow, no ground tiles, no writing, no captions, no gridlines or borders. 12 separate cutouts perfectly centered inside 12 identically sized imaginary square cells, leave 12 percent empty margin around each sprite, no overlap. 
Top row: 4 individual primitive tools all STRAIGHT UPRIGHT, viewed from the side, handle perfectly vertical and centered exactly like the second reference. 1 stone axe with chipped broad gray flint blade facing to right, on bark brown haft tightly bound with straw twine. 2 double ended stone pickaxe with two slightly curved tapering sharp tips, symmetrical head, wood shaft, twine bindings. 3 hefty rectangular grey stone hammer with blunt ends, rope bound, wooden handle. 4 stone-tipped hunting spear, sharp leaf-shaped grey flint head with twine on a slender straight vertical wooden shaft. Feet of handles all at same baseline. 
Middle row: 4 ground pickups seen from a slight elevated 3/4 angle like the reference. 1 a single small fallen forked tree branch lying diagonally on ground with broken end and a couple fresh little green leaves. 2 low pile of four smooth little gray river pebbles with highlights, no moss. 3 tuft of long lush meadow grass with a few golden seed heads. 4 gathered bundle of pale green and gold plant fibers tied at middle.
Bottom row: 1 spread tanned animal hide, rustic warm russet brown, irregular shape matching hide stretched on the rack in reference. 2 folded roll of finished caramel leather tied in leather strap. 3 three stacked, freshly sawn honey brown wooden planks in isometric 3/4 perspective with visible wood grain. 4 small bundle of cut logs showing end grain tied with twine. All as charming detailed tiny RPG inventory objects.

## Wildlife sheet prompt

Create one transparent PNG sprite sheet for the original RPG Amberstory. Image 1 is the style reference, with the exact cream bunny and spotted deer to use for character design. Create a 4 column x 3 row grid of exactly TWELVE separate full-body animated animal cutouts, landscape aspect ratio 4:3, same size evenly spaced invisible square cells. As if by the SAME artist who painted the reference bunny, deer and wolf. Gentle old-fashioned 2.5D painted pixel-art RPG, warm fine sepia stepped one-pixel contours, soft textured highlights in tiny pixel clusters from upper left, softly shaded fur, small glossy black eyes. No thick black strokes, no flat vector or modern emoji style. No ground, no shadows, no environment, no text, no dividing lines, no grid, no opaque background. Every animal fits in its cell, ample empty space around each. Each row is a FOUR FRAME animation of one single identical animal with the same head, markings, proportions and scale in every cell. Show slight 3/4 side view like the picture. All 12 animals face LEFT.
Top row, 4 x SAME tiny cream-white rabbit from the reference (long upright ears pink inside, tiny pink nose, subtle cheek, round tail). Frame 1 sits still like reference. Frame 2 springing up with hind legs pushing off, front paws folded. Frame 3 stretched mid-hop with both front paws forward and back feet extended back and ears tilted back. Frame 4 descending onto front feet, hind feet tucking forward under belly.
Middle row, 4 x SAME small tawny brown young deer with short antlers, pale belly, white spots, dark hooves, identical to reference. Frame 1 standing. Frame 2 striding with near front leg forward and near rear leg extended back, opposite legs reversed. Frame 3 passing pose near hooves tucked under body. Frame 4 striding with near front leg back and near hind leg forward, opposite legs reversed.
Bottom row, 4 x SAME original little wild boar that belongs in the same forest, compact round russet chestnut furry body, darker chocolate bristle ridge, small ears, short legs with dark hooves, friendly dark bead eyes, short dusty pink snout facing left, two tiny ivory tusks. Frame 1 standing still. Frame 2 trotting far foreleg and near rear hoof forward and the other legs back. Frame 3 intermediate passing pose with bent knees. Frame 4 trotting near foreleg and far rear leg forward, other legs back. The stride must be clearly readable. Keep feet near the same baseline within each row and the faces identical.


## Armory sheet prompt

Generate a transparent 3 by 3 square atlas using the original equipment, style, props and spear as references. Match the existing warm wood, fine sepia contours, upper-left lighting and painted pixel-art silhouettes. Keep each upright item centered inside its cell with clear margins and no shadows or lettering. Top row has a wooden spear, steel spear with copper fittings, and a bound bundle of red-fletched arrows. Middle row has a simple bow and brass-reinforced emerald bow with the string on the left, then a berry basket. Bottom row has a hoe, sickle and short carving knife. The second pass replaced the stone point on the first spear with a whittled wooden tip. The original stone spear remains the middle tier.

## Tent background

[room-tent.png](room-tent.png) is an original opaque 1672 × 941 landscape generated for the tent. The single-frame backdrop entry in `sheets.json` keeps the entire composition and source resolution. The exporter validates the dimensions, opacity and shading, then writes `room-tent.webp` at quality 96.

Generation prompt summary — A small medieval hide camping tent seen from inside, elevated three-quarter view, hand-painted pixel RPG background. Center the stitched russet hide ridge and rough branch supports. Hang metal lanterns at the sides. Warm light falls on an unobstructed oval of packed earth scattered with straw and tiny rocks. Keep sharp textures throughout, the wall seam near mid-height and dark flaps at the edges. Leave out floorboards, furniture, characters and interface elements.

## Ground bedroll

[bedroll.png](bedroll.png) uses a single transparent square cell. The generated image was centered with transparent side padding before export. Use it for tent bedding, its placement preview, furnishing entry, early housing icon and quest. Keep the framed bed for cottages.

Prompt summary — One isolated primitive forest sleeping mat viewed from above at a slight angle. A thin, irregular tawny animal hide spread flat over fresh green fern fronds. A rolled edge at the head tied with plain twine and a few crude stitches. Cozy painted pixel RPG style, fine stepped sepia edges and honey light from the upper left, matching the original hide and tent sprites. No furniture, legs, frame, pillow, quilt, ground or shadow.


## Weaving sheet

[weaving.png](weaving.png) is an original transparent 2 × 2 sheet generated with the game’s style and equipment references and the painted bench, rack, basket and foliage. The top row contains hand-gathered river reeds and wild ferns. The bottom row contains the station and the empty player-crafted basket. The equipped tool retains the berry-filled basket art.

Prompt summary — Cozy elevated three-quarter RPG miniatures with fine sepia contours and warm upper-left highlights. Center one cutout per quadrant, with transparent margins. Show a clump of golden river reeds with brown cattail heads, an emerald fern with curling fronds, a rustic upright loom on a worktable with reeds and a half-woven panel, and an empty wicker basket with a green braided rim. No text, ground or shadows.

## Hauling sheet

The built-in image generator made [hauling.png](hauling.png) using the two original reference sheets. Keep the three lid poses bottom aligned. The last workshop extends past the nominal column edge, so the lower row uses explicit column boundaries in sheets.json.

Create ONE transparent game sprite atlas, landscape 3:2, 3 columns x 2 rows with SIX clearly separated subjects, evenly spaced in identical imaginary square cells, each object centered and surrounded by 12 percent empty space. Match exactly the original cozy miniature hand-painted pixel RPG art in the reference images, especially the workbench and crate on bottom row. Warm chestnut browns, tiny textured painted wood grain, soft golden sunlight upper left, fine dark sepia outlines with slight pixel steps, high contrast legible at 40px, tiny warm brass details. Elevated 3/4 view, no ground, no cast shadows, no text, no gridlines, no background. Top row is a sequence of three matching animation frames of the SAME small wooden adventurer's treasure trunk seen slightly from above, front and right side visible, slightly rounded lid, two dark iron bands, honey brass clasp with small red maple leaf on front. Left cell lid closed, center cell lid halfway open, right cell lid fully open revealing empty dark inside. Maintain identical angle, base shape and width. Bottom left cell: small rustic two-wheeled wooden empty handcart, stumpy wood sides, large spoked wheels, two long parallel handles pointing toward left side of page, empty flat bed, visible from side and slightly above. Bottom middle cell: one separate matching wooden spoked cart wheel with metal rim seen from the side. Bottom right cell: wagon-maker workshop outdoor workstation, an elaborate compact wooden joiner's bench with a half-assembled wagon wheel on top, hand tools, stacked wood underneath and one full large spoked wheel leaning against its side, no roof.

## Equipment parts and jeweler

The built-in image generator made [parts.png](parts.png) from both original reference sheets with this prompt.

Create a single transparent square sprite sheet, 2 columns x 2 rows, four separate cutouts centered in identical imaginary square cells with at least 13% empty margin on all sides. Match exactly the existing reference game's miniature hand painted pixel RPG art, especially the original workbench, accessories and spear. Tiny fine dark sepia outlines, tactile wood grain, chunky highlight clusters, gently dappled warm light from upper left. Clear and simple at 32px. No captions, borders, text, drop shadows, ground or background. Top left: a single large chipped flint stone spearhead grey with faceted edges and a short tang, angled toward upper right, no shaft. Top right: two neatly coiled plaited golden flax bindings, tied in the middle. Bottom left: a small stack of two forged steel corner fittings with brass rivets, dark steel edges, bright pale metallic highlights. Bottom right: detailed quaint freestanding wooden jeweler's workbench in elevated 3/4 view, like original workbench in reference, with small wooden drawers, a brass magnifying lens on a stand, small hammer and a bright blue faceted gemstone with two red jewels on dark teal velvet. No roof or people.

## Gold coin

The built-in image generator made [gold.png](gold.png) from the style reference, equipment reference and closed Trail chest, in that order. Export it as a single transparent cell for the HUD, reward amounts, production indicators and treasure inventories.

Create a single isolated inventory sprite for Amberstory on a transparent square canvas. The first two images are style references, the third is a reference for the brass tones and stamped maple emblem. Paint one thick, round bright gold coin, upright nearly facing the viewer, tilted slightly to show its ribbed lower-right edge. One large simple raised maple leaf stamped into the middle in darker amber gold. Broad raised rim, buttery yellow face, tiny ivory highlight at upper left, rich orange and dark sepia at lower right. Match the original game’s cozy hand-painted pixel RPG miniatures, textured clustered highlights, fine dark sepia stepped contours. Very bold readable at just 18 pixels. Keep the coin centered with 13 percent transparent margin on every side. No other objects, ground, shadow, glow, sparkles, letters, numbers, banners or background.

## Maplevale

Generated with the built-in image generator using both original style references. The landscape prompt for `maplevale.png` called for a full-bleed 3:2 illustrated valley with no lettering, six clearings in two columns, a snowy northern rim, mushroom woods and a crystal mine, golden maple trails and a merchant crossing, farmland and willow marshes below, plus a small compass rose. The transparent square `valley.png` prompt specified four isolated cutouts in a two-by-two grid with fine sepia contours, warm upper-left lighting and dappled highlights. The first row holds an autumn maple and a weeping willow. The second holds a timber mine entrance and striped produce stall.

Both sheets use the staged sprite exporter. The atlas backdrop stays at 1536 by 1024. The six playable `vale-*.webp` terrain canvases are separate deterministic exports from `npm run bake`, which starts a temporary local Vite server. Review the new paths against the actual exits and compare the scene captures from `atlas-preview.mjs` before recording intentional changes.

## Regional field sheets

The built-in image generator used both original references. The shared prompt requested fully isolated sprites centered inside evenly spaced square cells, transparent margins, no lettering or ground shadows, fine sepia contours, a slightly elevated three-quarter view facing left, warm upper-left light, dappled clusters and legibility at small sizes. The atlas keys in `sheets.json` preserve prompt order.

- `neighbors.png` contains meadow, woodland, market and wetland animals.
- `wildkin.png` contains additional wildlife and territorial monsters.
- `guardians.png` contains the amber-tusked boar, turtle with a miniature garden, antlered tree king and crystal titan.
- `fieldgoods.png` contains sixteen regional materials.
- `mountain.png` contains the four highland resources, regional monsters and rare sightings.
- `outfits.png` and `relics.png` contain the regional outfits and workshop illustrations.

The 1254-pixel sheets have fractional nominal quarter boundaries. The exporter rounds shared cuts to whole pixels and uses a measured top and column cuts for the last row of neighbors so the heron fits. Review the encounters with `PORT=5174 node --import tsx field-preview.mjs`.

## Calendar and lighting sheets

The built-in image generator produced [work-signs](work-signs.png) and [town-signs](town-signs.png) for activity and warning badges, [lamplight](lamplight.png) for lights, fuel and time controls, [afterdark](afterdark.png) for ten night creatures and six growth stages, and [growing](growing.png) for the remaining growth stages and clock symbols. Cell order is in [sheets.json](sheets.json).

Shared prompt summary — Match the supplied painted Amberstory references. Create separate centered cutouts on transparent square cells, with 15% clear margins. Use warm light from above left, dark sepia contours, earthy miniature forms and readable silhouettes at HUD scale. Keep creatures facing left. Omit letters, grid lines, backdrops and ground shadows. Use four rows of four sprites, except for the final two by two sheet.

## Metalworking sheets

The built-in image generator produced [metalworks](metalworks.png), [red copper](red-copper.png) and [bronze equipment](bronze-kit.png). Use the original style and equipment references, transparent backgrounds, square cells, warm upper-left light, fine dark edges and clear margins. Match the reference workbench perspective for buildings. No text, cell borders, scenery or ground shadows.

The four-by-four workshop prompt requested a hafting bench, hide frame, conical furnace and clay kiln above their improved forms. The last two rows show copper and tin deposits, ingots of copper, tin and bronze, charcoal, fire and tongs. The three-by-three copper prompt requested upright tools, a short spear, helmet, breastplate, gauntlet, leggings and a boot with reddish polished copper and leather straps. Use that sheet as an additional reference for golden bronze with teal detailing.

## Ironworking and the early village

[ironwork](ironwork.png) and [early village](early-village.png) are recolored and composed from sheets already painted for the game, not newly generated. Ironstone comes from the iron cell of `mountain.png` warmed to rust, its fragments from `afterdark.png`, the bloom from the bog iron in `fieldgoods.png` with most of its color removed, and the bar from the tin ingot in `metalworks.png` darkened. The stone anvil sets the dressed stone hammer head on the old anvil’s wooden block. The straw sheaves are three upright copies of the tied fiber from `props.png`. The original blue ore, iron anvil and hay bale files are kept and no longer shown.

## Early settlement and bronze woodworking

The image generator painted four additional sheets from the style reference and contact sheets of the existing game sprites. The originals remain intact. See `material-art.ts` for shared texture selection and `worksArt` for the installed bronze saw.

- `woodland.png` uses a four by four transparent grid. Match the existing honey light, stepped sepia outlines and camera. Show tied hide, stone edges, wood pegs, clay chimneys and unbanded wheels. Reserve the bronze blade and shavings for the last bench.
- `room-hide.png` adapts the original tent backdrop. Keep the ridge, herbs, stitches and dirt floor. Replace both lanterns with daylight filtered through hide.
- `homestead.png` uses a three by three transparent grid. Match the maple cottage with a wooden latch, hide furnishings and a rope-bound chest. Paint flint tools for activity badges.
- `timber-room.png` shows an unfurnished room with two windows, dried herbs and a clear split timber floor. The game draws placed furniture separately.

## Settlement progress

`settlements.png` is a three-column, two-row sheet of miniature HUD paintings. Reference the original style sheet and existing autumn maple, hide tent, timber cottage and hall. Keep each icon compact on a little grassy clearing with generous transparent gutters. The top row shows an open clearing, one shelter and a camp. The lower row shows a hamlet, a village and a town with a blue roof. The lower row uses the revised painting with a bundle of logs in place of a metal saw. The sheet combines the upper and lower rows of those two generated images. See [settlement selection](../settlement.ts).

## Tools inside workshop menus

The image generator painted `craft-tools.png` as a two by two transparent sheet from the style and equipment references, the bronze bench, the fiber bundle, the leatherworking frame and the stone axe. Paint a warm bronze hand saw with downward teeth, a threaded bone needle, a flax spindle and leather bellows. Use fine sepia outlines, painterly pixel clusters, upper-left light, transparent margins and no hands, frames or lettering. [Craft progress](../craft-progress.ts) animates these tools alongside the existing materials and tool sprites.

## Clubs and flails

The image generator painted `armaments.png` as a three by three transparent sheet. The style and equipment references, stone spear and hammer, and copper and bronze axes set the scale, silhouettes and palette. Paint upright rope-bound stone, hammered copper and maple-inlaid bronze clubs across the first row. Paint the corresponding flails with handles on the left across the second row and their separate round weights across the third. Use fine dark sepia edges and warm highlights. [Avatar rendering](../avatar.ts) pivots the shaft at the hand, draws a curved rope and moves the matching weight through a delayed arc. Inspect [the swing frames](../weapon-motion-preview.mjs).

## Beehive and honeycomb

`hive.png` is a generated transparent two-cell atlas. The reference montage included the original style and equipment sheets, honeybee, old jar of honey, herb and pebble. Paint a lobed wild hive hanging from a maple branch, with a dark entrance, and two stacked pieces of amber honeycomb. Use thick golden wax rims, tiny highlights, warm sepia contours and clear silhouettes at inventory scale. Keep bees separate for the approach animation. Preserve the original jar sheet. The field satchel now resolves the honey ID to the honeycomb sprite.

## Wildflower meadow and honey stores

The image generator used the style and equipment sheets, herb and honeycomb to paint [pollination.png](pollination.png). Use four columns and two rows of separate cutouts on transparent cells. Paint white clover, dandelion, daisy and pink fireweed across the first row, then lavender, a four-leaf sprout and two pale wax combs. Leave the first comb dry and fill three cells in the second with glossy amber nectar. Use a slightly elevated angle, fine sepia contours and warm upper-left highlights. Keep the two stacked pieces from [hive.png](hive.png) for a fully capped comb.

## Trail signposts

The built-in image generator painted [trail-signs.png](trail-signs.png) using the original style and equipment sheets, bench and gate. Create six separate timber signposts in three columns and two rows on transparent square cells. Paint a broad wooden board with an ivory arrow pointing right on a stout upright post, viewed slightly from above. Match the bench’s fine sepia contours, dappled grain and warm upper-left highlights. Omit lettering, ground and cast shadows. Give the top row a red leaf, autumn maple leaves and green moss. Give the bottom row cattails, stacked grey rocks and brass fittings with a red ribbon. Mirror the finished sprite for a leftward trail.

## Wildlife in motion

The built-in image generator painted [strides.png](strides.png) from a montage of the eight existing animals. Use a transparent four by four sheet of left-facing miniature animals, matching the original markings, warm dappled colors and fine outlines. In rows one and two show bluebird, owl and eagle in flight with wings raised then lowered, and a fox extending then gathering its legs. Rows three and four show a ginger kitten stepping and a squirrel, chipmunk and marmot bounding with paws extended then gathered. No shadows, scenery or captions. Use shared bottom-aligned cells. See [creature motion](../creature-motion.ts) for paired poses, pivot points and foot timing.

## Flint and sinew

The built-in image generator produced the transparent 4 × 3 sheet [flint-parts.png](flint-parts.png) using the style and equipment references, the starter axe, the woven binding and the boar. Export with the standard sprite baker. The axe compositor aligns the head and crossed lashings with the upright handle and keeps the original hand pivot.

Prompt summary — Twelve evenly spaced painted cutouts, fine stepped sepia contours, dappled light from upper left, strong small silhouettes. First row shows a charcoal flint nodule with cream chalk crust, a chipped flake, a broad right-facing flint head and coiled green plant cord. Second row shows raw tendons, pale dried sinew, coiled ivory sinew cord and a curled boar lying on its side. Final row shows the bare upright wooden handle and separate crossed lashings in sage green, ivory and golden braid. Keep each cell transparent with no lettering, ground or shadows.

## Hand tool heads

The built-in image generator used the original upright tools and flint parts to create [tool-heads.png](tool-heads.png). The prompt requested a transparent square sheet of four isolated stone pieces in the same painted style, with fine sepia outlines and light from the upper left. The first row contains an arched, double-ended pick and a blunt rectangular hammer head. The second row contains an upright chipped spear point and a rounded hammerstone. Each head fits the existing branch and lashing layers.

## Workshop components

[Workshop parts](workshop-parts.png) uses the painted stone, copper and bronze tools as references. The image generator was asked for a transparent four-by-four atlas of unhafted axe, pick, hammer and spear heads in copper and bronze, followed by a bow stave, whittled shaft, iron point, bow plate, three weights and a looped bowstring. The source was doubled using nearest-neighbor sampling before baking to retain the thin pick tips. Keep the custom cut positions in sheets.json.

## Game meat

`game-meat.png` is a single transparent square inventory sprite. Generated with the built-in image tool using the original style and equipment references. Prompt summary — A boneless, rounded triangular cut of uncooked game meat. Coral red with ivory marbling and a sepia outline, elevated view with stepped pixel clusters and warm light from the upper left. No props or background.

## Regional game

`resting-game.png` is a two-by-two sheet of resting fox, muskrat, hare and goat poses. The built-in image tool used the original style sheet and a contact sheet of existing wildlife and materials. Prompt summary — Peaceful side views with folded legs, eyes closed and chins low, matching Amberstory’s warm painted outlines. Transparent square cells, no scenery or shadows.

## Pine resin

`pine-resin.png` is a transparent two-by-two sheet generated with the built-in image tool. The original style reference and a contact sheet of the existing tree, branch, hide, fern, honeycomb, plant cord, flint and sap guided the rendering. Prompt summary — A tall forest pine with a visible trunk, irregular amber nuggets resting on a folded green leaf, deeply furrowed chestnut bark, and a cluster of congealed golden droplets. Four separate painted sprites with honey-lit highlights and stepped sepia outlines. No container.

## Hunting and field dressing

The built-in image generator produced two transparent sheets using the original style and equipment sheets, the existing buck, resting hare and meat as visual references. The first prompt requested four matching left-facing walking poses of an antlerless spotted doe, isolated bone, forked antler and feather icons, and peacefully curled woodland animals with eyes closed. The second prompt requested sleeping chipmunk, pigeon, frog, owl, eagle and rabbit in two rows. Both use warm upper-left light, fine sepia edges and transparent margins. The harvested antler uses raw-antler to preserve the earlier antler sprite.
