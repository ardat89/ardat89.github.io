# Signal Pond · Reciprocity

**Premise:** 02 · Reciprocity (*"Every action expects a response. Design the dialogue, not the message."*)
**Course:** NMED 3203 — Interactive Media Applications (Make-Up In-Class Assignment)
**Author:** Arda Topallı

## What I made
An original interactive bioluminescent pond built from scratch with HTML5 Canvas and the Web Audio API. Sixteen listening pond spirits watch your lantern ripple and respond through a five-state turn-taking dialogue (`AWAY`, `CURIOUS`, `BORED`, `STARTLED`, and **`ANGRY`**):

- **Gentle movement → `CURIOUS`:** Spirits turn their glowing eyes toward you, drift closer, and play soft harmonic chimes.
- **Holding still > `DESIGN.PATIENCE_MS` → `BORED`:** Spirits dim to sleepy indigo, half-close their eyes, drift backward, and ask *"still there?"*.
- **Single click / tap → `STARTLED`:** Nearby spirits dash away and deliberately look *away* from you with a water-drop pop.
- **New response state — `ANGRY`:**
  - **Entry rule:** Double-clicking (or rapid tapping within `520 ms`) near spirits, or clicking an already startled spirit.
  - **Visible behaviour:** Spirits swell spiky crimson halos, shake defensively while staring at you, flash `grr!`, and emit a low growling buzz.
  - **Possible next turn (Repair):** Pull your lantern back and stay gentle/calm for `DESIGN.CALM_REPAIR_MS` (visible via a cyan progress arc around each angry spirit) — they cool down and return to `CURIOUS` (*"forgiven"*).

## How to use it
- Move your mouse or drag a finger gently across the pond.
- Hold still to trigger boredom; click once to startle; double-click to provoke the **ANGRY** state; then step back to repair trust.
- Open the **CODE** tab to tune `PATIENCE_MS`, `SHOCK_RADIUS`, `CALM_REPAIR_MS`, and `FOLLOW_SPEED` live.
- Open the **DIAGRAM** tab to view the state & turn-taking diagram.

## AI note
I used Antigravity (Gemini) to help build the canvas particle physics, eye-tracking renderer, and Web Audio cues. When the first proposal suggested only editing the starter Eye Field script, I rejected that and asked for a brand-new standalone interactive pond app from scratch that still fulfills the exact Reciprocity deliverable (new response state with entry rule, visible behaviour, and repair turn).

## Credits
- Course premise and lab framework: **Interactive Media Applications lab., Mert Seven, PhD**
- Audio synthesis: native Web Audio API
- Typography: Space Grotesk / system monospace
