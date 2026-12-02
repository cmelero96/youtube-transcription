// Explains the permission before Chrome's own dialog, and reassures the user
// when they decline it.
const params = new URLSearchParams(location.search);
const requestId = params.get("request");
const site = yttxAiSites.find((s) => s.id === params.get("site"));
const t = (key) => chrome.i18n.getMessage(key, site?.name ?? "");

const title = document.querySelector("#title");
const body = document.querySelector("#body");
const allow = document.querySelector("#allow");
const cancel = document.querySelector("#cancel");

document.documentElement.lang = chrome.i18n.getUILanguage();
document.documentElement.dir = chrome.i18n.getMessage("@@bidi_dir");
document.title = chrome.i18n.getMessage("extName");
title.textContent = t("permTitle");
body.textContent = t("permBody");
allow.textContent = t("permAllow");
cancel.textContent = t("permCancel");
allow.focus();

let answered = false;
function report(granted) {
  answered = true;
  return chrome.runtime.sendMessage({ type: "yttx:permission-result", requestId, granted });
}

function showDeclined() {
  body.textContent = t("permDenied");
  allow.hidden = true;
  cancel.textContent = t("permClose");
  cancel.onclick = () => window.close();
  cancel.focus();
}

allow.addEventListener("click", async () => {
  const granted = await chrome.permissions
    .request({ origins: site.hosts.map((host) => `https://${host}/*`) })
    .catch(() => false);
  await report(granted);
  if (granted) window.close();
  else showDeclined();
});

cancel.onclick = async () => {
  await report(false);
  showDeclined();
};

// Closing the window without an answer counts as "not now".
addEventListener("pagehide", () => answered || report(false));
