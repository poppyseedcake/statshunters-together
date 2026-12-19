# SH Together

![SH Together logo](assets/sh-together-logo.png)

SH Together is an independent browser extension based on StatsHunters. It uses
the StatsHunters 3.4.6 tile overlay and its full list of supported
route planners, including BikeRouter, Strava, Komoot, Ride with GPS, Garmin,
Mapy.com, GPX Studio, and Tempelo.

Read the [privacy policy](PRIVACY.md) for details on local storage, background
refreshes, and the data available to route planner pages.

## Add a friend's tiles

In **Friends’ tiles**, paste a StatsHunters Share Link with the heatmap enabled.
Enter a name if you like, then select **Add friend**. Each profile has its own
color, visibility checkbox, tile count, and last successful import time.
Use the color swatch next to a profile to change its map color.
Hover over a friend's row or focus its checkbox to show the **Refresh** and
**Remove** icons. Hover over the name to see it in full.

SH Together checks for stale friend tiles at browser startup and every 15
minutes while the browser is running. It refreshes profiles whose last
successful import is at least 12 hours old. If a refresh fails, the extension
keeps the previous tiles and tries again at the next check.

The extension stores names and share codes locally. The planner gets the
enabled layers with their colors and coordinates.

**Show friends’ tiles** switches between the original StatsHunters colors
and the shared view. In the shared view, **You** is the first profile and its
color applies to all of your visited tiles in individual mode.

**Map mode** offers individual colors, tiles missing for everyone, tiles
missing for at least one person, and tiles visited by everyone. In individual
mode, each tile uses the colors of the selected profiles that visited it.
**Missing for at least one person** uses the colors of the selected profiles
that are missing each tile. When several profiles match a tile, it is split
into equal colored bands. Comparison modes use the enabled friends
and your personal tiles when **You** and **Show tiles** are enabled. Zoom in
to highlight missing tiles in the visible area.

Open the popup while planning a route to see **New tiles on route**. A tile
counts as new for a person when that person's saved data does not contain it.
Each tile is counted once per route. Your count uses the current personal
activity filters. Friends’ counts use the data from their latest share import.

## Local development

In Firefox, open `about:debugging#/runtime/this-firefox`, choose **Load Temporary
Add-on**, and select `manifest.json`. Open a supported planner such as
[BikeRouter](https://bikerouter.de/) or [GPX Studio](https://gpx.studio/) in that
Firefox profile. Keep the official extension disabled in the test profile so
that only one overlay runs on the page.

Enter your own StatsHunters API code under **API Settings** to show your tiles.
The extension keeps the code in local storage and sends it only to StatsHunters
from its background script. If you upgrade from an earlier version, the
extension moves the saved code out of Firefox Sync and clears the old caches.
Use **Remove code** to disconnect your own account on this device.

For regression tests, linting, and packaging, run:

```sh
node --test
npx --yes web-ext lint
npx --yes web-ext build --overwrite-dest
```

## Chrome

Build the Manifest V3 version for Chrome 148 or later:

```sh
node scripts/build-chrome.cjs
```

In `chrome://extensions`, enable **Developer mode**, select **Load unpacked**,
and choose `web-ext-artifacts/chrome-unpacked`. Reload any open planner tabs.
Chrome stores its own API code and profiles, so set them up again after
switching from Firefox.

To package the Chrome build as a ZIP for the Chrome Web Store:

```sh
npx --yes web-ext build --source-dir web-ext-artifacts/chrome-unpacked --filename "sh_together-{version}-chrome.zip" --overwrite-dest
```

## Upstream source

This project is based on StatsHunters 3.4.6 by Stan Ansems. The upstream code
comes from the [Firefox Add-ons release](https://addons.mozilla.org/en-US/firefox/addon/statshunters/versions/)
and is licensed under the [Mozilla Public License 2.0](LICENSE).

The [source archive](https://addons.mozilla.org/firefox/downloads/file/5403511/statshunters-3.4.6.xpi)
has SHA-256 `f81df6fb083b0841ddb03ec59bc6214134d796bc873447b45ba8da891d59087b`.
The import contains the original manifest, HTML, and JavaScript. The original
branding assets and Mozilla package signature were excluded.
