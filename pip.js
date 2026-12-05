// Shared by the popup / shortcut (background.js, re-injected each time) and the in-player button.
// Function declarations only: re-injecting a top-level const would throw.
// Both kinds of PiP window are always-on-top by themselves.
async function togglePip() {
  if (window.documentPictureInPicture?.window) return documentPictureInPicture.window.close();
  if (document.pictureInPictureElement) return document.exitPictureInPicture();

  // Netflix's "Play" screen (autoplay was blocked): nothing is loaded yet, so press it.
  findBlockedPlay()?.click();

  const video = pickVideo();
  // Netflix: always the subtitle-capable PiP, opened right away while the user's click still counts.
  // If the player isn't ready yet, the window starts empty and pulls the video in once it plays.
  if (location.hostname.endsWith("netflix.com") && window.documentPictureInPicture) {
    return openWithSubtitles(video);
  }
  if (!video) return;

  video.removeAttribute("disablePictureInPicture"); // Netflix blocks PiP with this
  await video.requestPictureInPicture();
}

// The biggest loaded video (skips ad previews / thumbnails), or undefined.
function pickVideo() {
  const videos = [...document.querySelectorAll("video")].filter((v) => v.readyState > 0);
  return videos.length
    ? videos.reduce((a, b) => (a.clientWidth * a.clientHeight >= b.clientWidth * b.clientHeight ? a : b))
    : undefined;
}

// Netflix's big "Play" button shown when the browser blocked autoplay (it stays in the main page).
function findBlockedPlay() {
  return document.querySelector('[data-uia="player-blocked-play"], .watch-video button[aria-label="Play"]');
}

// The smallest element holding both the video and Netflix's subtitles, or null.
function findPlayerBox(video) {
  const subs = document.querySelector(".player-timedtext");
  let box = video.parentElement;
  while (box && subs && !box.contains(subs)) box = box.parentElement;
  return subs ? box : null;
}

