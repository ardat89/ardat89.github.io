# Project Note: Floppy Desk

## 1. Promise

Floppy Desk promises a tactile, deliberate way to explore my work, as if you were operating a physical machine. Visitors meet a retro terminal and three labeled floppy disks. Clicking or dragging a disk starts a short boot sequence with mechanical drive sounds and a changing screen. I chose this metaphor because I’m interested in how familiar physical actions can make a digital interface easier to understand.

## 2. Premises and Theory

I combined Agency and Temporality. Wardrip-Fruin et al. (2009) connect agency to how well the actions a system supports align with what a participant wants to do. Visitors choose which disk to insert and when to eject it. I limited the drive to one disk at a time, so changing what’s on screen takes an explicit action. The tray names the inserted disk and tells visitors how to switch.

Hallnäs and Redström’s (2001) idea of slow technology makes room for reflection. Here, the insertion animation and short CRT boot delay give visitors time to register what they did before the content appears. That pause suits the machine metaphor. The top menu offers a direct route for visitors who want to browse quickly.

## 3. Libraries and Decisions

From the Interaction Atlas’s Sound & Music cluster, I chose Howler.js to play the recorded insert, read, and eject sounds. I considered Tone.js, but the drive needed playback and looping rather than synthesis. Drive sound starts enabled and can be muted from the header. The animation and tray text also communicate the drive’s state.

## 4. What Testing Taught Me

In my own testing, an early attempt to fit each app inside the CRT cut off part of the view. I restored scrolling inside the monitor so the whole app stayed reachable. I also kept the full-size link for visitors who want more room to play.

## References

- Hallnäs, L., & Redström, J. (2001). [Slow Technology—Designing for Reflection](https://doi.org/10.1007/PL00000019). *Personal and Ubiquitous Computing*, 5(3), 201–212.
- Wardrip-Fruin, N., Mateas, M., Dow, S., & Sali, S. (2009). [Agency Reconsidered](https://doi.org/10.26503/dl.v2009i1.369). *Proceedings of DiGRA 2009*.
