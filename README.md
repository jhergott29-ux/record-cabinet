# Record Cabinet

My vinyl collection as a phone app, styled after the record cabinet I built. Tap a drawer to flip through it, search and filter, open an album for its tracklist and a Spotify link, and rearrange the drawers.

**Install on iPhone:** open the site in Safari, tap Share, then Add to Home Screen.

- `index.html` is the app, `store.js` is on-device storage and backup, `sw.js` makes it work offline.
- `albums.json` is the starting collection and `tracks.json` the tracklists. `albums.json` is read once, on first open. After that, changes live on the device.
- Cover images are not in this repo. Load them from a zip under "Covers and backup".
