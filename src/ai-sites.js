// The AI chats offered in "Ask an AI to summarize". Shared by the YouTube
// content script, the popup, the background worker, the permission window and
// the AI site script. Guarded global, because a page can load this file twice.
//
// `paths` lists the new-chat pages. The transcript is attached only there,
// never in an existing conversation, a project or a settings page.
// `editor` matches only the main message box of the site.
globalThis.yttxAiSites ??= [
  {
    id: "chatgpt",
    name: "ChatGPT",
    url: "https://chatgpt.com/",
    hosts: ["chatgpt.com"],
    paths: ["/"],
    // Signed in: a ProseMirror box without an id. Signed out: #prompt-textarea.
    editor: "#prompt-textarea, #mobile-composer-prompt, div.ProseMirror[contenteditable='true'][role='textbox']",
  },
  {
    id: "claude",
    name: "Claude",
    url: "https://claude.ai/new",
    hosts: ["claude.ai"],
    paths: ["/new"],
    editor: "[data-testid='chat-input'][contenteditable='true']",
  },
  {
    id: "gemini",
    name: "Gemini",
    url: "https://gemini.google.com/app",
    hosts: ["gemini.google.com"],
    paths: ["/app"],
    editor: "rich-textarea .ql-editor[contenteditable='true']",
  },
  {
    id: "grok",
    name: "Grok",
    url: "https://grok.com/",
    hosts: ["grok.com"],
    paths: ["/"],
    editor: "form [data-query-bar-editor][contenteditable='true']",
  },
  {
    id: "perplexity",
    name: "Perplexity",
    url: "https://www.perplexity.ai/",
    hosts: ["www.perplexity.ai"],
    paths: ["/"],
    editor: "[data-lexical-editor='true'][contenteditable='true']",
  },
];

/** True when `url` is a new-chat page of `site`. */
globalThis.yttxIsNewChatPage ??= (site, url) => {
  try {
    const { protocol, hostname, pathname } = new URL(url);
    return protocol === "https:" && site.hosts.includes(hostname) && site.paths.includes(pathname);
  } catch {
    return false;
  }
};
