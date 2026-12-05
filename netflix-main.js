// Runs in Netflix's own page context (world: MAIN) to reach its player API.
// Receives commands from the PiP control bar (pip.js) via window.postMessage.
window.addEventListener("message", (e) => {
  if (e.source !== window || !e.data?.vpip) return;
  if (e.data.vpip === "press") return pressInPip();
  const vp = window.netflix?.appContext?.state?.playerApp?.getAPI?.().videoPlayer;
  const ids = vp?.getAllPlayerSessionIds() ?? [];
  // Billboard trailers also have sessions; the episode's id starts with "watch".
  const player = vp?.getVideoPlayerBySessionId(ids.find((id) => id.startsWith("watch")) ?? ids.at(-1));
  if (!player) return;
  const { vpip: cmd, value } = e.data;
  if (cmd === "play") player.play();
  if (cmd === "pause") player.pause();
  if (cmd === "volume") player.setVolume?.(value);
  if (cmd === "muted") player.setMuted?.(value);
  if (cmd === "seekBy") player.seek(player.getCurrentTime() + value);
  if (cmd === "seekTo") player.seek(value);
});

// Clicks inside the PiP window never reach Netflix's (React) event listener in the main page,
// so call the button's React onClick directly. React props are only visible from this world.
function pressInPip() {
  const el = window.documentPictureInPicture?.window?.document.querySelector("[data-vpip-press]");
  if (!el) return;
  el.removeAttribute("data-vpip-press");
  const key = Object.keys(el).find((k) => k.startsWith("__reactProps"));
  el[key]?.onClick?.({
    type: "click",
    target: el,
    currentTarget: el,
    nativeEvent: new MouseEvent("click"),
    preventDefault() {},
    stopPropagation() {},
    isPropagationStopped: () => false,
    isDefaultPrevented: () => false,
    persist() {},
  });
}
