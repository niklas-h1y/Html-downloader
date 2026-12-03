# HTML Downloader

A Manifest V3 browser extension for saving the current page or its largest visible iframe, including accessible CSS, JavaScript and JSON resources.

## Install (Chrome / Chromium / Edge)

1. Download or clone this repository.
2. Open the browser's extensions page.
3. Enable **Developer mode**.
4. Choose **Load unpacked** and select this repository folder.
5. Pin **HTML Downloader** to the toolbar.

## Use

1. Open a page you are allowed to archive.
2. Click the extension icon and select the browser tab.
3. Choose **Whole page** or **Nearest visible iframe**.
4. Click **Download HTML + assets**.

Files are saved separately under `Downloads/HTML Downloader/`, with the HTML file and an `assets/` folder containing accessible linked stylesheets, scripts, preload resources and JSON resources detected from resource timing entries.

## Blob URL iframe support

The extension selects the largest visible iframe and resolves it to its browser frame ID. A `blob:` iframe can be captured when the browser exposes it as an injectable frame and its document is accessible to the extension. Sandboxed, inaccessible or cross-origin frames may not be readable. Resource requests blocked by CORS, authentication or site policy are skipped.

## Scope and limitations

This captures client-side material exposed to the browser. It cannot retrieve server-side source code, private backend files, or resources the browser is not permitted to read. Downloads are saved as separate files rather than a ZIP archive. Only use it on content you have permission to save.
