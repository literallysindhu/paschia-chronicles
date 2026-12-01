# A Christmas Story

A first-person 3D winter story built with Three.js, TypeScript, and Vite, set in the snow-covered village of **Paschia** and neighboring **Pinewhistle Wood**.

---

## Get Started

```bash
npm install
npm run dev
```

To type-check and build for production:

```bash
npm run build
npm run preview
```

---

## Controls

| Input | Action |
| --- | --- |
| `W` `A` `S` `D` | Move |
| `Shift` (hold) | Sprint |
| `Space` | Jump |
| Mouse | Look around (click canvas to lock pointer) |
| `E` | Interact, read signs/wishes, advance dialogue (hold `E` to skip cutscenes, gather forest ingredients, or stir/scoop in the kitchen) |
| `1` - `3` / Click | Pick dialogue options during choice conversations |
| `B` | Open / close the 2-page **Recipe Book** (once received) |
| `Tab` | **Look-Around Assist** inside Rashia's Kitchen (highlights & labels cooking stations) |
| `M` | Toggle the  full-screen Paschia, Pinewhistle Wood, Cottage, or Rashia's House map |
| `P` | Open / close the **Save Directory** (named saves, checkpoints, JSON export/import) |
| `Esc` | Close open modals or release pointer lock |

---

## Features

- **Cinematic Title Screen**: Layered winter night sky over Paschia with parallax village, glowing Hero Tree, falling snow, keyboard & mouse navigation, parchment About modals, carol-style music-box theme with remembered mute/volume control, and a **Continue** button when a save exists.
- **Save Directory (`P`)**: Create named saves at any time during exploration, load automatic story checkpoints (`"stolen christmas"`, `"checkpoint: soup-conversation"`, `"checkpoint: soup-delivered"`), and export/import `.paschia-save.json` files.
- **Golden `"A Bowl for Rashia"` Preloader**: Pre-warms kitchen textures, shaders, and animations when entering Rashia's House for smooth gameplay and cutscenes.

---

## Story & Quest Overview

### Phase 1
Narration -> Town Entrance -> Sindhu's Cottage -> Market Cutscene (Arthur & Shopkeeper) -> Ingredient Delivery -> Star Theft (world drains to cold/dull) -> Empty Kitchen & Collapsed Sindhu -> Flee -> `"stolen christmas"` Save Milestone.

### Phase 2: "A Bowl for Rashia" & "Ingredients from the Wood"
1. **The Cold Morning & Murph**: Resumes outside Sindhu's Cottage where Phase 1 ended. Magical fox companion **Murph** appears (pettable with `E`) and guides the Grinch to **Rashia's House**.
2. **Market Conversation & Recipe Book**: Speaking with the Shopkeeper opens a 3-beat dialogue choice sequence leading to the first spark of returning colour and the 2-page **Recipe Book** (`B`).
3. **Pinewhistle Wood**: Seamless winter forest north of the market with 8 scenic stops and 5 winter soup ingredients (Winter Thyme, Golden Carrots, Frost Leeks, Winter Potatoes, Hearthcap Mushrooms).
4. **Cooking in Rashia's Kitchen**: 9-step tactile cooking sequence (light wood stove, crack ice & ladle water into the red enamel stockpot, chop vegetables on the walnut board, crush thyme, add bowls, stir, simmer, experience the 3D memory flashback, and serve Rashia at her bedside) culminating in the town colour wave and the Hero Tree wish-fall ending beat.
 
