# Floppy Desk · Personal Interactive Portfolio

**Arda Topallı** · NMED 3203 — Interactive Media Applications · Assignment 2

[Visit Arda’s Archive](https://ardat89.github.io/)

## Overview

I built Floppy Desk around the computers I like: beige plastic cases, labeled 3.5-inch disks, and a CRT that takes a moment to respond. Click, drag, or use the keyboard to load a disk. The header also links directly to Projects, About, Contact, and Credits.

## Interaction promise

Because of Agency, visitors choose which disk to insert and when to eject it. Because of Temporality, the drive light, recorded sounds, and staged boot sequence give that choice a rhythm. I wanted browsing my work to feel like operating an old machine.

## Design premises

- **01 · Agency.** The drive holds one disk. Visitors explicitly eject it before choosing another, and the tray identifies the disk currently in use.
- **04 · Temporality.** Insertion, reading, and displaying content happen in sequence. Visitors can also use the menu to reach the same material immediately.

[Project note and course readings](./PROJECT-NOTE.md)

## Library selection

I chose Howler.js from the Interaction Atlas **Sound & Music** cluster to play recorded insert and eject cues and loop the drive-reading sound. The header toggle mutes the drive. I considered Tone.js, but this desk only needs recorded playback and looping, so I had no use for its synthesis tools.

## Projects

| Project | What to try |
| --- | --- |
| [Chrono Labyrinth](./chrono-labyrinth/) · Assignment 1 | Navigate a maze whose routes change with time. |
| [Gift Bench](./gift-bench/) | Offer gifts and see how earlier exchanges shape later responses. |
| [Music Recommender](./music-recommender/) | Change your activity and mood to explore listening suggestions. |
| [Music Sequencer](./music-sequencer/) | Build a melody on a 16-step grid and compare feedback modes. |

## Site structure

The home page (`index.html`) contains the interactive desk. Projects, About, Contact, and Credits each have their own HTML page. The pages share `portfolio.css`. The disk mappings, boot timing, and audio settings are at the top of `app.js`. Drive recordings are in `audio/`, project thumbnails are in `project-previews/`, and each project folder contains its own README.

## Credits and AI use

- Course framework and lab experiments by Mert Seven, PhD. [Interactive Media Applications Lab](https://mertseven.com/ima/lab/index.html) · [Interaction Atlas](https://mertseven.com/ima/map.html) · [Course Bibliography](https://mertseven.com/ima/lab/bibliography.html)
- Drive audio uses the supplied recordings *Disk Insert*, *Disk Eject*, and *Reading Floppy Disc 1 SOUND Effect*. Playback uses [Howler.js](https://howlerjs.com/).
- Typography uses Space Grotesk and Caveat via Google Fonts.
- I used ChatGPT to help implement and revise the portfolio. When an AI-assisted change scaled the embedded apps to fit the CRT, part of the maze became unreachable. I asked to revert that change and kept scrolling and the full-size link.

## Contact

[24040004027@stu.yasar.edu.tr](mailto:24040004027@stu.yasar.edu.tr) · [GitHub profile](https://github.com/ardat89)
