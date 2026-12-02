importScripts("ai-sites.js");

// A "job" is a transcript waiting to be attached in a new AI chat tab. It is
// kept per tab until the AI site script confirms the attachment, so it
// survives a sign-in in that tab. Session storage keeps it across restarts of
// this worker and clears it when the browser closes.
const JOB_TTL_MS = 10 * 60 * 1000;
const jobKey = (tabId) => `job:${tabId}`;
const requestKey = (id) => `request:${id}`;

const findSite = (siteId) => yttxAiSites.find((s) => s.id === siteId);
const originsOf = (site) => site.hosts.map((host) => `https://${host}/*`);

async function readFresh(key) {
  const value = (await chrome.storage.session.get(key))[key];
  if (value && Date.now() - value.created > JOB_TTL_MS) {
    await chrome.storage.session.remove(key);
    return null;
  }
  return value ?? null;
}

async function injectAiScript(tabId) {
  try {
    await chrome.scripting.insertCSS({ target: { tabId }, files: ["ai-content.css"] });
    await chrome.scripting.executeScript({ target: { tabId }, files: ["ai-sites.js", "ai-content.js"] });
  } catch (error) {
    // The tab shows a page the extension cannot reach (for example a sign-in
    // page on another domain). The next page load in the tab tries again.
    console.warn("[YouTube transcription] injection skipped:", error.message);
  }
}

async function openChatTab(site, { text, fileName }, source) {
  const tab = await chrome.tabs.create({
    url: site.url,
    index: source?.index != null ? source.index + 1 : undefined,
    openerTabId: source?.id,
  });
  await chrome.storage.session.set({
    [jobKey(tab.id)]: { siteId: site.id, text, fileName, prompt: chrome.i18n.getMessage("aiPrompt"), created: Date.now() },
  });
  // The page can finish loading before the job is stored.
  if ((await chrome.tabs.get(tab.id)).status === "complete") injectAiScript(tab.id);
}

/**
 * Opens the AI chat when the extension may access the AI site. Otherwise it
 * first opens a small window that explains the permission and asks for it.
 */
async function askAi(request, sourceTab) {
  const site = findSite(request.siteId);
  if (!site) throw new Error(`Unknown AI site: ${request.siteId}`);
  const source = sourceTab && { id: sourceTab.id, index: sourceTab.index };
  if (await chrome.permissions.contains({ origins: originsOf(site) })) {
    return openChatTab(site, request, source);
  }
  const id = crypto.randomUUID();
  await chrome.storage.session.set({ [requestKey(id)]: { ...request, source, created: Date.now() } });
  await chrome.windows.create({
    url: `permission.html?request=${id}&site=${site.id}`,
    type: "popup",
    width: 460,
    height: 420,
    focused: true,
  });
}

async function onPermissionResult({ requestId, granted }) {
  const key = requestKey(requestId);
  const request = await readFresh(key);
  await chrome.storage.session.remove(key);
  if (!granted || !request) return;
  await openChatTab(findSite(request.siteId), request, request.source);
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  switch (message?.type) {
    case "yttx:ask-ai":
      askAi(message, sender.tab).then(
        () => sendResponse({ ok: true }),
        (error) => {
          console.error("[YouTube transcription]", error);
          sendResponse({ ok: false, error: "errorGeneric" });
        }
      );
      return true;
    case "yttx:permission-result":
      onPermissionResult(message).then(() => sendResponse({ ok: true }));
      return true;
    case "yttx:claim":
      readFresh(jobKey(sender.tab?.id)).then(sendResponse);
      return true;
    case "yttx:done":
      if (sender.tab) chrome.storage.session.remove(jobKey(sender.tab.id));
      return false;
  }
  return false;
});

// Each page load in a tab with a waiting job gets the AI site script, also
// the load that follows a sign-in.
chrome.tabs.onUpdated.addListener(async (tabId, info) => {
  if (info.status !== "complete") return;
  if (await readFresh(jobKey(tabId))) injectAiScript(tabId);
});

chrome.tabs.onRemoved.addListener((tabId) => chrome.storage.session.remove(jobKey(tabId)));
