// The AI chats offered in "Ask an AI to summarize". Shared by the YouTube
// content script, the popup, the background worker and the AI site script.
// Guarded global, because a page can load this file twice.
globalThis.yttxAiSites ??= [
  {
    id: "chatgpt",
    name: "ChatGPT",
    url: "https://chatgpt.com/",
    hosts: ["chatgpt.com"],
    editor: "#prompt-textarea, #mobile-composer-prompt, [contenteditable='true'], textarea",
  },
  {
    id: "claude",
    name: "Claude",
    url: "https://claude.ai/new",
    hosts: ["claude.ai"],
    editor: "[data-testid='chat-input'], [contenteditable='true']",
  },
  {
    id: "gemini",
    name: "Gemini",
    url: "https://gemini.google.com/app",
    hosts: ["gemini.google.com"],
    editor: "rich-textarea [contenteditable='true'], [contenteditable='true'], textarea",
  },
  {
    id: "grok",
    name: "Grok",
    url: "https://grok.com/",
    hosts: ["grok.com"],
    editor: "[contenteditable='true'], textarea",
  },
  {
    id: "perplexity",
    name: "Perplexity",
    url: "https://www.perplexity.ai/",
    hosts: ["www.perplexity.ai", "perplexity.ai"],
    editor: "[contenteditable='true'], textarea",
  },
];
