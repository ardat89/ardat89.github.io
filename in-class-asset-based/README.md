# Midnight Bandstand Cove · Asset Based

**Premise:** 01 · Agency — *Every click invites or dismisses an island resident onto the bandstand, turning a quiet cove into an ensemble you compose.*
**Course:** NMED 3203 — Interactive Media Applications (Make-Up In-Class Assignment)
**Author:** Arda Topallı

## What I made
An original interactive 3D miniature island scene built with real **Interaction Island** assets and the lab's `engine.js` procedural builder (`createParts` and `createStructures`).

I combined and transformed two place recipes (`01-bandstand.json` stripped of its original band + `hub-lighthouse.json` placed on a coastal cliff with an animated sweeping beam) and eight island character recipes + portrait PNGs (`robot` Box Bot, `owl`, `frog`, `ghost`, `catcoat`, `moon`, `ember`, `fox`) into a single musical cove:
- **Interactive Casting (Agency):** Click any 3D character on the island or their portrait card in the bottom cast dock to invite them onto the glowing bandstand. Each resident hops onto the stage, dances on beat, and layers their own Web Audio stem (bass, flute, pluck, pad, chords, bell, arpeggio, or beat) into a synchronized 108 BPM groove.
- **Role-Based Palette Switcher:** Switch between **Midnight**, **Sunset**, **90s Cream**, and **Lab Classic** to transform every recipe's color roles (`paper`, `ink`, `hot`, `cool`, `warm`, `green`, `pink`, `wood`) live.

## How to use it
- Click any 3D character on the shore/stage or tap their portrait card below to toggle them on/off stage.
- Drag to orbit around the island; scroll or pinch to zoom.
- Switch palettes at the top right, or use **Invite All** / **Clear Stage** / **Sound: ON/OFF**.

## AI note
I used Antigravity (Gemini) to help wire the lab's `createParts()` and `createStructures()` builders into a custom island scene, write the synchronized 108 BPM Web Audio stem clock, and design the role-based palette switcher. I verified that the original place recipes were genuinely transformed (stripping the default band from `01-bandstand.json` and combining it with `hub-lighthouse.json` and 8 selectable islanders rather than reusing a stock island plan) and adjusted the camera framing so both the 3D scene and cast dock stay readable inside my portfolio's CRT monitor and on mobile screens.

## Credits
- Island assets, character & place recipes, portraits, and `engine.js`: **Interactive Media Applications lab., Mert Seven, PhD**
- 3D rendering: **three.js** (MIT License, see `licenses/three-MIT.txt`)
- Typography: Space Grotesk & IBM Plex Mono (OFL licenses included in `licenses/`)
