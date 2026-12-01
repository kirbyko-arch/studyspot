# StudySpot app

An installable phone web app (PWA). No accounts; everything is saved only on the phone. Works with no internet after the first visit.

## Install on iPhone
1. Open the app link in **Safari** (not Chrome or the Instagram/LINE in-app browser).
2. Tap the **Share** button (square with an up arrow) at the bottom.
3. Scroll down and tap **Add to Home Screen**, then **Add**.
4. Open StudySpot from the new icon. The first time you tap "Use my location", allow location.

## Install on Android
1. Open the app link in **Chrome**.
2. Tap **Install** if a banner appears, or tap the **⋮** menu (top right) then **Add to Home screen** / **Install app**.
3. Open StudySpot from the new icon.

## What works
- Spots list sorted by distance after a one-time location check (no tracking).
- Add, edit and delete spots: outlets, Wi-Fi, seats, prep tag, energy fit, YouBike start/end docks, landmark notes.
- Pin a spot by tapping "📍 I'm here" while at it, or by pasting a Google Maps link that contains coordinates.
- "Open in Google Maps" hands off bike directions.
- "Studied here today" log with a weekly view.
- Backup / restore (Log tab) so data survives a phone change.

## Files
index.html, app.js (all logic), sw.js (offline cache), manifest.webmanifest, icons/.
When you change app.js or index.html, bump `VERSION` in sw.js so phones pick up the update.