// Netflix draws subtitles as page elements, not into the video, so plain video PiP cannot show them.
// Move the player box (video + subtitles) into a Document PiP window. video may be undefined.
async function openWithSubtitles(video) {
  const ratio = video?.videoWidth && video.videoHeight ? video.videoHeight / video.videoWidth : 9 / 16;
  const pip = await documentPictureInPicture.requestWindow({ width: 640, height: Math.round(640 * ratio) });

  // Copy the page's styles so the subtitles keep Netflix's own look.
  for (const sheet of document.styleSheets) {
    try {
      const style = pip.document.createElement("style");
      style.textContent = [...sheet.cssRules].map((r) => r.cssText).join("\n");
      pip.document.head.append(style);
    } catch {
      if (!sheet.href) continue; // cross-origin sheet: link it instead
      const link = pip.document.createElement("link");
      link.rel = "stylesheet";
      link.href = sheet.href;
      pip.document.head.append(link);
    }
  }
  // Fit the player to the window. Netflix keeps laying out subtitles (size, position, width) for the
  // main browser window, so drop all of that and size everything from the PiP window instead.
  // Colors, font and outline stay Netflix's. Rules beat Netflix's inline styles via !important.
  const fit = pip.document.createElement("style");
  fit.textContent = `
    html, body { margin: 0; height: 100%; background: #000; overflow: hidden; cursor: pointer; }
    video { width: 100% !important; height: 100% !important; object-fit: contain; }
    video:not([data-vpip-current]) { display: none !important; }
    .player-timedtext { position: absolute !important; inset: auto 0 6% 0 !important; width: auto !important;
      height: auto !important; transform: none !important; text-align: center !important;
      font-size: max(12px, 5.5vh) !important; line-height: 1.3 !important; }
    .player-timedtext * { position: static !important; inset: auto !important; width: auto !important;
      height: auto !important; margin: 0 !important; transform: none !important;
      font-size: inherit !important; line-height: inherit !important; }
    #vpip-bar { position: fixed; left: 0; right: 0; bottom: 0; z-index: 2147483647; display: flex;
      align-items: center; gap: 6px; padding: 16px 10px 6px; color: #fff; font: 13px system-ui, sans-serif;
      background: linear-gradient(transparent, rgba(0,0,0,.85)); opacity: 0; transition: opacity .2s; }
    body.vpip-show #vpip-bar { opacity: 1; }
    #vpip-bar button { background: none; border: 0; color: #fff; font: 600 16px system-ui; cursor: pointer;
      padding: 4px 6px; white-space: nowrap; }
    #vpip-bar input { flex: 1; min-width: 40px; accent-color: #e50914; cursor: pointer; }
    #vpip-bar input.vpip-volume { flex: 0 0 70px; accent-color: #fff; }
    #vpip-bar button svg { display: block; }`;
  pip.document.head.append(fit);

  const current = { video: null, box: null, placeholder: null, savedStyle: "" };

  // Return the moved box to its spot in the page. If Netflix already tore that spot down
  // (e.g. it built a new player for the next episode), just drop the old box.
  const putBack = () => {
    const { video: v, box, placeholder } = current;
    if (!box) return;
    const playing = !v.paused;
    box.style.cssText = current.savedStyle;
    if (placeholder.isConnected) placeholder.replaceWith(box);
    else box.remove();
    if (playing && box.isConnected) v.play();
  };

  const moveIn = (v) => {
    // Put the old box back first: Netflix may keep using the subtitle element that went into PiP with it.
    putBack();
    // No subtitles found: still move the video itself rather than leave it playing in the page.
    const box = findPlayerBox(v) ?? v.parentElement;
    current.video?.removeAttribute("data-vpip-current");
    v.setAttribute("data-vpip-current", ""); // the box may also hold an old video; CSS hides it
    const wasPlaying = !v.paused;
    current.video = v;
    current.box = box;
    current.savedStyle = box.style.cssText;
    current.placeholder = document.createComment("video-pip");
    box.before(current.placeholder);
    box.style.cssText = "position:fixed;inset:0;width:100%;height:100%";
    pip.document.body.prepend(box); // before the control bar
    if (wasPlaying) v.play();
  };

  if (video) moveIn(video);
  const stopBar = addControlBar(pip, () => current.video);

  // Rule: whenever nothing plays inside PiP but a video plays in the page, pull that video in.
  // Covers the first start from the "Play" screen, the next episode, and Netflix moving our video back
  // into the page when play is pressed. Only playing videos are pulled and only while PiP is idle, so
  // a paused leftover/preloaded video never ping-pongs with the PiP one.
  // "Playing" means the time actually moves: after a long pause Netflix drops the old video, which
  // then reports not-paused when play is pressed but never advances, while the real one plays in the page.
  let waitedForSubs = 0;
  let lastPipTime;
  const follow = setInterval(() => {
    if (!location.pathname.startsWith("/watch")) return; // don't grab trailers on the browse page
    const t = current.video?.currentTime;
    const advancing = t !== lastPipTime;
    lastPipTime = t;
    const pipPlaying =
      current.video && pip.document.contains(current.video) && !current.video.paused && advancing;
    if (pipPlaying) return;
    const v = [...document.querySelectorAll("video")].find((x) => x.readyState > 0 && !x.paused);
    if (!v) return;
    if (!findPlayerBox(v) && waitedForSubs++ < 10) return; // give Netflix up to 5 s to add subtitles
    waitedForSubs = 0;
    moveIn(v);
  }, 500);

  pip.addEventListener("pagehide", () => {
    clearInterval(follow);
    stopBar();
    putBack();
  });
}

// Netflix errors out when video.currentTime is set directly, so play / pause / seek go through
// Netflix's own player API, which only the page's main world can reach (netflix-main.js).
function netflixCommand(cmd, value) {
  window.postMessage({ vpip: cmd, value }, location.origin);
}

// Moving the video into PiP pauses it without Netflix noticing, so Netflix's own paused state can be
// wrong. Decide from the video itself, then tell both Netflix and the video.
function togglePlay(video) {
  if (!video || video.paused) {
    findBlockedPlay()?.click(); // Netflix waiting on its own "Play" screen
    netflixCommand("play");
    video?.play().catch(() => {});
  } else {
    netflixCommand("pause");
    video.pause();
  }
}

// Same idea as togglePlay: set it on the video and tell Netflix so the next episode keeps it.
function setVolume(video, volume, muted) {
  video.volume = volume;
  video.muted = muted;
  netflixCommand("volume", volume);
  netflixCommand("muted", muted);
}

