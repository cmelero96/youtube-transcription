const t = (key) => chrome.i18n.getMessage(key);
const items = [...document.querySelectorAll(".item")];
const status = document.querySelector(".status");
const CLOSE_AFTER_SUCCESS_MS = 1200;

document.documentElement.lang = chrome.i18n.getUILanguage();
document.documentElement.dir = t("@@bidi_dir");

for (const item of items) {
  const label = document.createElement("span");
  label.textContent = t(item.dataset.label);
  item.append(yttxIcons.create(item.dataset.icon), label);
  item.addEventListener("click", () => run(item.dataset.action));
}

function setStatus(messageKey, kind = "info") {
  status.textContent = t(messageKey);
  status.dataset.kind = kind;
  status.hidden = false;
}

function setEnabled(enabled) {
  for (const item of items) item.disabled = !enabled;
}

function isWatchPage(url) {
  try {
    const { hostname, pathname } = new URL(url);
    return hostname === "www.youtube.com" && pathname === "/watch";
  } catch {
    return false;
  }
}

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function sendToTab(tabId, message) {
  try {
    return await chrome.tabs.sendMessage(tabId, message);
  } catch {
    // No content script answers when the tab was open before the extension
    // was installed or updated. Inject it, then try once more.
    await chrome.scripting.insertCSS({ target: { tabId }, files: ["content.css"] });
    await chrome.scripting.executeScript({ target: { tabId }, files: ["icons.js", "content.js"] });
    return chrome.tabs.sendMessage(tabId, message);
  }
}

async function run(action) {
  setEnabled(false);
  setStatus("statusLoading");
  try {
    const tab = await activeTab();
    const response = await sendToTab(tab.id, { type: "yttx:run", action });
    if (!response?.ok) {
      setStatus(response?.error ?? "errorGeneric", "error");
      setEnabled(true);
      return;
    }
    if (action === "copy") await navigator.clipboard.writeText(response.text);
    setStatus(action === "copy" ? "statusCopied" : "statusExported", "success");
    setTimeout(() => window.close(), CLOSE_AFTER_SUCCESS_MS);
  } catch (error) {
    console.error("[YouTube transcription]", error);
    setStatus("errorGeneric", "error");
    setEnabled(true);
  }
}

activeTab().then((tab) => {
  if (!isWatchPage(tab?.url)) {
    setEnabled(false);
    setStatus("errorNotVideo");
  }
});
