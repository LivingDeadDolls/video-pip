// Adds a PiP button left of the player's fullscreen button.
// The fullscreen button is cloned so the new one gets the player's own size/spacing/hover styles.
// cloneNode copies no event listeners, so the clone does not trigger fullscreen.
const PLAYERS = [
  // Netflix: each button sits in its own wrapper div, so clone the wrapper.
  { fullscreen: '[data-uia^="control-fullscreen"]', cloneParent: true },
  { fullscreen: ".ytp-fullscreen-button", cloneParent: false },
];

const PIP_ICON =
  '<path fill="currentColor" d="M19 11h-8v6h8v-6zm4 8V4.98C23 3.88 22.1 3 21 3H3c-1.1 0-2 .88-2 1.98V19c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2zm-2 .02H3V4.97h18v14.05z"/>';

function addButton() {
  if (document.querySelector("[data-pip-ext]")) return;
  for (const p of PLAYERS) {
    const fs = document.querySelector(p.fullscreen);
    if (!fs) continue;
    const original = p.cloneParent ? fs.parentElement : fs;
    const clone = original.cloneNode(true);
    const btn = clone.matches("button") ? clone : clone.querySelector("button") ?? clone;
    clone.setAttribute("data-pip-ext", "");
    btn.removeAttribute("data-uia");
    btn.removeAttribute("data-title-no-tooltip");
    btn.removeAttribute("data-tooltip-title");
    btn.setAttribute("aria-label", "小窓で再生");
    btn.title = "小窓で再生";
    const svg = btn.querySelector("svg");
    if (svg) {
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.innerHTML = PIP_ICON;
    }
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation(); // keep the player from treating it as a click on the video
      togglePip();
    });
    original.before(clone);
    return;
  }
}

// Both players re-render their control bars, so re-add whenever the DOM changes.
new MutationObserver(addButton).observe(document.documentElement, { childList: true, subtree: true });
addButton();
