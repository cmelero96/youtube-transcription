const t = (key) => chrome.i18n.getMessage(key);
const status = document.querySelector(".status");
const aiToggle = document.querySelector('[data-action="ai-toggle"]');
const aiList = document.querySelector("#ai-list");
const CLOSE_AFTER_SUCCESS_MS = 1200;

document.documentElement.lang = chrome.i18n.getUILanguage();
document.documentElement.dir = t("@@bidi_dir");

for (const item of document.querySelectorAll(".item[data-label]")) {
  const label = document.createElement("span");
  label.textContent = t(item.dataset.label);
  item.append(yttxIcons.create(item.dataset.icon), label);
}
aiToggle.append(Object.assign(yttxIcons.create("chevron", 20), { classList: "chevron" }));

for (const site of yttxAiSites) {
  const item = document.createElement("button");
  item.type = "button";
  item.className = "item";
  item.setAttribute("role", "menuitem");
  item.textContent = site.name;
  item.addEventListener("click", () => run("ai", site.id));
  aiList.append(item);
}

document.querySelector('[data-action="copy"]').addEventListener("click", () => run("copy"));
document.querySelector('[data-action="export"]').addEventListener("click", () => run("export"));
aiToggle.addEventListener("click", () => {
  const open = aiToggle.getAttribute("aria-expanded") !== "true";
  aiToggle.setAttribute("aria-expanded", String(open));
  aiList.hidden = !open;
});

function setStatus(messageKey, kind = "info") {
  status.textContent = t(messageKey);
  status.dataset.kind = kind;
  status.hidden = false;
}

function setEnabled(enabled) {
  for (const item of document.querySelectorAll(".item")) item.disabled = !enabled;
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
    await chrome.scripting.executeScript({ target: { tabId }, files: ["icons.js", "ai-sites.js", "content.js"] });
    return chrome.tabs.sendMessage(tabId, message);
  }
}

const doneKeys = { copy: "statusCopied", export: "statusExported", ai: "statusOpeningAi" };

async function run(action, siteId) {
  setEnabled(false);
  setStatus("statusLoading");
  try {
    const tab = await activeTab();
    const response = await sendToTab(tab.id, { type: "yttx:run", action, siteId });
    if (!response?.ok) {
      setStatus(response?.error ?? "errorGeneric", "error");
      setEnabled(true);
      return;
    }
    if (action === "copy") await navigator.clipboard.writeText(response.text);
    setStatus(doneKeys[action], "success");
    setTimeout(() => window.close(), CLOSE_AFTER_SUCCESS_MS);
  } catch (error) {
    console.error("[YouTube transcription]", error);
    setStatus("errorGeneric", "error");
    setEnabled(true);
  }
}

// The items stay disabled until the active tab is known to be a video page.
setEnabled(false);
activeTab().then((tab) => {
  if (isWatchPage(tab?.url)) setEnabled(true);
  else setStatus("errorNotVideo");
});
