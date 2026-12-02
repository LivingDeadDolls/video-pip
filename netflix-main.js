// Runs in Netflix's own page context (world: MAIN) to reach its player API.
// Receives commands from the PiP control bar (pip.js) via window.postMessage.
window.addEventListener("message", (e) => {
  if (e.source !== window || !e.data?.vpip) return;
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
