# Transcript Copy & Export for YouTube (Chrome extension)

Copy the transcription of a YouTube video to the clipboard, or export it as a `.txt` file, in one click.

- **In the transcript panel:** open the transcript of a video ("Show transcript" in the description). Two icon buttons appear next to the panel title: copy to the clipboard, and export as a `.txt` file. They use YouTube's own colors, so they follow the light and dark themes.
- **Ask an AI to summarize:** a third button in the panel, and a third item in the toolbar menu, opens a list of AI chats: ChatGPT, Claude, Gemini, Grok and Perplexity. The chosen AI opens in a new tab with the transcript attached as a `.txt` file and the prompt "Please summarize this video." typed in (in the browser language). The message is **not** sent. The first time you choose an AI, a small window explains why the extension needs access to that AI site, and then Chrome asks for that permission. If you decline, nothing happens and copy and export keep working. If you are not signed in to that AI, the prompt is typed and a notice asks you to sign in; after you sign in in that tab, the file is attached automatically (for up to 10 minutes).
- **From the toolbar:** click the extension icon on a video page and choose "Copy transcription to clipboard" or "Export transcription as .txt file". If the transcript panel is closed, the extension opens it, reads it, and closes it again.

The text has one transcript line per line. Chapter titles, when the video has chapters, are kept as separate lines. The `.txt` file is named after the video title.

The extension is translated into 44 locales and follows the language of the browser.

## Privacy

The extension reads the transcript from the YouTube page that is open in the tab. It uses no analytics and sends no data anywhere, with one exception that you start yourself: when you choose an AI in "Ask an AI to summarize", the transcript is attached in that AI's chat page. Until it is attached, the transcript is kept in the browser's session storage for that tab; it is deleted after the attachment, when the tab closes, or after 10 minutes.

## Development

Plain JavaScript, HTML and CSS. No build step.

```
src/                  the extension (load this folder in Chrome)
  manifest.json
  content.js/.css     buttons in the transcript panel, transcript reader
  popup.html/.css/.js toolbar menu
  icons.js            line icons shared by the page and the popup
  ai-sites.js         the AI chats: address and message box selector
  ai-content.js/.css  runs on the AI sites: attaches the file, types the prompt
  background.js       asks for the AI site permission, opens the AI tab, keeps the transcript until it is attached
  permission.*        window that explains the AI site permission before Chrome asks for it
  _locales/           translations (chrome.i18n)
  icons/              toolbar and store icons (generated)
assets/icon-master.svg  source of the toolbar icon
scripts/build-icons.sh  renders the PNG icons (needs ImageMagick)
scripts/pack.sh         zips src/ into dist/ for the Chrome Web Store
```

To try it locally:

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select the `src` folder.
3. Open a YouTube video. After a code change, click the reload icon of the extension and reload the YouTube tab.

To add an AI, add an entry to `src/ai-sites.js` and its address to `optional_host_permissions` in `src/manifest.json`.

To add a language, add `src/_locales/<locale>/messages.json` with the same keys as `src/_locales/en/messages.json`.

## Release

1. Increase `version` in `src/manifest.json`.
2. Run `scripts/pack.sh`.
3. Upload `dist/youtube-transcription-<version>.zip` in the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole).

## License

[MIT](LICENSE). The icons are original work and are covered by the same license.
