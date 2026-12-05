// Netflix: auto-press Skip Intro / Skip Recap / Next Episode / Continue Watching, and wire PiP's next button.
// The player may have been moved into the Document PiP window (pip.js), so look there too.
const docs = () => [document, window.documentPictureInPicture?.window?.document].filter(Boolean);
const q = (sel) => docs().map((d) => d.querySelector(sel)).find(Boolean);
const NEXT_SEAMLESS = '[data-uia="next-episode-seamless-button"]'; // shown during end credits
const NEXT_CONTROL = '[data-uia="control-next"]'; // control bar; only in the DOM while the bar is shown
const SKIP = '[data-uia="player-skip-intro"], [data-uia="player-skip-recap"]';
const STILL_WATCHING = '[data-uia="interrupt-autoplay-continue"]';
const CONTINUE_LABELS = ["視聴を続ける", "Continue Watching", "Continue Playing"];

// "視聴を続ける" screen: match by label as well, since its data-uia is not known for every variant.
function findContinue() {
  return (
    q(STILL_WATCHING) ??
    docs()
      .flatMap((d) => [...d.querySelectorAll("button")])
      .find((b) => CONTINUE_LABELS.includes(b.textContent.trim()))
  );
}

// Netflix only reacts to clicks inside its own page. A button that was moved into the PiP window
// is pressed by calling Netflix's click handler from the page context (netflix-main.js).
function press(el) {
  if (!el) return;
  if (el.ownerDocument === document) return el.click();
  el.setAttribute("data-vpip-press", "");
  window.postMessage({ vpip: "press" }, location.origin);
}

function nextEpisode() {
  const btn = q(NEXT_SEAMLESS) ?? q(NEXT_CONTROL);
  if (btn) return press(btn);
  // Wake the hidden control bar, then press its next button.
  document.querySelector(".watch-video")?.dispatchEvent(new MouseEvent("mousemove", { bubbles: true }));
  setTimeout(() => press(q(NEXT_CONTROL)), 300);
}

// Toggled from the popup (popup.js).
const settings = { skipIntro: true, autoNext: true };
chrome.storage.local.get(settings, (v) => Object.assign(settings, v));
chrome.storage.onChanged.addListener((c) => {
  for (const key in c) settings[key] = c[key].newValue;
});

function tick() {
  if (settings.skipIntro) press(q(SKIP));
  if (settings.autoNext) press(q(NEXT_SEAMLESS) ?? findContinue());
  try {
    // Netflix may overwrite this, so it is re-applied every tick.
    navigator.mediaSession.setActionHandler("nexttrack", nextEpisode);
  } catch {
    // action not supported by this browser
  }
}

setInterval(tick, 1000);
