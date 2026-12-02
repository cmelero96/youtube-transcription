importScripts("ai-sites.js");

// A "job" is a transcript waiting to be attached in a new AI chat tab. It is
// kept per tab until the AI site script confirms the attachment, so it
// survives a sign-in in that tab. Session storage keeps it across restarts of
// this worker and clears it when the browser closes.
const JOB_TTL_MS = 10 * 60 * 1000;
const jobKey = (tabId) => `job:${tabId}`;

async function openChat({ siteId, text, fileName }, sourceTab) {
  const site = yttxAiSites.find((s) => s.id === siteId);
  if (!site) throw new Error(`Unknown AI site: ${siteId}`);
  const tab = await chrome.tabs.create({
    url: site.url,
    index: sourceTab ? sourceTab.index + 1 : undefined,
    openerTabId: sourceTab?.id,
  });
  await chrome.storage.session.set({
    [jobKey(tab.id)]: {
      siteId,
      text,
      fileName,
      prompt: chrome.i18n.getMessage("aiPrompt"),
      created: Date.now(),
    },
  });
}

async function claimJob(tabId) {
  if (tabId == null) return null;
  const key = jobKey(tabId);
  const job = (await chrome.storage.session.get(key))[key];
  if (!job) return null;
  if (Date.now() - job.created > JOB_TTL_MS) {
    await chrome.storage.session.remove(key);
    return null;
  }
  return job;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  switch (message?.type) {
    case "yttx:ask-ai":
      openChat(message, sender.tab).then(
        () => sendResponse({ ok: true }),
        (error) => {
          console.error("[YouTube transcription]", error);
          sendResponse({ ok: false, error: "errorGeneric" });
        }
      );
      return true;
    case "yttx:claim":
      claimJob(sender.tab?.id).then(sendResponse);
      return true;
    case "yttx:done":
      if (sender.tab) chrome.storage.session.remove(jobKey(sender.tab.id));
      return false;
  }
  return false;
});

chrome.tabs.onRemoved.addListener((tabId) => chrome.storage.session.remove(jobKey(tabId)));
