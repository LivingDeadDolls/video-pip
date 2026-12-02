// Netflix: auto-press Skip Intro / Skip Recap / Next Episode, and wire PiP's next button.
// The player may have been moved into the Document PiP window (pip.js), so look there too.
const q = (sel) =>
  document.querySelector(sel) ?? window.documentPictureInPicture?.window?.document.querySelector(sel);
const NEXT_SEAMLESS = '[data-uia="next-episode-seamless-button"]'; // shown during end credits
const NEXT_CONTROL = '[data-uia="control-next"]'; // control bar; only in the DOM while the bar is shown
const SKIP = '[data-uia="player-skip-intro"], [data-uia="player-skip-recap"]';

function nextEpisode() {
  const btn = q(NEXT_SEAMLESS) ?? q(NEXT_CONTROL);
  if (btn) return btn.click();
  // Wake the hidden control bar, then press its next button.
  q(".watch-video")?.dispatchEvent(new MouseEvent("mousemove", { bubbles: true }));
  setTimeout(() => q(NEXT_CONTROL)?.click(), 300);
}

// Toggled from the toolbar icon's right-click menu (background.js).
const settings = { skipIntro: true, autoNext: true };
chrome.storage.local.get(settings, (v) => Object.assign(settings, v));
chrome.storage.onChanged.addListener((c) => {
  for (const key in c) settings[key] = c[key].newValue;
});

function tick() {
  if (settings.skipIntro) q(SKIP)?.click();
  if (settings.autoNext) q(NEXT_SEAMLESS)?.click();
  try {
    // Netflix may overwrite this, so it is re-applied every tick.
    navigator.mediaSession.setActionHandler("nexttrack", nextEpisode);
  } catch {
    // action not supported by this browser
  }
}

setInterval(tick, 1000);
