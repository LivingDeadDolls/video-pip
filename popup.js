const DEFAULTS = { skipIntro: true, autoNext: true };

chrome.storage.local.get(DEFAULTS, (settings) => {
  for (const id of Object.keys(DEFAULTS)) {
    const box = document.getElementById(id);
    box.checked = settings[id];
    box.addEventListener("change", () => chrome.storage.local.set({ [id]: box.checked }));
  }
});

document.getElementById("pip").addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  await chrome.runtime.sendMessage({ type: "togglePip", tabId: tab.id });
  window.close();
});
