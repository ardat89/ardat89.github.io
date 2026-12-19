// Floppy Desk controller.
// Owns the drive state, CRT content and sounds. Two views can drive it:
//   • the 3D desk (desk3d.js, three.js), loaded when WebGL is available
//   • the original 2D CSS desk, used as a fallback
"use strict";

const CONFIG = {
  insertionMs: 390,
  bootMs: 1110 /* 390 ms insertion + 1110 ms boot = 1.5 seconds */,
  travelScale: 1,
  volume: 0.24,
  rate: 1,
  readLoop: { src: "./audio/floppy-read.mp3", volume: 0.20 },
  disks: {
    about: { title: "About", boot: "Reading profile…" },
    projects: { title: "Project library", boot: "Building project index…" },
    contact: { title: "Contact", boot: "Reading address book…" }
  },
  cues: { insert: "./audio/disk-insert.mp3", eject: "./audio/disk-eject.mp3" }
};

const root = document.documentElement;
const screen = document.querySelector("#screen");
const status = document.querySelector("#status");
const drive = document.querySelector("#drive");
const slot = document.querySelector("#slot");
const eject = document.querySelector("#eject");
const diskHelp = document.querySelector("#disk-help");
const sound = document.querySelector("#sound");
const disks = [...document.querySelectorAll("button[data-section]")];
const projects = document.querySelector("#project-catalog").content.querySelectorAll("[data-project]");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const sounds = new Map();
let readLoop;
let readLoopId;
let activeDisk = null;
let draggedDisk = null;
let animation = null;
let bootTimer;
let loadToken = 0;
/** @type {null | {insertDisk(section:string):Promise<void>, ejectDisk(section:string):void, setDriveState(state:string):void}} */
let view = null;

function textElement(tag, text) {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
}

function makeButton(label, action) {
  const button = textElement("button", label);
  button.type = "button";
  button.className = "terminal-button";
  button.addEventListener("click", action);
  return button;
}

function renderScreen(...children) {
  screen.classList.remove("playing");
  screen.replaceChildren(...children);
  screen.scrollTop = 0;
}

function setDriveState(state) {
  drive.dataset.state = state;
  screen.dataset.state = state;
  view?.setDriveState(state);
}

function showLibrary(previousCard) {
  const list = document.createElement("div");
  list.className = "library";
  let focusTarget = screen;

  for (const card of projects) {
    const title = card.querySelector("h3").textContent;
    const item = document.createElement("article");
    item.className = "library-item";
    const copy = card.querySelector(".project-copy").cloneNode(true);
    copy.className = "";
    const fullSize = copy.querySelector("a");
    const actions = document.createElement("div");
    actions.className = "actions";
    const play = makeButton("Play on CRT", () => launchProject(card, title, fullSize));
    play.setAttribute("aria-label", `Play ${title} on CRT`);
    actions.append(play, fullSize);
    copy.append(actions);
    item.append(card.querySelector("img").cloneNode(true), copy);
    list.append(item);
    if (card === previousCard) focusTarget = play;
  }

  renderScreen(textElement("h2", "Project library"), list);
  if (previousCard) focusTarget.focus({ preventScroll: true });
}

function launchProject(card, title, fullSize) {
  const bar = document.createElement("div");
  bar.className = "player-bar actions";
  const back = makeButton("Back to library", () => showLibrary(card));
  bar.append(back, fullSize.cloneNode(true));

  const frame = document.createElement("iframe");
  frame.title = title;
  frame.src = fullSize.href;
  renderScreen(bar, frame);
  screen.classList.add("playing");
  back.focus({ preventScroll: true });
}

function createSound(src, { loop = false, volume, rate = 1, html5 = true, onError }) {
  if (location.protocol !== "file:" && typeof window.Howl === "function") {
    return new window.Howl({
      src: [src], loop, volume, rate, html5,
      onloaderror: onError, onplayerror: onError
    });
  }

  const player = new Audio(src);
  player.loop = loop;
  player.volume = volume;
  player.playbackRate = rate;
  let request = 0;

  return {
    play() {
      const current = ++request;
      player.play().catch(() => {
        if (current === request) onError();
      });
      return current;
    },
    stop() {
      request++;
      player.pause();
      player.currentTime = 0;
    }
  };
}

function stopSounds() {
  for (const cue of sounds.values()) cue.stop();
}

function syncReadLoop() {
  if (!activeDisk || sound.getAttribute("aria-pressed") !== "true") {
    if (readLoopId !== undefined) {
      readLoop.stop(readLoopId);
      readLoopId = undefined;
    }
    return;
  }

  readLoop ??= createSound(CONFIG.readLoop.src, {
    loop: true, volume: CONFIG.readLoop.volume, onError: disableSound
  });
  if (readLoopId === undefined) readLoopId = readLoop.play();
}

function disableSound() {
  sound.setAttribute("aria-pressed", "false");
  stopSounds();
  syncReadLoop();
  view?.setSoundEnabled?.(false);
}

function playCue(name) {
  if (sound.getAttribute("aria-pressed") !== "true") return;
  stopSounds();
  if (!sounds.has(name)) {
    sounds.set(name, createSound(CONFIG.cues[name], {
      volume: CONFIG.volume, rate: CONFIG.rate, onError: disableSound
    }));
  }
  sounds.get(name).play();
}

function setDisk(button) {
  activeDisk = button;
  for (const disk of disks) {
    disk.setAttribute("aria-pressed", String(disk === button));
    disk.disabled = Boolean(button);
    disk.draggable = !button && !view;
  }
  eject.disabled = !button;
  diskHelp.textContent = button
    ? `${button.textContent} is in the drive. Eject it to change disks.`
    : view
      ? "Drag a floppy into the drive, or click one to load it."
      : "Click or Drag a disk to load it.";
}

