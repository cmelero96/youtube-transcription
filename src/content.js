(() => {
  // The popup injects this file again when the page was open before the
  // extension was installed, so a second copy must do nothing.
  if (globalThis.yttxContentLoaded) return;
  globalThis.yttxContentLoaded = true;

  const t = (key) => chrome.i18n.getMessage(key);

  // YouTube serves two transcript layouts: the "modern" view model one and the
  // older Polymer one, so every selector below lists both variants. Both live
  // in an engagement panel, usually with a target id that mentions
  // "transcript" — but on some videos the panel has no target id at all, so a
  // panel that holds transcript lines counts too.
  const PANEL = "ytd-engagement-panel-section-list-renderer";
  const SEGMENT = "transcript-segment-view-model, ytd-transcript-segment-renderer";
  const isTranscriptPanel = (panel) =>
    (panel.getAttribute("target-id") ?? "").includes("transcript") || Boolean(panel.querySelector(SEGMENT));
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
      .replace(/[\\/:*?"<>|\u0000-\u001f\u007f‎‏‪-‮⁦-⁩]/g, " ")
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

  function createButton(icon, labelKey, onClick) {
    const button = document.createElement("button");
    const label = t(labelKey);
    button.type = "button";
    button.className = "yttx-button";
    button.dataset.icon = icon;
    button.setAttribute("aria-label", label);
    button.append(yttxIcons.create(icon));
    const busy = () => button.classList.contains("yttx-feedback") || button.getAttribute("aria-expanded") === "true";
    const show = () => busy() || showTooltip(button, label);
    const hide = () => busy() || hideTooltip();
    button.addEventListener("mouseenter", show);
    button.addEventListener("focus", () => button.matches(":focus-visible") && show());
    button.addEventListener("mouseleave", hide);
    button.addEventListener("blur", hide);
    // isTrusted: only a real click or key press of the user counts. A script
    // on the page cannot trigger the extension through these buttons.
    button.addEventListener("click", (event) => event.isTrusted && onClick(button));
    return button;
  }

  /** Runs an action on the transcript and shows its result on the button. */
  async function runWithFeedback(button, doneKey, action) {
    try {
      await action(await readTranscript({ autoOpen: false }));
      showFeedback(button, "check", t(doneKey));
    } catch (error) {
      console.error("[YouTube transcription]", error);
      showFeedback(button, "error", t(error.messageKey ?? "errorGeneric"));
    }
  }

  async function askAi(siteId, text) {
    const response = await chrome.runtime.sendMessage({ type: "yttx:ask-ai", siteId, text, fileName: fileName() });
    if (!response?.ok) throw new TranscriptError(response?.error ?? "errorGeneric");
  }

  // --- AI menu ---

  // Like the tooltip, the menu lives outside the clipped panel header. It goes
  // into <ytd-app>, because YouTube defines its theme colors there.
  let menu;
  let menuButton;

  function closeMenu({ restoreFocus = false } = {}) {
    if (!menu) return;
    menu.remove();
    menu = undefined;
    menuButton.setAttribute("aria-expanded", "false");
    if (restoreFocus) menuButton.focus();
    document.removeEventListener("pointerdown", onOutsidePointer, true);
  }

  function onOutsidePointer(event) {
    if (!menu.contains(event.target) && !menuButton.contains(event.target)) closeMenu();
  }

  function onMenuKeydown(event) {
    const items = [...menu.querySelectorAll("[role='menuitem']")];
    const index = items.indexOf(document.activeElement);
    const moves = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: items.length - 1 };
    if (event.key in moves) {
      event.preventDefault();
      items[(moves[event.key] + items.length) % items.length].focus();
    } else if (event.key === "Escape") {
      event.preventDefault();
      closeMenu({ restoreFocus: true });
    } else if (event.key === "Tab") {
      closeMenu({ restoreFocus: true });
    }
  }

  function openMenu(button) {
    if (menu) {
      const wasOpenHere = menuButton === button;
      closeMenu();
      if (wasOpenHere) return;
    }
    hideTooltip();
    menuButton = button;
    menu = document.createElement("div");
    menu.className = "yttx-menu";
    menu.setAttribute("role", "menu");
    menu.setAttribute("aria-label", t("actionAskAi"));
    for (const site of yttxAiSites) {
      const item = document.createElement("button");
      item.type = "button";
      item.className = "yttx-menu-item";
      item.setAttribute("role", "menuitem");
      item.textContent = site.name;
      item.addEventListener("click", (event) => {
        if (!event.isTrusted) return;
        closeMenu({ restoreFocus: true });
        runWithFeedback(button, "statusOpeningAi", (text) => askAi(site.id, text));
      });
      menu.append(item);
    }
    menu.addEventListener("keydown", onMenuKeydown);
    (document.querySelector("ytd-app") ?? document.body).append(menu);

    const rect = button.getBoundingClientRect();
    menu.style.top = `${rect.bottom + 4}px`;
    if (getComputedStyle(button).direction === "rtl") {
      menu.style.right = `${document.documentElement.clientWidth - rect.right}px`;
    } else {
      menu.style.left = `${rect.left}px`;
    }
    button.setAttribute("aria-expanded", "true");
    menu.querySelector("[role='menuitem']").focus();
    document.addEventListener("pointerdown", onOutsidePointer, true);
  }

  addEventListener("scroll", (event) => menu && !menu.contains(event.target) && closeMenu(), { capture: true, passive: true });

  // --- Buttons in the transcript panel header ---

  function decoratePanels() {
    for (const panel of document.querySelectorAll(PANEL)) {
      if (!isTranscriptPanel(panel)) continue;
      const container = panel.querySelector("ytd-engagement-panel-title-header-renderer #title-container");
      const title = container?.querySelector("#title");
      if (!title || container.querySelector(".yttx-actions")) continue;

      const aiButton = createButton("sparkle", "actionAskAi", openMenu);
      aiButton.setAttribute("aria-haspopup", "menu");
      aiButton.setAttribute("aria-expanded", "false");

      const actions = document.createElement("div");
      actions.className = "yttx-actions";
      actions.append(
        createButton("copy", "actionCopy", (button) =>
          runWithFeedback(button, "statusCopied", (text) => navigator.clipboard.writeText(text))
        ),
        createButton("export", "actionExport", (button) => runWithFeedback(button, "statusExported", download)),
        aiButton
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
      .then(async (text) => {
        if (message.action === "export") download(text);
        if (message.action === "ai") await askAi(message.siteId, text);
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
