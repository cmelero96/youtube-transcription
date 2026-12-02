// Shared by the content script and the popup. The page can load this file twice
// (manifest injection, then a fallback injection from the popup), so it writes to
// a guarded global instead of a top-level const.
globalThis.yttxIcons ??= (() => {
  const NS = "http://www.w3.org/2000/svg";

  // Original line icons on a 24x24 grid. They use currentColor, so they follow
  // the text color of YouTube's light and dark themes.
  const shapes = {
    copy: [
      ["rect", { x: 9, y: 9, width: 11, height: 11, rx: 2 }],
      ["path", { d: "M15 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h3" }],
    ],
    export: [
      ["path", { d: "M12 4v10.5" }],
      ["path", { d: "M7.5 10 12 14.5 16.5 10" }],
      ["path", { d: "M5 15.5V18a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-2.5" }],
    ],
    sparkle: [
      ["path", { d: "M10 3.5c.6 3.6 2.4 5.4 6 6-3.6.6-5.4 2.4-6 6-.6-3.6-2.4-5.4-6-6 3.6-.6 5.4-2.4 6-6Z" }],
      ["path", { d: "M17.5 14.5c.3 1.7 1 2.4 2.5 2.7-1.5.3-2.2 1-2.5 2.8-.3-1.8-1-2.5-2.5-2.8 1.5-.3 2.2-1 2.5-2.7Z" }],
    ],
    chevron: [["path", { d: "m8 10 4 4 4-4" }]],
    check: [["path", { d: "M5 12.5 9.5 17 19 7.5" }]],
    error: [
      ["circle", { cx: 12, cy: 12, r: 8 }],
      ["path", { d: "M12 8v4.5" }],
      ["path", { d: "M12 16h.01" }],
    ],
  };

  /** Builds an icon with DOM calls, because YouTube enforces Trusted Types on innerHTML. */
  function create(name, size = 24) {
    const svg = document.createElementNS(NS, "svg");
    const attrs = {
      viewBox: "0 0 24 24",
      width: size,
      height: size,
      fill: "none",
      stroke: "currentColor",
      "stroke-width": 1.75,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
      focusable: "false",
    };
    for (const [key, value] of Object.entries(attrs)) svg.setAttribute(key, value);
    for (const [tag, shapeAttrs] of shapes[name]) {
      const el = document.createElementNS(NS, tag);
      for (const [key, value] of Object.entries(shapeAttrs)) el.setAttribute(key, value);
      svg.append(el);
    }
    return svg;
  }

  return { create };
})();