function speakerIcon(doc, muted) {
  const el = (tag, attrs) => {
    const e = doc.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    return e;
  };
  const svg = el("svg", { viewBox: "0 0 24 24", width: 24, height: 24 });
  const lines = el("g", { fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round" });
  lines.append(
    ...(muted
      ? [el("path", { d: "M16 9l6 6M22 9l-6 6" })]
      : [el("path", { d: "M15.5 8.5a5 5 0 0 1 0 7" }), el("path", { d: "M18.5 5.5a9 9 0 0 1 0 13" })])
  );
  svg.append(el("path", { d: "M3 9h4l5-4v14l-5-4H3z", fill: "currentColor" }), lines);
  return svg;
}

function formatTime(sec) {
  const s = Math.floor(sec % 60).toString().padStart(2, "0");
  const m = Math.floor((sec / 60) % 60);
  const h = Math.floor(sec / 3600);
  return h ? `${h}:${m.toString().padStart(2, "0")}:${s}` : `${m}:${s}`;
}

// Circular arrow with "10" inside, like Netflix's skip buttons. forward = mirrored arrow.
function skip10Icon(doc, forward) {
  const el = (tag, attrs) => {
    const e = doc.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    return e;
  };
  const svg = el("svg", { viewBox: "0 0 24 24", width: 26, height: 26 });
  const arrow = el("g", { fill: "none", stroke: "currentColor", "stroke-width": 2,
    "stroke-linecap": "round", "stroke-linejoin": "round" });
  if (forward) arrow.setAttribute("transform", "matrix(-1 0 0 1 24 0)");
  arrow.append(el("path", { d: "M5.07 9 A8 8 0 1 0 12 5" }), el("path", { d: "M12 2 L9 5 L12 8" }));
  const text = el("text", { x: 12, y: 16.3, "text-anchor": "middle", fill: "currentColor",
    "font-size": 7.5, "font-weight": 700, "font-family": "system-ui, sans-serif" });
  text.textContent = "10";
  svg.append(arrow, text);
  return svg;
}

// Document PiP has no player controls, so add a bar that shows while the mouse is over the window.
// Built with createElement: Netflix's page may forbid innerHTML (Trusted Types).
// getVideo: the video changes when the next episode starts.
function addControlBar(pip, getVideo) {
  const doc = pip.document;
  const bar = doc.createElement("div");
  bar.id = "vpip-bar";
  const button = (label, title, onClick) => {
    const b = doc.createElement("button");
    b.append(label); // text or an icon element
    b.title = title;
    b.addEventListener("click", onClick);
    bar.append(b);
    return b;
  };
  button(skip10Icon(doc, false), "10秒戻る", () => netflixCommand("seekBy", -10000));
  const play = button("", "再生 / 一時停止", () => togglePlay(getVideo()));
  button(skip10Icon(doc, true), "10秒進む", () => netflixCommand("seekBy", 10000));
  button("⏭", "次のエピソード", () => typeof nextEpisode === "function" && nextEpisode());
  const mute = button("", "ミュート", () => {
    const v = getVideo();
    if (!v) return;
    setVolume(v, v.volume || 1, !v.muted && v.volume > 0); // unmuting from 0 restores full volume
  });
  let shownMuted;
  const volume = doc.createElement("input");
  volume.type = "range";
  volume.className = "vpip-volume";
  volume.min = 0;
  volume.max = 1;
  volume.step = 0.05;
  volume.title = "音量";
  volume.addEventListener("input", () => getVideo() && setVolume(getVideo(), +volume.value, +volume.value === 0));
  bar.append(volume);
  const seek = doc.createElement("input");
  seek.type = "range";
  seek.min = 0;
  seek.step = 1;
  seek.addEventListener("change", () => netflixCommand("seekTo", seek.value * 1000));
  const time = doc.createElement("span");
  bar.append(seek, time);
  bar.addEventListener("click", (e) => e.stopPropagation()); // keep bar clicks from toggling play
  doc.body.append(bar);

  // Click on the picture toggles play / pause.
  doc.body.addEventListener("click", () => togglePlay(getVideo()));

  // Show the bar only while the mouse is moving over the window, or while paused.
  let mouseActive = false;
  let hideTimer;
  const refresh = () => doc.body.classList.toggle("vpip-show", mouseActive || !!getVideo()?.paused);
  const setMouse = (on) => {
    mouseActive = on;
    clearTimeout(hideTimer);
    if (on) hideTimer = setTimeout(() => setMouse(false), 2500);
    refresh();
  };
  doc.addEventListener("mousemove", () => setMouse(true));
  doc.documentElement.addEventListener("mouseleave", () => setMouse(false));

  const update = () => {
    const video = getVideo();
    if (!video) return; // PiP opened before the player was ready
    play.textContent = video.paused ? "▶" : "❚❚";
    const muted = video.muted || video.volume === 0;
    if (muted !== shownMuted) mute.replaceChildren(speakerIcon(doc, (shownMuted = muted)));
    if (!volume.matches(":active")) volume.value = muted ? 0 : video.volume;
    refresh();
    const duration = Number.isFinite(video.duration) ? video.duration : 0;
    seek.max = Math.floor(duration);
    // Skip only while being dragged (:active). Focus stays after a click, so checking focus froze the bar.
    if (!seek.matches(":active")) seek.value = Math.floor(video.currentTime);
    time.textContent = `${formatTime(video.currentTime)} / ${formatTime(duration)}`;
  };
  update();
  const timer = setInterval(update, 500);
  return () => clearInterval(timer);
}
