async function togglePipInTab(tabId) {
  const target = { tabId, allFrames: true };
  // Load pip.js first so this also works on sites outside the content-script matches.
  await chrome.scripting.executeScript({ target, files: ["pip.js"] });
  await chrome.scripting.executeScript({ target, func: () => togglePip() });
}

// Option+P
chrome.commands.onCommand.addListener((command, tab) => {
  if (command === "toggle-pip") togglePipInTab(tab.id);
});

// "小窓で再生" button in the popup
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type !== "togglePip") return;
  togglePipInTab(msg.tabId).finally(() => sendResponse());
  return true; // keep the channel open until PiP is requested
});
