importScripts("ai-sites.js");

// A "job" is a transcript waiting to be attached in a new AI chat tab. It is
// kept per tab until the AI site script confirms the attachment, so it
// survives a sign-in in that tab, but for 10 minutes and 3 attempts at most.
// Session storage keeps it across restarts of this worker, is not readable by
// content scripts, and is cleared when the browser closes.
const TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 3;
const MAX_TEXT_LENGTH = 5_000_000;
const MIN_INTERVAL_MS = 1000;
const jobKey = (tabId) => `job:${tabId}`;
const requestKey = (id) => `request:${id}`;

const findSite = (siteId) => yttxAiSites.find((s) => s.id === siteId);
const originsOf = (site) => site.hosts.map((host) => `https://${host}/*`);

function isYouTubeWatchPage(url) {
  try {
    const { protocol, hostname, pathname } = new URL(url);
    return protocol === "https:" && hostname === "www.youtube.com" && pathname === "/watch";
  } catch {
    return false;
  }
}

/** Same rules as the YouTube content script, applied again on this side. */
function safeFileName(name) {
  const stem = String(name ?? "")
    .replace(/\.txt$/i, "")
    .replace(/[\\/:*?"<>|\u0000-\u001f\u007f‎‏‪-‮⁦-⁩]/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s.]+|[\s.]+$/g, "")
    .slice(0, 150);
  return `${stem || "transcript"}.txt`;
}

async function readFresh(key) {
  const value = (await chrome.storage.session.get(key))[key];
  if (value && Date.now() - value.created > TTL_MS) {
    await chrome.storage.session.remove(key);
    return null;
  }
  return value ?? null;
}

/** Deletes every job and request older than the time limit. */
async function sweep() {
  const all = await chrome.storage.session.get(null);
  const expired = Object.entries(all)
    .filter(([key, value]) => /^(job|request):/.test(key) && Date.now() - value.created > TTL_MS)
    .map(([key]) => key);
  if (expired.length) await chrome.storage.session.remove(expired);
}

async function injectAiScript(tabId) {
  try {
    await chrome.scripting.insertCSS({ target: { tabId }, files: ["ai-content.css"] });
    await chrome.scripting.executeScript({ target: { tabId }, files: ["ai-sites.js", "ai-content.js"] });
  } catch {
    // The tab shows a page the extension cannot reach. The next page load in
    // the tab tries again. The error is not logged, because it contains the
    // address of that page.
  }
}

async function injectIfWaiting(tabId, url) {
  const job = await readFresh(jobKey(tabId));
  if (job && yttxIsNewChatPage(findSite(job.siteId), url)) injectAiScript(tabId);
}

async function openChatTab(site, { text, fileName }, source) {
  const tab = await chrome.tabs.create({
    url: site.url,
    index: source?.index != null ? source.index + 1 : undefined,
    openerTabId: source?.id,
  });
  await chrome.storage.session.set({
    [jobKey(tab.id)]: {
      siteId: site.id,
      text,
      fileName,
      prompt: chrome.i18n.getMessage("aiPrompt"),
      attempts: 0,
      created: Date.now(),
    },
  });
  // The page can finish loading before the job is stored.
  const current = await chrome.tabs.get(tab.id);
  if (current.status === "complete") injectIfWaiting(tab.id, current.url);
}

let lastRequestAt = 0;

/**
 * Opens the AI chat when the extension may access the AI site. Otherwise it
 * first opens a small window that explains the permission and asks for it.
 * Only the extension's own button on a YouTube video page, clicked by the
 * user, gets here.
 */
async function askAi(message, sender) {
  if (sender.frameId !== 0 || !sender.tab || !isYouTubeWatchPage(sender.url)) throw new Error("Rejected sender");
  const site = findSite(message.siteId);
  if (!site) throw new Error("Unknown AI site");
  if (typeof message.text !== "string" || !message.text || message.text.length > MAX_TEXT_LENGTH) {
    throw new Error("Invalid transcript");
  }
  // A page script cannot click the buttons (they check for real clicks), but
  // a burst of requests must never open a burst of tabs or windows.
  if (Date.now() - lastRequestAt < MIN_INTERVAL_MS) return;
  lastRequestAt = Date.now();

  const request = { siteId: site.id, text: message.text, fileName: safeFileName(message.fileName) };
  const source = { id: sender.tab.id, index: sender.tab.index };
  if (await chrome.permissions.contains({ origins: originsOf(site) })) {
    return openChatTab(site, request, source);
  }

  // One permission window at a time: a new request replaces the old one.
  const { permissionWindowId } = await chrome.storage.session.get("permissionWindowId");
  if (permissionWindowId != null) await chrome.windows.remove(permissionWindowId).catch(() => {});
  const id = crypto.randomUUID();
  await chrome.storage.session.set({ [requestKey(id)]: { ...request, source, created: Date.now() } });
  const win = await chrome.windows.create({
    url: `permission.html?request=${id}&site=${site.id}`,
    type: "popup",
    width: 460,
    height: 420,
    focused: true,
  });
  await chrome.storage.session.set({ permissionWindowId: win.id });
}

async function onPermissionResult({ requestId, granted }, sender) {
  if (!sender.url?.startsWith(chrome.runtime.getURL("permission.html"))) return;
  const key = requestKey(String(requestId));
  const request = await readFresh(key);
  await chrome.storage.session.remove(key);
  if (!request) return;
  const site = findSite(request.siteId);
  // Trust Chrome, not the message, for the answer.
  if (!granted || !(await chrome.permissions.contains({ origins: originsOf(site) }))) return;
  await openChatTab(site, request, request.source);
}

/** Gives the job only to the top frame of the new-chat page of its AI site. */
async function claimJob(sender) {
  if (sender.frameId !== 0 || !sender.tab) return null;
  const key = jobKey(sender.tab.id);
  const job = await readFresh(key);
  if (!job || !yttxIsNewChatPage(findSite(job.siteId), sender.url)) return null;
  job.attempts += 1;
  if (job.attempts >= MAX_ATTEMPTS) await chrome.storage.session.remove(key);
  else await chrome.storage.session.set({ [key]: job });
  return job;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // Only this extension's own scripts can send messages here: the manifest
  // declares no "externally_connectable", so web pages and other extensions
  // cannot. The checks below also limit which of its scripts may ask what.
  sweep();
  switch (message?.type) {
    case "yttx:ask-ai":
      askAi(message, sender).then(
        () => sendResponse({ ok: true }),
        () => sendResponse({ ok: false, error: "errorGeneric" })
      );
      return true;
    case "yttx:permission-result":
      onPermissionResult(message, sender).then(() => sendResponse({ ok: true }));
      return true;
    case "yttx:claim":
      claimJob(sender).then(sendResponse);
      return true;
    case "yttx:done":
      if (sender.frameId === 0 && sender.tab) {
        readFresh(jobKey(sender.tab.id)).then((job) => {
          if (job && yttxIsNewChatPage(findSite(job.siteId), sender.url)) chrome.storage.session.remove(jobKey(sender.tab.id));
        });
      }
      return false;
  }
  return false;
});

// Each page load in a tab with a waiting job gets the AI site script, also
// the load that follows a sign-in, but only on a new-chat page of that AI.
chrome.tabs.onUpdated.addListener((tabId, info, tab) => {
  if (info.status === "complete") injectIfWaiting(tabId, tab.url);
});

chrome.tabs.onRemoved.addListener((tabId) => chrome.storage.session.remove(jobKey(tabId)));
chrome.tabs.onReplaced.addListener((_added, removed) => chrome.storage.session.remove(jobKey(removed)));
chrome.windows.onRemoved.addListener(async (windowId) => {
  const { permissionWindowId } = await chrome.storage.session.get("permissionWindowId");
  if (permissionWindowId === windowId) await chrome.storage.session.remove("permissionWindowId");
});

// Deletes expired transcripts also when nothing else happens.
chrome.alarms.create("yttx-sweep", { periodInMinutes: 1 });
chrome.alarms.onAlarm.addListener((alarm) => alarm.name === "yttx-sweep" && sweep());
sweep();
