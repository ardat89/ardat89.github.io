# Shelter Walk · Agency (Rain Room Study)

**Premise:** 01 · Agency (*"The user is not a spectator; their actions change the system. Participation can be designed."*)
**Course:** NMED 3203 — Interactive Media Applications (Make-Up In-Class Assignment)
**Author:** Arda Topallı

## What I made
An original interactive downpour study built from scratch on HTML5 Canvas + Web Audio API, directly inspired by **Random International's *Rain Room* (2012)** and **Noah Wardrip-Fruin et al.'s *Agency Reconsidered* (2009)** from the IMA Lab bibliography.

Moving across a dimly backlit rain curtain tests the core Agency question: *"What exactly can you change — and what can you not?"* The central rule `shouldPauseDrop(dropX)` in `script.js` switches between four participation rules:

1. **PACED (True Rain Room):** Overhead sensors pause the rain directly above you *only* if you move calmly — rush past `DESIGN.CALM_SPEED_LIMIT` and the sensor lags behind while the dry corridor narrows, soaking your shoulders.
2. **GENEROUS (Wide Umbrella):** An effortless, instant dry zone regardless of speed.
3. **MAGNET (Inverted):** Rain spawns *only* directly above you, turning shelter into a storm-summoning instrument.
4. **SPECTATOR (Zero Agency):** Returns `false` so the storm completely ignores you, letting you feel the absence of agency.

## How to use it
- Walk across the floor using your mouse, finger, or `←` / `→` (`A` / `D`) keys.
- Press `Space` (or click the top pills) to switch between all 4 Agency rules.
- Open the **CODE** tab to adjust `AGENCY_MODE`, `SHELTER_RADIUS`, `SENSOR_LAG`, and `CALM_SPEED_LIMIT` live.
- Open the **DIAGRAM** tab to view the `INPUT → RULE → RESPONSE` diagram.

## AI note
I used Antigravity (Gemini) to help build the raindrop particle simulation, sensor-lag math, synthesized ambient rain audio, and live `CODE` / `DIAGRAM` views. After testing four Agency prototypes (Shadow Theatre, Signal Switchboard, Crowd Flow, and Shelter Walk), I rejected the Shadow Theatre and Switchboard versions and promoted **Shelter Walk** as my official Agency assignment because it directly answers the course's *Rain Room* prompt and feels distinct from my music apps.

## Credits
- Course premise, *Rain Room* reference, and lab framework: **Interactive Media Applications lab., Mert Seven, PhD**
- Audio synthesis: native Web Audio API (filtered procedural rain noise)
- Typography: Space Grotesk / system monospace
