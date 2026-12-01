# Replaceable art manifest

The vertical slice generates placeholder geometry and procedural textures. Replace these paths when final art is ready:

- **Town & characters**: `town-snow.png`, `tree.png`, `string-lights.png`, `cottage.png`, `market.png`, `sindhu.png`, `sindhu-blink.png`, `sindhu-happy.png`, `sindhu-hopeful.png`, `sindhu-surprised.png`, `sindhu-worried.png`, `sindhu-waving.png`, `sindhu-working.png`, `sindhu-collapsed.png`, `shopkeeper.png` (and expressions: `warm-smile`, `concerned`, `gentle`, `delighted`), `arthur.png` (and expressions: `sad`, `hopeful`, `teary`, `grateful`, `happy`), `star.png`, `mug.png`, and `bgm.ogg`.
- **Sindhu's Kitchen (`src/assets/manifest.ts`)**: `kitchen-planks.png`, `kitchen-plaster.png`, `kitchen-wainscot.png`, `kitchen-stone.png`, `kitchen-rug.png`, `kitchen-table-rug.png`, `kitchen-frost-window.png`, `kitchen-copper.png`, `kitchen-ceramic-star.png`, `kitchen-ceramic-plain.png`, `kitchen-cocoa-jar.png`, `kitchen-herbs.png`, `kitchen-bread.png`, `kitchen-cloth.png`, `kitchen-painting.png`, `kitchen-clock.png`, `kitchen-towel.png`, and `kitchen-note.png`.
- **Market Cutscene Props (`src/assets/manifest.ts`)**: `prop-soup.png`, `prop-basket.png`, `prop-bundle.png`, and `prop-suitcase.png` (plus reused `kitchen-bread.png` & `kitchen-cloth.png`).

All kitchen and market prop manifest textures are configured for nearest-neighbour filtering (`THREE.NearestFilter`) and no mipmaps so final pixel/hand-painted textures can drop in directly.
