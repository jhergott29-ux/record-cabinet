# Record Cabinet

My vinyl collection as a phone app, styled after the record cabinet I built. Tap a drawer to flip through it, search and filter, open an album for its tracklist and a Spotify link, and rearrange the drawers.

**Install on iPhone:** open the site in Safari, tap Share, then Add to Home Screen.

- `index.html` is the app, `store.js` is on-device storage and backup, `sw.js` makes it work offline.
- `albums.json` is the starting collection and `tracks.json` the tracklists. `albums.json` is read once, on first open. After that, changes live on the device.
- Wishlist: paste a Spotify album link to add a record to buy. The title and cover come from Spotify, and artist suggestions come from MusicBrainz. Like other edits, it is kept on the device.
- Lights: a WLED strip can follow the cover colors. The app publishes to the strip's MQTT device topic through HiveMQ's public broker. The topic is kept on the device, not in this repo.
- `spotify.json` links each record to Spotify. Album art loads from Spotify's servers, so no cover images are stored in this repo.