function cancelLoading() {
  loadToken++;
  clearTimeout(bootTimer);
  animation?.cancel();
  animation = null;
}

function finishLoading(section) {
  const { title } = CONFIG.disks[section];
  setDriveState("ready");
  if (section === "projects") {
    showLibrary();
  } else {
    const template = document.getElementById(`${section}-content`);
    renderScreen(textElement("h2", title), template.content.cloneNode(true));
  }
  status.textContent = `${title} loaded on the CRT.`;
}

function animateDisk(button, onFinish) {
  const from = button.getBoundingClientRect();
  const to = slot.getBoundingClientRect();
  const copy = document.createElement("div");
  copy.append(button.querySelector(".disk-label").cloneNode(true));
  copy.className = "disk flight";
  copy.dataset.section = button.dataset.section;
  copy.setAttribute("aria-hidden", "true");
  Object.assign(copy.style, {
    top: `${from.top}px`, left: `${from.left}px`, width: `${from.width}px`, height: `${from.height}px`
  });
  document.body.append(copy);
  const dx = (to.left + (to.width - from.width) / 2 - from.left) * CONFIG.travelScale;
  const dy = (to.top + (to.height - from.height) / 2 - from.top) * CONFIG.travelScale;
  const flight = copy.animate([
    { transform: "none", opacity: 1 },
    { transform: `translate(${dx}px, ${dy}px) scale(.3, .12)`, opacity: 0 }
  ], { duration: CONFIG.insertionMs, easing: "ease-in-out" });
  flight.oncancel = () => copy.remove();
  flight.onfinish = () => {
    copy.remove();
    if (animation !== flight) return;
    animation = null;
    onFinish();
  };
  return flight;
}

function insert(button) {
  if (activeDisk) return;
  setDisk(button);
  eject.focus({ preventScroll: true });
  renderScreen();
  setDriveState("loading");
  status.textContent = `Loading ${button.textContent}.`;
  const section = button.dataset.section;
  const token = ++loadToken;
  playCue("insert");
  syncReadLoop();

  const boot = () => {
    if (token !== loadToken) return;
    if (reducedMotion.matches) {
      finishLoading(section);
      return;
    }
    renderScreen(textElement("p", CONFIG.disks[section].boot));
    bootTimer = setTimeout(() => finishLoading(section), CONFIG.bootMs);
  };

  if (view) {
    view.insertDisk(section).then(boot);
    return;
  }
  if (reducedMotion.matches || typeof button.animate !== "function") {
    finishLoading(section);
    return;
  }
  animation = animateDisk(button, boot);
}

function ejectDisk() {
  if (!activeDisk) return;
  cancelLoading();
  renderScreen();
  const returnedDisk = activeDisk;
  setDisk(null);
  if (!view) returnedDisk.focus({ preventScroll: true });
  syncReadLoop();
  setDriveState("empty");
  view?.ejectDisk(returnedDisk.dataset.section);
  status.textContent = "Disk ejected.";
  playCue("eject");
}

/* ---------- 2D view wiring (also used for keyboard/HUD buttons in 3D) ---------- */

for (const button of disks) {
  button.disabled = false;
  button.draggable = true;
  button.addEventListener("click", () => insert(button));
  button.addEventListener("dragstart", event => {
    if (activeDisk || view) {
      event.preventDefault();
      return;
    }
    draggedDisk = button;
    event.dataTransfer.setData("text/plain", button.dataset.section);
    event.dataTransfer.effectAllowed = "move";
  });
  button.addEventListener("dragend", () => { draggedDisk = null; });
}
drive.addEventListener("dragover", event => {
  if (!activeDisk && draggedDisk) event.preventDefault();
});
drive.addEventListener("drop", event => {
  if (activeDisk || !draggedDisk) return;
  event.preventDefault();
  insert(draggedDisk);
  draggedDisk = null;
});
eject.addEventListener("click", ejectDisk);
reducedMotion.addEventListener("change", event => {
  if (event.matches && drive.dataset.state === "loading" && !view) {
    cancelLoading();
    finishLoading(activeDisk.dataset.section);
  }
});
if (typeof window.Howl === "function" || typeof Audio === "function") {
  sound.hidden = false;
  sound.addEventListener("click", () => {
    if (sound.getAttribute("aria-pressed") === "true") {
      disableSound();
    } else {
      sound.setAttribute("aria-pressed", "true");
      syncReadLoop();
      view?.setSoundEnabled?.(true);
    }
  });
}
setDriveState("empty");

/* ---------- 3D view ---------- */

function webglAvailable() {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2"));
  } catch {
    return false;
  }
}

async function start3D() {
  const stage = document.querySelector("#stage3d");
  if (!stage || !webglAvailable() || new URLSearchParams(location.search).has("2d")) {
    root.classList.remove("js-3d");
    return;
  }
  try {
    const { createBedroom3D } = await import("./bedroom3d.js");
    view = await createBedroom3D({
      stage,
      screen,
      reducedMotion,
      onInsert(section) {
        const button = disks.find(disk => disk.dataset.section === section);
        if (button) insert(button);
      },
      onEject: ejectDisk,
      isBusy: () => Boolean(activeDisk)
    });
    root.classList.add("has-3d");
    // Move the eject button next to the disk chips so keyboard users keep it.
    document.querySelector(".tray").append(eject);
    setDisk(activeDisk);
    view.setDriveState(drive.dataset.state);
    view.setSoundEnabled?.(sound.getAttribute("aria-pressed") === "true");
  } catch (error) {
    console.warn("3D bedroom unavailable, using the 2D desk.", error);
    view = null;
    root.classList.remove("has-3d");
  } finally {
    root.classList.remove("js-3d");
  }
}

start3D();
