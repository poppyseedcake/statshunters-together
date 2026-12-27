# SH Together

[![Get SH Together on the Chrome Web Store](https://img.shields.io/badge/Chrome_Web_Store-1967D2?style=for-the-badge&logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/sh-together/lmiklaceeglmhopfpidleifilokkbbjk)
[![Get SH Together on Firefox Add-ons](https://img.shields.io/badge/Firefox_Add--ons-572AC8?style=for-the-badge&logo=firefoxbrowser&logoColor=white)](https://addons.mozilla.org/firefox/addon/sh-together/)

<img src="assets/sh-together-logo.png" alt="SH Together" width="160" align="right">

Plan a ride that takes everyone somewhere new. SH Together shows your [StatsHunters](https://www.statshunters.com/) explorer tiles alongside your friends’ tiles. Draw a route and open **New tiles on route** to see how many new squares each rider would collect.

**Riding solo?** Turn off **Friends’ tiles → Show friends’ tiles** to restore the classic StatsHunters map and colors. Your friends stay saved for the next group ride.

SH Together is a free, independent fork of StatsHunters for Chrome and Firefox.

[![SH Together demo showing three riders, four map modes, route planning and the return to solo mode](docs/sh-together-preview.gif)](docs/sh-together-v5.mp4)

[Download the 30-second demo in full resolution (MP4, 5.7 MB)](https://raw.githubusercontent.com/poppyseedcake/statshunters-together/main/docs/sh-together-v5.mp4)

The animated counters illustrate how each rider gains new tiles. Open **New tiles on route** after planning to see the totals in the extension.

## Compare tiles on the map

Choose a color for each rider and select who’s joining the ride. In **Individual colors**, stripes show where several riders have visited the same square. In this example, the route crosses 11 tiles. Six are new for you and eight each for Alex and Sam.

![Individual colors with a planned route and new tile counts for three riders](docs/screenshots/individual.png)

Switch to **Missing for everyone** to find squares that would be new for the whole group. On the same route below, the brown squares are the ones nobody has visited.

![The same route with tiles missing for everyone highlighted in brown](docs/screenshots/missing-all.png)

- **Missing for at least one person** shows the colors of riders who still need each tile.
- **Visited by everyone** highlights the squares the whole group has explored.

## Get started

1. Disable the official StatsHunters extension to avoid duplicate overlays.
2. Copy your API code from [StatsHunters settings](https://www.statshunters.com/settings). In SH Together, open **API Settings**, paste the code and select **Save code**. Skip this step if you only want to see friends’ tiles.
3. Ask each friend to [create a share link](#create-a-statshunters-share-link) from their own account. In SH Together, open **Friends’ tiles → Add friend**, paste the link into **StatsHunters share link** and select **Add**.
4. Open or reload a planner such as [BikeRouter](https://bikerouter.de/) or [GPX Studio](https://gpx.studio/). Draw a route and open SH Together to compare counts.

You can also plan on Strava, Komoot, Ride with GPS, Garmin Connect, Mapy.com, Tempelo and other sites listed under **About**.

Your counts use your activity and date filters. Friends’ counts use their latest imports. At browser startup and every 15 minutes, SH Together refreshes any profile whose last import is at least 12 hours old, including hidden profiles. Hover over a friend or focus their checkbox to **Refresh** or **Remove** them.

### Create a StatsHunters share link

Follow these steps to let a friend see your tiles in SH Together.

1. Sign in to StatsHunters, open the [Share page](https://www.statshunters.com/share) and select **Create share link**.
2. Under **Items to share**, check only **Heatmap**. Turn off **Activities** under Heatmap and leave **Tiles** on, as shown below.
3. Set an expiration date if you want to limit access. You can leave **Extra options** unchecked.
4. Select **CREATE**, copy the generated link and send it privately to your friend. Keep your API code to yourself.

<img src="docs/screenshots/create-share-link.png" alt="StatsHunters share settings with Heatmap checked, Activities off and Tiles on" width="462">

[Privacy policy](PRIVACY.md) · [Report an issue](https://github.com/poppyseedcake/statshunters-together/issues)

## Local development

Run commands from the repository root with Node.js and npm installed. Reload planner tabs after loading the extension.

**Firefox** — Open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on** and select `manifest.json`.

**Chrome 148+** — Run `node scripts/build-chrome.cjs`. In `chrome://extensions`, enable **Developer mode**, choose **Load unpacked** and select `web-ext-artifacts/chrome-unpacked`. Rebuild after source changes.

### Test and package

```sh
node --test
npx --yes web-ext lint

# Firefox ZIP
npx --yes web-ext build --overwrite-dest

# Chrome ZIP
node scripts/build-chrome.cjs
npx --yes web-ext build --source-dir web-ext-artifacts/chrome-unpacked --filename "sh_together-{version}-chrome.zip" --overwrite-dest
```

## Upstream and license

Based on [StatsHunters 3.4.6 by Stan Ansems](https://addons.mozilla.org/en-US/firefox/addon/statshunters/versions/), licensed under the [Mozilla Public License 2.0](LICENSE).
Includes the TrailMap loading fix from [StatsHunters 3.4.7](https://addons.mozilla.org/firefox/downloads/file/5436854/statshunters-3.4.7.xpi).

<details>
<summary>Source archive and checksum</summary>

The [Firefox archive](https://addons.mozilla.org/firefox/downloads/file/5403511/statshunters-3.4.6.xpi) provided the original manifest, HTML and JavaScript. The import excluded branding assets and the Mozilla package signature.

SHA-256 `f81df6fb083b0841ddb03ec59bc6214134d796bc873447b45ba8da891d59087b`

</details>
