# Character Card Studio

> Character Card Studio is a free, local-first browser editor for Character Card V3 (CCv3) cards and lorebooks. Import V2 or V3 cards from PNG, JSON or CHARX; edit every CCv3 field and lorebook entry without dropping data; manage embedded images, audio and video; and export CHARX, V3 JSON or V3 PNG with all assets bundled inside the archive. No account, installation or server uploads — everything stays on your device. The editor works in any modern browser, including mobile, with compatibility modes for SillyTavern and RisuAI.

Base URL: https://character-card-studio.cc/

### Key facts

- Canonical app: https://character-card-studio.cc/
- Free and open source under AGPL-3.0: https://github.com/bigsombar/character-card-studio
- Fully client-side: no backend, no account, no telemetry. Cards and media are stored in IndexedDB in the visitor's browser, so the studio keeps working offline and drafts never leave the machine.
- JavaScript and IndexedDB are required; the editor is not server-rendered.
- There is no public API, no MCP server and no account system. This is a web UI for people, not a callable service.
- Current release notes: https://github.com/bigsombar/character-card-studio/releases

### What it does

- Full CCv3 editing: every field, including alternate and group greetings, system prompts, multilingual creator notes, source links and advanced JSON.
- A real lorebook workspace: entries, keys, secondary keys, regex triggers, insertion order, priorities, position and per-entry extensions, without hand-editing JSON.
- Media that travels with the card: add, preview, replace and compress images, audio and video, then export a CHARX archive with all of it inside.
- Exports for every workflow: CHARX, V3 JSON or V3 PNG, validated before export, with compatibility modes for SillyTavern and RisuAI.
- Old cards still work: V2 PNG and JSON imports are converted to V3 automatically.
- PNG imports validate the embedded `ccv3`/`chara` chunk (signature, length, CRC-32); CHARX imports reject zip-slip, zip bombs and encrypted archives.

### Why local-first

Everything runs in the browser and stays on the device: no account, no install, no backend, no telemetry. Cards and media live in IndexedDB, so the studio works offline and your drafts never leave your machine. There is no backend to upload to and no analytics. Export a backup before clearing site data.
