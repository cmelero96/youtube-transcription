(() => {
  // The popup injects this file again when the page was open before the
  // extension was installed, so a second copy must do nothing.
  if (globalThis.yttxContentLoaded) return;
  globalThis.yttxContentLoaded = true;

  const t = (key) => chrome.i18n.getMessage(key);

  // YouTube serves two transcript layouts: the "modern" view model one and the
  // older Polymer one. Both live in an engagement panel whose target id mentions
  // "transcript", so every selector below lists both variants.
  const PANEL = 'ytd-engagement-panel-section-list-renderer[target-id*="transcript"]';
  const SEGMENT = "transcript-segment-view-model, ytd-transcript-segment-renderer";
  const SEGMENT_TEXT = "span.ytAttributedStringHost, .segment-text";
  const CHAPTER = "timeline-chapter-view-model, ytd-transcript-section-header-renderer";
  const SHOW_TRANSCRIPT_BUTTON = "ytd-video-description-transcript-section-renderer button";
  const EXPANDED = "ENGAGEMENT_PANEL_VISIBILITY_EXPANDED";
  const FEEDBACK_MS = 2000;

  class TranscriptError extends Error {
    constructor(messageKey) {
      super(messageKey);
      this.messageKey = messageKey;
    }
  }

  const isWatchPage = () => location.pathname === "/watch";

  function findOpenPanel() {
    return [...document.querySelectorAll(PANEL)].find(
      (panel) => panel.getAttribute("visibility") === EXPANDED && panel.querySelector(SEGMENT)
    );
  }

  function waitFor(check, timeoutMs) {
    return new Promise((resolve) => {
      const started = Date.now();
      const tick = () => {
        const result = check();
        if (result || Date.now() - started > timeoutMs) resolve(result);
        else setTimeout(tick, 150);
      };
      tick();
    });
  }

  // Segments render in batches right after the panel opens. Reading too early
  // would return a cut transcript, so wait until the count stops growing.
  async function waitForStableSegments(panel) {
    let previous = -1;
    for (let i = 0; i < 20; i++) {
      const count = panel.querySelectorAll(SEGMENT).length;
      if (count === previous) return;
      previous = count;
      await new Promise((r) => setTimeout(r, 200));
    }
  }

  const clean = (text) => text.replace(/\s+/g, " ").trim();

  function extractText(panel) {
    const lines = [];
    for (const el of panel.querySelectorAll(`${SEGMENT}, ${CHAPTER}`)) {
      if (el.matches(CHAPTER)) {
        const title = clean(el.textContent);
        if (!title) continue;
        if (lines.length) lines.push("");
        lines.push(title, "");
        continue;
      }
      const line = clean(el.querySelector(SEGMENT_TEXT)?.textContent ?? "");
      if (line) lines.push(line);
    }
    return lines.join("\n").trim() + "\n";
  }

  /**
   * Reads the transcript of the current video. With `autoOpen`, it opens the
   * transcript panel when it is closed, and closes it again afterwards.
   */
  async function readTranscript({ autoOpen }) {
    if (!isWatchPage()) throw new TranscriptError("errorNotVideo");

    let panel = findOpenPanel();
    let openedHere = false;
    if (!panel && autoOpen) {
      const showButton = document.querySelector(SHOW_TRANSCRIPT_BUTTON);
      if (!showButton) throw new TranscriptError("errorNoTranscript");
      showButton.click();
      openedHere = true;
      panel = await waitFor(findOpenPanel, 10000);
    }
    if (!panel) throw new TranscriptError("errorNoTranscript");

    await waitForStableSegments(panel);
    const text = extractText(panel);
    if (openedHere) panel.querySelector("#visibility-button button")?.click();
    if (!text.trim()) throw new TranscriptError("errorNoTranscript");
    return text;
  }

  function videoTitle() {
    const heading = document.querySelector("ytd-watch-metadata h1")?.textContent;
    return clean(heading || document.title.replace(/ - YouTube$/, "")) || "transcript";
  }

  function fileName() {
    const safe = videoTitle()
      .replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ")
      .replace(/\s+/g, " ")
      .replace(/\.+$/, "")
      .slice(0, 150)
      .trim();
    return `${safe || "transcript"}.txt`;
  }

  function download(text) {
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName();
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  // --- Tooltip ---

  // The panel header clips its overflow, so the tooltip lives in a fixed layer
  // on <body> and is positioned under the button it describes.
  let tooltip;
  function showTooltip(button, text) {
    tooltip ??= Object.assign(document.createElement("div"), { className: "yttx-tooltip", role: "tooltip" });
    if (!tooltip.isConnected) document.body.append(tooltip);
    tooltip.textContent = text;
    const rect = button.getBoundingClientRect();
    const rtl = getComputedStyle(button).direction === "rtl";
    tooltip.style.top = `${rect.bottom + 6}px`;
    tooltip.style.left = rtl ? "" : `${rect.left}px`;
    tooltip.style.right = rtl ? `${document.documentElement.clientWidth - rect.right}px` : "";
    tooltip.classList.add("yttx-visible");
  }

  addEventListener("scroll", () => hideTooltip(), { capture: true, passive: true });

  function hideTooltip() {
    tooltip?.classList.remove("yttx-visible");
  }

  // --- Buttons in the transcript panel header ---

  function showFeedback(button, icon, label) {
    clearTimeout(button.yttxTimer);
    button.replaceChildren(yttxIcons.create(icon));
    button.classList.add("yttx-feedback");
    showTooltip(button, label);
    button.yttxTimer = setTimeout(() => {
      button.replaceChildren(yttxIcons.create(button.dataset.icon));
      button.classList.remove("yttx-feedback");
      if (button.matches(":hover, :focus-visible")) showTooltip(button, button.getAttribute("aria-label"));
      else hideTooltip();
    }, FEEDBACK_MS);
  }

  function createButton(icon, labelKey, doneKey, action) {
    const button = document.createElement("button");
    const label = t(labelKey);
    button.type = "button";
    button.className = "yttx-button";
    button.dataset.icon = icon;
    button.setAttribute("aria-label", label);
    button.append(yttxIcons.create(icon));
    const show = () => button.classList.contains("yttx-feedback") || showTooltip(button, label);
    const hide = () => button.classList.contains("yttx-feedback") || hideTooltip();
    button.addEventListener("mouseenter", show);
    button.addEventListener("focus", () => button.matches(":focus-visible") && show());
    button.addEventListener("mouseleave", hide);
    button.addEventListener("blur", hide);
    button.addEventListener("click", async () => {
      try {
        await action(await readTranscript({ autoOpen: false }));
        showFeedback(button, "check", t(doneKey));
      } catch (error) {
        console.error("[YouTube transcription]", error);
        showFeedback(button, "error", t(error.messageKey ?? "errorGeneric"));
      }
    });
    return button;
  }

  function decoratePanels() {
    for (const panel of document.querySelectorAll(PANEL)) {
      const container = panel.querySelector("ytd-engagement-panel-title-header-renderer #title-container");
      const title = container?.querySelector("#title");
      if (!title || container.querySelector(".yttx-actions")) continue;

      const actions = document.createElement("div");
      actions.className = "yttx-actions";
      actions.append(
        createButton("copy", "actionCopy", "statusCopied", (text) => navigator.clipboard.writeText(text)),
        createButton("export", "actionExport", "statusExported", download)
      );
      container.classList.add("yttx-title-row");
      title.after(actions);
    }
  }

  // YouTube is a single-page app that re-renders panel headers at any time.
  // Batch the checks to one per frame, so the observer stays cheap.
  let scheduled = false;
  new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      decoratePanels();
    });
  }).observe(document.documentElement, { childList: true, subtree: true });
  decoratePanels();

  // --- Requests from the toolbar popup ---

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type !== "yttx:run") return;
    readTranscript({ autoOpen: true })
      .then((text) => {
        if (message.action === "export") download(text);
        // The popup writes to the clipboard itself: the page has no user
        // gesture at this point, so a write from here would be refused.
        sendResponse({ ok: true, text: message.action === "copy" ? text : undefined });
      })
      .catch((error) => {
        console.error("[YouTube transcription]", error);
        sendResponse({ ok: false, error: error.messageKey ?? "errorGeneric" });
      });
    return true;
  });
})();
