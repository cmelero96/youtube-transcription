// Injected by the background worker into the AI chat tab that the extension
// opened, and only while a transcript waits for that tab. It never sends the
// message, and it never reads the conversation: it looks only inside the
// message box area.
(async () => {
  if (globalThis.yttxAiLoaded) return;
  globalThis.yttxAiLoaded = true;

  const site = yttxAiSites.find((s) => s.hosts.includes(location.hostname));
  if (!site || !yttxIsNewChatPage(site, location.href)) return;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  async function waitFor(check, timeoutMs, intervalMs = 250) {
    const started = Date.now();
    for (;;) {
      const result = check();
      if (result || Date.now() - started > timeoutMs) return result;
      await sleep(intervalMs);
    }
  }

  const isVisible = (el) => el.getClientRects().length > 0;
  const findEditor = () => [...document.querySelectorAll(site.editor)].find(isVisible);
  const editorText = (editor) => ("value" in editor ? editor.value : editor.textContent).trim();

  function fillPrompt(editor, text) {
    editor.focus();
    document.execCommand("selectAll");
    if (document.execCommand("insertText", false, text)) return;
    // Fallback for a plain <textarea> that refuses execCommand: set the value
    // through the native setter, so frameworks such as React see the change.
    if ("value" in editor) {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(editor), "value").set.call(editor, text);
      editor.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }

  // The message box area: the form around the editor, or a few levels up when
  // the site has no form. Attachment chips appear inside it.
  function composerOf(editor) {
    const form = editor.closest("form, fieldset");
    if (form) return form;
    let node = editor;
    for (let i = 0; i < 5 && node.parentElement && node.parentElement !== document.body; i++) node = node.parentElement;
    return node;
  }

  // Prefers the site's own file field in the message box area, as a click on
  // its "attach" button would use. Otherwise the file goes in as a paste.
  function attachFile(file, editor, composer) {
    const transfer = new DataTransfer();
    transfer.items.add(file);
    const accepts = (el) => !el.accept || /text|\.txt|\*\/\*/.test(el.accept);
    const input =
      [...composer.querySelectorAll("input[type='file']")].find(accepts) ??
      [...document.querySelectorAll("input[type='file']")].find(accepts);
    if (input) {
      input.files = transfer.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
      return;
    }
    editor.focus();
    editor.dispatchEvent(new ClipboardEvent("paste", { clipboardData: transfer, bubbles: true, cancelable: true }));
  }

  // Sites show an attached file as a chip with its name in the message box
  // area. No chip means the site refused the file, usually because the user
  // must sign in first.
  function chipCount(composer, fileName) {
    const stem = fileName.replace(/\.txt$/i, "").slice(0, 12);
    return composer.textContent.split(stem).length - 1;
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
    close.setAttribute("aria-label", chrome.i18n.getMessage("permClose"));
    close.addEventListener("click", () => notice.remove());
    notice.append(message, close);
    document.body.append(notice);
  }

  // A sign-in page has no message box. The job then stays in place, and the
  // background worker injects this script again after the sign-in.
  const editor = await waitFor(findEditor, 30000);
  if (!editor) return;

  const job = await chrome.runtime.sendMessage({ type: "yttx:claim" }).catch(() => null);
  if (!job || job.siteId !== site.id) return;
  await sleep(500);

  // Never overwrite a draft that the user (or the site) already has there.
  if (!editorText(editor)) fillPrompt(editor, job.prompt);

  const composer = composerOf(editor);
  const chipsBefore = chipCount(composer, job.fileName);
  attachFile(new File([job.text], job.fileName, { type: "text/plain" }), editor, composer);

  if (await waitFor(() => chipCount(composer, job.fileName) > chipsBefore, 8000)) {
    chrome.runtime.sendMessage({ type: "yttx:done" });
  } else {
    showNotice(chrome.i18n.getMessage("aiSignIn"));
  }
})();
