# SH Together demo

**TogetherCaptioned** is the 30-second version with English captions. The last scene turns off **Show friends’ tiles** and displays the classic grid, largest square, cluster and individual tiles. The solo capture uses the same sample history and the extension's own rendering code. The animated route and counters are the same explanatory graphics as in TogetherLive.

**Together** is an 18-second silent Remotion demonstration at 1920 × 1152, 30 fps. It shows two saved riders being selected, all four map modes, a sample route in **Missing for at least one person** and the **New tiles on route** popup.

**TogetherLive** is the 19.2-second version with animated rider counts. The route, tile highlights, counters and finish flag are explanatory graphics in the video. The final popup is the actual extension UI. Each rider earns a point only on the first crossing of a tile absent from their history.

The archived MP4s are `sh-together-v1.mp4` (original), `sh-together-v2.mp4` (cycling poster), `sh-together.mp4` (Together), `sh-together-v4.mp4` (TogetherLive) and `sh-together-v5.mp4` (TogetherCaptioned).

## Preview and render

Use Node 22.13+ or 24 in this directory.

```sh
npm ci
npm test
npm run lint
npm run dev
```

Select **TogetherCaptioned**, **TogetherLive** or **Together** in Remotion Studio. To export previews without replacing the archives, run

```sh
npx remotion render TogetherCaptioned out/captioned.mp4 --image-format=png --crf=16
npx remotion ffmpeg -i out/captioned.mp4 -c copy -movflags +faststart out/captioned-web.mp4
npx remotion render Together out/together.mp4 --image-format=png --crf=16
npx remotion render TogetherLive out/live.mp4 --image-format=png --crf=16
npx remotion ffmpeg -i out/live.mp4 -c copy -movflags +faststart out/live-web.mp4
```

## Refresh the captures

Run `npm run capture` after changing the popup, the overlay or the sample data. The command uses an isolated Chromium instance, either Remotion's browser or the executable specified by `CHROME`. It regenerates `public/capture/` and `src/layout.json`.

- The popup uses the repository's `options.html`, scripts and styles. Local fixtures stand in for browser storage, the account and the active tab. No shared links or account credentials are needed.
- The extension's own overlay renders the layers on Leaflet. The grid and **Show new route** are enabled. Yellow highlights mark tiles that are new for **You**. The popup gets the extension's route summary when reopened.
- Remotion animates the pointer, line and timing of tile updates. The route and rider histories are illustrative. This is not a screen recording of a live planner.
- In `src/ride.ts`, each tile uses one bit per rider (You = 1, Alex = 2, Sam = 4). The tests check edge connectivity for each rider and reject corner-only contacts.

The basemap uses cached zoom-13 tiles around Kraków from [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Keep attribution visible when embedding the demo.
