# Amber pond

Original launcher artwork for Amberstory. Generated with the built-in image tool using the game’s style and equipment sheets as visual references. The brief was a single amber maple leaf with a dew bead, quiet teal pond ripples and warm dappled sunlight, recognizable at small sizes without lettering. Keep the full canvas so the leaf fits inside a circular launcher mask.

Export the 192 and 512 pixel versions with ImageMagick using `magick branding/amber-pond.png -resize 512x512 -strip -depth 8 PNG24:offline/icon-512.png` and the corresponding 192 size. The same opaque 512 image is safe for maskable use. Copy it to offline/maskable.png. The release script hashes each icon and links the browser and installed app to these files.
