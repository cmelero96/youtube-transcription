# Privacy policy — Transcript Copy & Export for YouTube

Last updated: 2 December 2026

This extension has no server and no analytics. The developer does not receive, collect, store, sell or share any data from its users.

## What the extension accesses

- **YouTube video pages** (`www.youtube.com`): the extension reads the transcript panel of the video that is open in the tab, and the title of that video. It does this only when you use one of its buttons.
- **AI chat sites you choose** (ChatGPT, Claude, Gemini, Grok, Perplexity): only when you choose "Ask an AI to summarize" and give the permission for that site. The extension then uses the access only in the new chat tab that it opens for you, to attach the transcript as a `.txt` file and type a prompt. It does not read your conversations or any other content of those sites.

## Where the transcript goes

- **Copy:** to your clipboard.
- **Export:** to a `.txt` file in your downloads folder.
- **Ask an AI to summarize:** to the AI site that you chose. That site receives the file as soon as it is attached, before you send the message, and handles it under its own privacy policy. The extension never sends the message.

## Temporary storage

Until the file is attached, the transcript is kept in the browser's session storage, linked to that one tab. It is deleted after the attachment, after 3 attempts, after 10 minutes, when the tab closes, or when the browser closes. Nothing else is stored.

## Permissions

- `www.youtube.com`: read the transcript panel and add the buttons.
- `scripting`: put the buttons into YouTube tabs that were open before the extension was installed, and attach the transcript in the AI chat tab.
- `storage`: keep the transcript for the AI chat tab until it is attached (session storage only).
- `alarms`: delete waiting transcripts after 10 minutes.
- Optional access to the five AI sites: asked for the first time you choose that AI; you can remove it at any time in the extension's settings.

## Contact

Open an issue at https://github.com/cmelero96/youtube-transcription/issues.
