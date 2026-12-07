# YouTube Focus Guard

A Manifest V3 browser extension for Brave / Chromium browsers that keeps YouTube distraction-free:

- **Blocks YouTube Shorts**: Hides Shorts shelves, cards, sidebar links, and redirects `/shorts/...` URLs back to `https://www.youtube.com/`.
- **Removes Recommended Feeds & Search**: Hides the home page feed, watch page recommended sidebar/endscreens (while keeping subscriptions, playlists, history, and live chat intact), search autocomplete suggestions, and recommended shelves on search results ("People also watched", "For you", "People also search for").
- **Anti-Clickbait Thumbnails**: Replaces video thumbnails with YouTube's auto-generated start-of-video frame (`hq1.jpg`), falling back if unavailable (e.g., live streams).
- **Frictioned Disable / 1-Click Enable**:
  - Enabling protection takes a single click.
  - Disabling protection requires waiting **30 seconds** before a fresh **8-letter code** is generated and displayed, and typing that code to confirm.

## Install in Brave

1. Open `brave://extensions` in Brave.
2. Enable **Developer mode** (toggle in the top-right corner).
3. Click **Load unpacked**.
4. Select the `/home/sirnike/youtube-focus-extension` folder.
