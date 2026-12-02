# Chrome Web Store listing

Copy these values into the [Developer Dashboard](https://chrome.google.com/webstore/devconsole). The name and the short description come from `src/_locales/*/messages.json` and are translated automatically.

## Store listing

**Category:** Tools
**Language:** English (the 44 locales in the package are listed automatically)

**Description** (English):

```
Copy the transcription of any YouTube video, export it as a .txt file, or open it in an AI chat to summarize it, in one click.

HOW IT WORKS
• Open a video and click "Show transcript" in the description.
• Three small buttons appear next to the "Transcript" title:
  – Copy the transcription to the clipboard
  – Export the transcription as a .txt file, named after the video
  – Ask an AI to summarize: choose ChatGPT, Claude, Gemini, Grok or Perplexity
• The same options are in the extension's toolbar menu. From there, you do not even need to open the transcript panel first.

ASK AN AI TO SUMMARIZE
The chosen AI opens in a new tab with the transcript attached as a .txt file and a short prompt typed in. The message is never sent: you review it and click Send yourself. The first time you choose an AI, the extension explains why it needs access to that site, and Chrome asks for your permission. If you decline, copy and export keep working.

PRIVACY
• No account, no server, no analytics, no ads.
• The extension reads only the transcript of the video you have open.
• The transcript goes only where you send it: your clipboard, your downloads folder, or the AI chat you choose.
• Nothing is stored after use. Open source: https://github.com/cmelero96/youtube-transcription

LANGUAGES
The extension follows the language of your browser and is available in 44 languages.
```

Do not add a "not affiliated with …" line or a list of brand names: the store rejected version 1.0.0 for "keyword spam" because of such a line (reference "Yellow Argon", 2 December 2026). The screenshot credit is in the README.

**Images:**
- Store icon (128×128): `src/icons/icon128.png`
- Screenshots (1280×800): `store/screenshot-1-copy-export.png` … `store/screenshot-5-themes.png`
- Small promo tile (440×280): `store/promo-small-440x280.png`

**Official URL / homepage:** https://github.com/cmelero96/youtube-transcription
**Support URL:** https://github.com/cmelero96/youtube-transcription/issues

## Privacy practices

**Single purpose:**
```
Get the transcript of the YouTube video that is open in the tab, so the user can copy it, save it as a .txt file, or attach it to an AI chat of their choice to summarize it.
```

**Permission justifications:**

| Permission | Justification |
|---|---|
| `scripting` | Adds the transcript buttons to YouTube tabs that were open before installation, and attaches the transcript in the AI chat tab that the extension opens at the user's request. |
| `storage` | Keeps the transcript in session storage for the AI chat tab that the extension opened, until it is attached (at most 10 minutes). Nothing is stored permanently. |
| `alarms` | Deletes waiting transcripts from session storage after 10 minutes. |
| Host permission `https://www.youtube.com/*` | Reads the transcript panel of the open video and adds the copy, export and "ask an AI" buttons to it. |
| Optional host permissions (chatgpt.com, claude.ai, gemini.google.com, grok.com, www.perplexity.ai) | Requested only when the user chooses that AI. Used only in the new chat tab that the extension opens, to attach the transcript file and type the prompt. The message is never sent by the extension. |

**Remote code:** No, I am not using remote code.

**Data usage** — collected or used: tick only **Website content** (the transcript of the video that the user chose). Explanation if asked:
```
The transcript of the open YouTube video. It is used only to copy it, save it as a file, or attach it to the AI chat that the user chooses. The developer never receives it.
```

Certify all three:
- I do not sell or transfer user data to third parties, outside of the approved use cases.
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose.
- I do not use or transfer user data to determine creditworthiness or for lending purposes.

**Privacy policy URL:** https://github.com/cmelero96/youtube-transcription/blob/main/PRIVACY.md

## Distribution

Visibility: Public. Regions: all regions.
