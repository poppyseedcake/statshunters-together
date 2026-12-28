// Render the extension's own popup and Leaflet layers with local sample profiles.
// No account, external planner, or running browser profile is used.
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import { ensureBrowser } from "@remotion/renderer";
import { chromium } from "playwright-core";
import {
  columns,
  crossings,
  riders,
  route,
  stages,
  visits,
} from "./src/ride.ts";

const assets = "public/capture";
const root = resolve("../..");
const read = (file) => readFile(resolve(root, file), "utf8");
const { version } = JSON.parse(await read("manifest.json"));
const profiles = riders.map(({ name, color }, i) => ({
  name,
  color,
  id: name.toLowerCase(),
  enabled: i === 0,
  tiles: visits.flatMap((bits, k) =>
    bits & (1 << i)
      ? [[4545 * 2 + (k % columns), 2775 * 2 + Math.floor(k / columns)]]
      : [],
  ),
}));
const browser = await chromium.launch({
  executablePath: process.env.CHROME || (await ensureBrowser()).path,
});
try {
  await mkdir(assets, { recursive: true });
  const map = await browser.newPage({ viewport: { width: 1280, height: 768 } });
  await map.setContent(
    '<style>body{margin:0}#map{height:768px}</style><div id="map"></div>',
  );
  await map.addStyleTag({ path: "node_modules/leaflet/dist/leaflet.css" });
  await map.addScriptTag({ path: "node_modules/leaflet/dist/leaflet.js" });
  await map.addScriptTag({
    content:
      (await read("statshuntersRouteOverlay.js")) + "\nclearTimeout(timer);",
  });
  await map.evaluate(([own, ...others]) => {
    window.demoTiles = Object.fromEntries(others.map((p) => [p.id, p.tiles]));
    window.routeType = "brouter";
    window.routeMap = L.map("map", {
      zoomControl: true,
      attributionControl: false,
      zoomAnimation: false,
      fadeAnimation: false,
    });
    const center = L.point(4545 * 256 + 640, 2775 * 256 + 384);
    routeMap.setView(routeMap.unproject(center, 13), 13);
    ownAccountConfigured =
      statshuntersMapLoaded =
      statshuntersTilesLoaded =
        true;
    statshuntersOpacity = 10;
    statshuntersShowGrid = true;
    statshuntersTypes.tile.show = statshuntersTypes.newTile.show = true;
    statshuntersTypes.tile.data = own.tiles;
    sharedOwnColor = own.color;
    drawGrid();
  }, profiles);

  // The normal extension scripts handle state changes. Supply the browser APIs
  // they expect with ephemeral storage and a local stand-in for the active tab.
  const panel = await browser.newPage({
    viewport: { width: 266, height: 800 },
    deviceScaleFactor: 2,
  });
  panel.on("pageerror", (err) => {
    throw err;
  });
  await panel.addInitScript({
    content: `
  (()=>{
   const [own,...friends]=${JSON.stringify(profiles)};
   const store={sharedProfiles:friends,sharedOwnColor:own.color};
   const event={addListener(){}};
   localStorage.setItem("popup-open-about-section","false");
   window.browser={
    storage:{onChanged:event,local:{get:async()=>structuredClone(store),set:async values=>Object.assign(store,values)},
      sync:{set:async()=>{},get:(_,cb)=>queueMicrotask(()=>cb({grid:true,cluster:true,newTile:true,showTilesAsOutline:false}))}},
    tabs:{query:async()=>[{}],sendMessage:async()=>window.demoSummary},
    alarms:{onAlarm:event,get:async()=>true},
    runtime:{onStartup:event,onInstalled:event,getManifest:()=>({version:"${version}"}),
     async sendMessage(message){
      if(message.sharedProfile) return updateSharedProfile(message.sharedProfile,message);
      if(message.ownAccount==="tile-stats") return summarizeSharedProfiles([own]).profiles[0];
      return {configured:true};
     }}
   };
   Object.assign(window.chrome ??= {},{storage:browser.storage,runtime:browser.runtime});
   ${await read("sharedProfile.js")}
  })();
 `,
  });
  await panel.goto(pathToFileURL(resolve(root, "options.html")).href);
  await panel.locator("#profile-sam").waitFor();
  const capture = async (name) => {
    const height = await panel
      .locator("#version")
      .evaluate((el) => Math.ceil(el.getBoundingClientRect().bottom + 7));
    await panel.screenshot({
      path: `${assets}/${name}.png`,
      clip: { x: 0, y: 0, width: 266, height },
    });
    return height;
  };
  await map
    .locator(".leaflet-control-zoom")
    .screenshot({ path: assets + "/zoom.png" });
  const states = [];
  for (const [i, stage] of stages.entries()) {
    const control = stage.control && panel.locator(stage.control);
    let target = null;
    if (control) {
      const box = await control.boundingBox();
      target = [box.x + box.width / 2, box.y + box.height / 2];
      await control.hover();
      if (i <= 2) await capture("hover-" + i);
      await control.click();
    }
    const { mode, profiles: friends } = await panel.evaluate(() =>
      browser.runtime.sendMessage({ sharedProfile: "status" }),
    );
    const svg = await map.evaluate(
      ({ mode, friends }) => {
        setSharedProfiles(
          friends
            .filter((p) => p.enabled)
            .map((p) => ({ ...p, tiles: window.demoTiles[p.id] })),
        );
        applySharedMapMode(mode);
        return document.querySelector(".leaflet-overlay-pane svg").innerHTML;
      },
      { mode, friends },
    );
    await writeFile(
      `${assets}/map-${i}.svg`,
      `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="768" viewBox="0 0 1280 768">${svg}</svg>`,
    );
    const height = await capture("panel-" + i);
    states.push({ height, target });
  }
  const { summary, tiles } = await map.evaluate((route) => {
    const coordinates = route.map((p) => {
      const { lng, lat } = routeMap.containerPointToLatLng(p);
      return [lng, lat];
    });
    window.demoLine = L.geoJSON({ type: "LineString", coordinates }).addTo(
      routeMap,
    );
    const summary = summarizeRoute();
    statshuntersTypes.newTile.data = [...collectRouteTiles()].map((key) =>
      key.split("-"),
    );
    drawType("newTile");
    const tiles = overlayState(routeMap)
      .layers.get("newTile")
      .getLayers()
      .map((layer) => {
        const p = routeMap.latLngToContainerPoint(
          layer.getBounds().getCenter(),
        );
        return { x: p.x, y: p.y, shape: layer.getElement().outerHTML };
      });
    return { summary, tiles };
  }, route);
  assert.equal(summary.total, crossings.size);
  assert.deepEqual(
    [summary.own, ...summary.profiles.map((p) => p.count)],
    [6, 8, 8],
  );
  assert.equal(tiles.length, summary.own);
  await panel.mouse.move(0, 0);
  await panel.evaluate((summary) => {
    window.demoSummary = summary;
    return runSharedAction("status");
  }, summary);
  await panel.locator("#route-counts strong").first().waitFor();
  const resultHeight = await capture("summary");
  const highlights = [];
  for (const { x, y, shape } of tiles) {
    const k = Math.floor(x / 128) + columns * Math.floor(y / 128);
    assert.ok(crossings.has(k) && !(visits[k] & 1));
    highlights.push(k);
    await writeFile(
      `${assets}/new-${k}.svg`,
      `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="768" viewBox="0 0 1280 768">${shape}</svg>`,
    );
  }
  // Reuse the popup's visibility action, then pass the saved view to the overlay.
  const toggle = panel.locator("#shared-view-toggle");
  const box = await toggle.boundingBox();
  const toggleTarget = [box.x + box.width / 2, box.y + box.height / 2];
  await toggle.uncheck();
  await panel.locator("#shared-view-controls").waitFor({ state: "hidden" });
  await panel.locator("#route-counts li").nth(1).waitFor({ state: "detached" });
  await panel.mouse.move(0, 0);
  const soloHeight = await capture("solo");
  const { view } = await panel.evaluate(() =>
    browser.runtime.sendMessage({ sharedProfile: "status" }),
  );
  assert.equal(view.enabled, false);
  const solo = await map.evaluate((view) => {
    demoLine.remove(); // Remotion draws the line separately.
    const own = statshuntersTypes.tile.data;
    const visited = new Set(own.map(tileKey));
    const cluster = own.filter(([x, y]) =>
      [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1],
      ].every((p) => visited.has(tileKey(p))),
    );
    // The sample's 3x3 square starts in column 1, row 3. The lower
    // three cluster tiles form its largest connected cluster.
    const x1 = 4545 * 2 + 1,
      y1 = 2775 * 2 + 3;
    const square = getTilesFromSquare({ x1, y1, x2: x1 + 2, y2: y1 + 2 });
    if (!square.every((p) => visited.has(tileKey(p))))
      throw Error("Invalid demo square");
    Object.assign(statshuntersTypes.square, { show: true, data: square });
    Object.assign(statshuntersTypes.maxCluster, {
      show: true,
      data: cluster.filter(([, y]) => y === y1 + 1),
    });
    Object.assign(statshuntersTypes.cluster, {
      show: true,
      data: cluster.filter(([, y]) => y !== y1 + 1),
    });
    window.dispatchEvent(
      new MessageEvent("message", {
        data: { from: "statshunters", key: "sharedView", value: view },
      }),
    );
    return document.querySelector(".leaflet-overlay-pane svg").innerHTML;
  }, view);
  assert.match(solo, /#428CF4/);
  assert.match(solo, /#2CA57E/);
  await writeFile(
    assets + "/map-solo.svg",
    `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="768" viewBox="0 0 1280 768">${solo}</svg>`,
  );
  console.log("New tiles on route", summary);
  await writeFile(
    "src/layout.json",
    JSON.stringify(
      { states, resultHeight, highlights, soloHeight, toggleTarget },
      null,
      2,
    ) + "\n",
  );
} finally {
  await browser.close();
}
