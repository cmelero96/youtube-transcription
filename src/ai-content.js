// Runs on the AI chat sites. It does nothing unless the background worker has
// a transcript waiting for this tab. It never sends the message.
(async () => {
  if (globalThis.yttxAiLoaded) return;
  globalThis.yttxAiLoaded = true;

  const site = yttxAiSites.find((s) => s.hosts.includes(location.hostname));
  if (!site) return;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  async function waitFor(check, timeoutMs, intervalMs = 250) {
    const started = Date.now();
    for (;;) {
      const result = check();
      if (result || Date.now() - started > timeoutMs) return result;
      await sleep(intervalMs);
    }
  }

  // The background worker stores the job right after it opens this tab, so
  // the first request can arrive before the job exists.
  async function claimJob() {
    for (let i = 0; i < 8; i++) {
      const job = await chrome.runtime.sendMessage({ type: "yttx:claim" }).catch(() => null);
      if (job) return job;
      await sleep(400);
    }
    return null;
  }

  const isVisible = (el) => el.getClientRects().length > 0;
  const findEditor = () => [...document.querySelectorAll(site.editor)].find(isVisible);

  function fillPrompt(editor, text) {
    editor.focus();
    document.execCommand("selectAll");
    if (document.execCommand("insertText", false, text)) return;
    // Fallback for a plain <textarea> that refuses execCommand: set the value
    // through the native setter, so frameworks such as React see the change.
    if ("value" in editor) {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(editor), "value").set.call(editor, text);
      editor.dispatchEvent(new Event("input", { bubbles: true }));
    } else {
      editor.textContent = text;
    }
  }

  // Prefers the site's own file field, as a click on its "attach" button would
  // use. Sites without one get the file as a paste into the message box.
  function attachFile(file, editor) {
    const transfer = new DataTransfer();
    transfer.items.add(file);
    const input = [...document.querySelectorAll("input[type='file']")].find(
      (el) => !el.accept || /text|\.txt|\*\/\*/.test(el.accept)
    );
    if (input) {
      input.files = transfer.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
      return;
    }
    editor.focus();
    editor.dispatchEvent(new ClipboardEvent("paste", { clipboardData: transfer, bubbles: true, cancelable: true }));
  }

  // Sites show an attached file as a chip with its name. When no new copy of
  // the name appears, the site refused the file, usually because the user must
  // sign in. Counting, not just searching, ignores the same name in the chat
  // history of the sidebar.
  function nameCount(fileName) {
    const stem = fileName.replace(/\.txt$/i, "").slice(0, 12);
    return document.body.innerText.split(stem).length - 1;
  }

  function showNotice(text) {
    document.querySelector(".yttx-ai-notice")?.remove();
    const notice = document.createElement("div");
    notice.className = "yttx-ai-notice";
    notice.setAttribute("role", "status");
    const message = document.createElement("span");
    message.textContent = text;
    const close = document.createElement("button");
    close.type = "button";
    close.textContent = "×";
    close.setAttribute("aria-label", "Close");
    close.addEventListener("click", () => notice.remove());
    notice.append(message, close);
    document.body.append(notice);
  }

  const job = await claimJob();
  if (!job || job.siteId !== site.id) return;

  // A sign-in page has no message box. The job then stays in place, and this
  // script tries again when the site loads its chat after the sign-in.
  const editor = await waitFor(findEditor, 30000);
  if (!editor) return;
  await sleep(500);

  fillPrompt(editor, job.prompt);
  const namesBefore = nameCount(job.fileName);
  attachFile(new File([job.text], job.fileName, { type: "text/plain" }), editor);

  if (await waitFor(() => nameCount(job.fileName) > namesBefore, 8000)) {
    chrome.runtime.sendMessage({ type: "yttx:done" });
  } else {
    showNotice(chrome.i18n.getMessage("aiSignIn"));
  }
})();
