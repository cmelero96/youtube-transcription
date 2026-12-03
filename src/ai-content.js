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
    const stem = fileName.replace(/\.txt$/i, "").slice(0, 40);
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

  // Chat sites often replace or restore their message box shortly after the
  // page loads. Acting on the first box found loses the prompt, so wait until
  // the same box stays in place for a moment.
  async function stableEditor(timeoutMs) {
    const started = Date.now();
    let last = null;
    let since = 0;
    while (Date.now() - started < timeoutMs) {
      const editor = findEditor();
      if (editor && editor === last) {
        if (Date.now() - since >= 800) return editor;
      } else {
        last = editor;
        since = Date.now();
      }
      await sleep(200);
    }
    return null;
  }

  // A sign-in page has no message box. The job then stays in place, and the
  // background worker injects this script again after the sign-in.
  let editor = await stableEditor(30000);
  if (!editor) return;

  const job = await chrome.runtime.sendMessage({ type: "yttx:claim" }).catch(() => null);
  if (!job || job.siteId !== site.id) return;

  const file = new File([job.text], job.fileName, { type: "text/plain" });
  // Never overwrite a draft that the user (or the site) already has there.
  const typePrompt = !editorText(editor);
  if (typePrompt) fillPrompt(editor, job.prompt);
  let composer = composerOf(editor);
  // Sites such as Claude keep a draft, with its files, across page loads. When
  // this transcript is already in the draft, attaching it again would only add
  // a copy.
  if (chipCount(composer, job.fileName) > 0) {
    chrome.runtime.sendMessage({ type: "yttx:done" });
    return;
  }
  const chipsBefore = 0;
  attachFile(file, editor, composer);

  // Check a few times that the site kept both. When it replaced or emptied the
  // box in the meantime, type the prompt again, and attach the file again
  // only when it is gone.
  let attached = false;
  for (let check = 0; check < 4; check++) {
    attached = Boolean(await waitFor(() => chipCount(composerOf(findEditor() ?? editor), job.fileName) > chipsBefore, 2500));
    const current = findEditor();
    if (current && current !== editor) {
      editor = current;
      composer = composerOf(editor);
      if (!attached && chipCount(composer, job.fileName) === 0) attachFile(file, editor, composer);
    }
    if (typePrompt && current && !editorText(current)) fillPrompt(current, job.prompt);
    if (attached && (!typePrompt || editorText(findEditor() ?? editor))) break;
  }

  if (attached) {
    chrome.runtime.sendMessage({ type: "yttx:done" });
  } else {
    showNotice(chrome.i18n.getMessage("aiSignIn"));
  }
})();
