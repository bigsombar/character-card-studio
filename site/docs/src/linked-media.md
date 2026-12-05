# Linked media and remote files

**Turn remote image links into files inside the card.** Cards copied from the web often reference `https://…` images in their text. Linked media downloads those files into the card so the result is self-contained.

<a href="/docs/media/editor-tools.png"><img src="/docs/media/editor-tools.png" width="860" alt="Tools section with find and replace, emphasis cleanup and linked media"></a>

## What gets scanned

The scanner reads every text field that can reach the prompt:

- description, personality, scenario;
- first message, alternate greetings, group greetings, example messages;
- creator notes and multilingual creator notes;
- system prompt and post-history instructions;
- every lorebook entry's content.

It recognises:

- Markdown images — `![alt](https://…)`;
- HTML `<img>`, `<audio>`, `<video>` and `<source>` tags;
- BBCode `[img]https://…[/img]`;
- bare URLs that end in a supported media extension.

Only **HTTPS** links are considered. `http://` links are left alone.

## How to download linked media

1. Open **Tools → Linked media**.
2. Review the list of found links.
3. Click **Download linked media**.
4. Watch the per-file progress. Failed links stay in the list with a **Retry** action.
5. Click **Replace links with local assets** when the batch is done.

Files download up to four at a time. Each file becomes an asset with a deterministic name, so running the same import twice reuses the existing local file instead of duplicating it. Finished links are rewritten to `embeded://`.

## CORS, failures and the proxy fallback

A browser can only download a file directly when the host allows it (CORS). When a host blocks the request:

- the direct download fails after a header/body timeout and is reported;
- you can enable **third-party proxies for CORS-protected media** in the same Tools panel.

The proxy fallback is deliberately gated:

- it is **off** by default;
- enabling it requires a one-time confirmation of the risks;
- it tries a set of public CORS/image services;
- each service has its own size caps and some cannot handle audio/video or animated GIFs;
- **the proxy can see the requested URL and the file contents**.

> **Caution**
>
> Use the proxy fallback only for media you trust and only when a direct download is impossible. Never route private or authenticated URLs through a public proxy.

## Import-time prompt

If an imported card contains remote media links, the editor offers the same flow right after import:

- **Download now** starts the scan and download;
- **Skip for now** leaves the links as they are.

The import dialog intentionally does **not** offer the proxy toggle; that lives in Tools, after you have seen the risk notice.

## Good practice

- Prefer original files over thumbnails or preview images.
- Check licensing before embedding third-party art.
- After downloading, run **Assets → Compress images** if the new files are large.
- Export a CHARX and re-import it once to confirm the links resolve.

## Related

[Assets and media](/docs/assets-and-media) · [Privacy and local data](/docs/privacy-and-local-data) · [Exporting cards](/docs/exporting-cards) · [Troubleshooting](/docs/faq-and-troubleshooting)
