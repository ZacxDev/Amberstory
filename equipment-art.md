# Equipment artwork

Generated using the built-in imagegen tool. These transparent WebP files live under `public/art/`. The original head and clothing sheets supplied the visual references. The game uses the atlas coordinates in `avatar.ts`.

## avatar-bare.webp

Edit this transparent 3 column by 4 row sprite atlas. Remove ONLY the cream beanies on all 12 heads. Replace each hat with the natural top of the chestnut hair. Keep original positions, ORIGINAL faces, eyes, proportions, directions, sizes, curls, ponytail and hairstyles, and the exact warm, shaded pixel-art treatment. First row windswept, second bob, third ponytail, fourth curly. Each row front view, profile facing left, rear view. Full heads only. No hats or accessories, no new objects, transparent background.

## avatar-hats.webp

Create one transparent square game sprite atlas of separate clothing pieces for these same little heroes, matching the exact cozy shaded brown outlined pixel style of the reference sheets. Strictly 4 rows by 3 equal columns. Each sprite completely separate with generous transparent spacing. NO heads, hair, faces, people, labels or shadows. First three rows are HATS ONLY, to overlay on a head. Each row shows the exact same hat in 3 views: front, side profile facing LEFT, back. Row 1: forest green floppy beret with a brown band. Row 2: straw sun hat with a shallow brim and coral ribbon. Row 3: soft sky blue sailor cap with a navy band. No pins or feathers. Hats are wide and shallow. Last row: 3 individual plain ivory cloth tunics, front view, left profile, and back view. Sleeveless linen tunic only for a base clothing layer, without arms, legs or head. No hood, armor or belt. Transparent background.

## avatar-base.webp

Create a transparent equipment atlas for the same pixel art RPG style as this clothing reference. One single row of THREE separate fully clothed clothing sprites on transparency: on left a single detached ivory undershirt sleeve hanging straight down, from rounded shoulder to tiny clenched peach hand, no glove. In center one detached leg in plain light grey linen trousers with an ivory sock instead of a boot, from hip to toe pointing left, no shoe. On right one separate ivory knit beanie cap, matching reference 2, from the front, no face or hair. Warm, softly textured shaded fabric with dark brown outlines. Only three separate sprites, evenly spaced. No labels, no shadows, no heads or bodies. Landscape wide image.

## Wearable layers

[Wearable art](wearable-art.ts) uses the articulated avatar clothing sheets for six regional sets, Wildwood, copper and bronze. Reuse the painted folds and light of the matching view and map the material palette onto that garment. Shape the collar shadow, plate trim, sleeve and overlapping cuff around the moving joints. Helmets and hoods use their own front, side and back shapes. The hood lining sits behind the head and its opening frames the hair and face. Keep the inventory illustrations separate from these body layers. [Details](worn-detail.ts) add a leather quiver, socket facets and wear marks. The gallery uses the actual avatar renderer. Run `node wardrobe-gallery.mjs` and inspect the resulting outfit, hairstyle fit and individual item sheets together when changing the rig. No new baked image or approval hash is needed for these runtime layers.
