const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {randomUUID} = require('node:crypto');
const {test} = require('node:test');
const root = process.env.SH_TEST_ROOT || path.join(__dirname, '..');
const copy = value => JSON.parse(JSON.stringify(value));
const pause = () => new Promise(resolve => setImmediate(resolve));
const cur = {x1: 5, y1: 5, x2: 6, y2: 6};
const popup = {url: 'moz-extension://sh/options.html'};
const page = {url: 'https://gpx.studio/'};

function storage(local = {}, sync = {}) {
  const handlers = [];
  function area(values, name) {
    return {
      async get(keys) {
        const requested = typeof keys === 'string' ? [keys] : keys ?? Object.keys(values);
        return copy(Object.fromEntries(requested.filter(key => key in values).map(key => [key, values[key]])));
      },
      async set(items) {
        const changes = {};
        for (const [key, newValue] of Object.entries(items)) {
          changes[key] = {oldValue: values[key], newValue};
          values[key] = copy(newValue);
        }
        queueMicrotask(() => handlers.forEach(handle => handle(changes, name)));
      },
      async remove(keys) {
        const changes = {};
        for (const key of [keys].flat()) {
          if (!(key in values)) continue;
          changes[key] = {oldValue: values[key]};
          delete values[key];
        }
        queueMicrotask(() => handlers.forEach(handle => handle(changes, name)));
      },
    };
  }
  return {local: area(local, 'local'), sync: area(sync, 'sync'), onChanged: {addListener: listener => handlers.push(listener)}, handlers};
}

function context(file, globals) {
  const env = vm.createContext({console, URL, AbortSignal, crypto: {randomUUID}, setTimeout, clearTimeout, ...globals});
  vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), env, {filename: file});
  return env;
}

function background(store, produce) {
  let handle;
  const calls = [];
  context('background.js', {
    browser: {storage: store, runtime: {getURL: () => popup.url, onMessage: {addListener: fn => {handle = fn;}}}},
    statshuntersHost: 'https://test.invalid',
    sharedProfilesReady: Promise.resolve(),
    fetch: async url => {
      calls.push(url.pathname);
      return {ok: true, json: () => produce(url.pathname)};
    },
  });
  return {send: (message, sender = popup) => handle(message, sender), calls};
}

function sharedProfileBackground(store, respond) {
  const listeners = {};
  const event = name => ({addListener: listener => {listeners[name] = listener;}});
  const calls = [];
  let alarm;
  const env = context('sharedProfile.js', {
    browser: {
      storage: store,
      alarms: {
        get: async () => alarm,
        create: async (name, options) => {alarm = {name, ...options};},
        onAlarm: event('alarm'),
      },
      runtime: {onStartup: event('startup'), onInstalled: event('installed'), getPlatformInfo: async () => ({})},
    },
    fetch: url => {
      const code = url.pathname.split('/')[2];
      calls.push(code);
      return respond(code);
    },
  });
  return {
    calls,
    env,
    getAlarm: () => alarm,
    fireAlarm: (name = alarm.name) => listeners.alarm({name}),
    start: () => listeners.startup(),
  };
}

function loader(store, sendMessage = async ({type}) => type === 'ownAccountReady' ? {configured: true, revision: 'original'} : null, manifestVersion = 2) {
  const messages = [];
  const script = {remove() {}};
  const window = Object.assign(new EventTarget(), {
    postMessage: message => messages.push(copy(message)),
  });
  context('statshuntersLoader.js', {
    window, alert() {},
    document: {createElement: () => script, head: {appendChild() {}}},
    browser: {storage: store, runtime: {
      getURL: () => popup.url, getManifest: () => ({manifest_version: manifestVersion}), sendMessage,
      onMessage: {addListener() {}},
    }},
  });
  return {
    messages,
    load: () => script.onload(),
    receive: data => window.dispatchEvent(Object.assign(new Event('message'), {source: window, data})),
  };
}

function overlay(type, map, globals = {}) {
  const handlers = new Map();
  const window = {routeType: type, routeMap: map, setTimeout() {}, clearTimeout() {},
    addEventListener: (name, fn) => handlers.set(name, fn), postMessage() {}};
  const env = context('statshuntersRouteOverlay.js', {
    document: {}, window, location: {pathname: '/'},
    MutationObserver: class {observe() {}},
    ...globals,
  });
  return {env, emit: (name, event) => handlers.get(name)(event)};
}

const feature = (type, coordinates) => ({geometry: {type, coordinates}});
const noop = () => {};

test('Tempelo waits for API v1 on planner pages and updates friend counts when the route changes', () => {
  const {env, emit} = overlay('tempelo', null);
  const {window} = env;
  for (const host of ['tempelo.app', 'review.tempelo.app']) {
    window.location = {host, pathname: '/pl/plan/new'};
    assert.equal(env.getRouteType(), 'tempelo');
    assert.equal(env.checkPage(), true);
    window.location.pathname = '/en/route/forecast';
    assert.equal(env.checkPage(), true);
    window.location.pathname = '/en/plans';
    assert.equal(env.checkPage(), false);
  }
  window.location.pathname = '/en/route/setup';
  const scheduled = [];
  window.setTimeout = callback => scheduled.push(callback);
  env.loading();
  assert.equal(scheduled.pop(), env.loading);

  const map = {on: noop};
  window.getMapInstance = () => map;
  window.getCurrentRoute = () => [{lat: -0.003, lng: 0.003}, {lat: -0.003, lng: 0.09}];
  window.tempeloApiVersion = 2;
  env.loading();
  assert.equal(scheduled.length, 0);
  assert.equal(window.routeMap, null);

  window.tempeloApiVersion = 1;
  env.loading();
  assert.equal(window.routeMap, map);
  const layers = new Set();
  env.L = {geoJSON: data => ({addTo() {layers.add(data); return data;}})};
  map.removeLayer = layer => layers.delete(layer);
  env.setSharedProfiles([{id: 'friend', tiles: [[8192, 8192]], color: '#1558D6'}]);
  assert.equal(layers.size, 1);
  assert.deepEqual(copy(env.summarizeRoute()), {total: 5, own: null, profiles: [{id: 'friend', count: 4}]});
  scheduled.length = 0;
  window.getCurrentRoute = () => [];
  emit('tempelo-routechange');
  assert.equal(scheduled.pop(), env.getNewTilesWait);
  assert.equal(env.summarizeRoute(), null);
  env.setSharedProfiles([]);
  assert.equal(layers.size, 0);
  window.getMapInstance = () => null;
  emit('tempelo-routechange');
  assert.equal(window.routeMap, null);
  assert.equal(scheduled.pop(), env.loading);
});

test('Judise, ApplePicycle and Geovelo keep their original map, route and initialization hooks', () => {
  for (const site of ['judise', 'applepicycle', 'geovelo']) {
    const {env, emit} = overlay(site, null);
    let calls = 0;
    const map = {};
    env.window[site + 'InitStatsHunters'] = () => calls++;
    env.window[site + 'Map'] = () => map;
    env.window[site + 'Route'] = () => [{lat: -0.003, lng: 0.003}];
    env.getMapForType();
    env.getMapForType();
    assert.equal(calls, 1);
    assert.equal(env.window.routeMap, map);
    assert.deepEqual([...env.collectRouteTiles()], ['8192-8192']);
    env.window[site + 'Map'] = () => null;
    emit(site + '-routechange');
    assert.equal(env.window.routeMap, null);
  }
});

test('Chrome waits for the main-world overlay and initializes it once', async () => {
  const calls = [];
  const tab = loader(storage(), async message => {
    calls.push(message.type);
    if (message.type === 'ownAccountReady') return {configured: true, revision: 'original'};
  }, 3);
  assert.deepEqual(tab.messages.map(({key}) => key), ['overlayReadyRequest']);
  assert.deepEqual(calls, []);

  const ready = {from: 'statshunters', type: 'overlayReady'};
  tab.receive(ready);
  tab.receive(ready);
  await pause();
  assert.deepEqual(calls, ['sharedProfilesReady', 'ownAccountReady']);
  assert.equal(tab.messages.filter(({key}) => key === 'ownAccount').length, 1);
});

test('disabled friends are withheld on load, edits and toggle; enabling publishes selected friends', async () => {
  const profiles = [{id: 'selected', enabled: true, tiles: [[11, 12]], color: '#000000'}, {id: 'hidden', enabled: false, tiles: [[13, 14]]}];
  const store = storage({sharedViewEnabled: false, sharedProfiles: profiles});
  const tab = loader(store);
  const deliveries = () => tab.messages.filter(message => message.key === 'sharedProfiles').map(message => message.value);
  await tab.load();
  assert.deepEqual(deliveries(), [[]]);
  await store.local.set({sharedProfiles: profiles});
  await pause();
  assert.deepEqual(deliveries().at(-1), []);
  await store.local.set({sharedViewEnabled: true});
  await pause();
  assert.deepEqual(deliveries().at(-1), [{id: 'selected', color: '#000000', tiles: [[11, 12]]}]);
  await store.local.set({sharedViewEnabled: false});
  await pause();
  assert.deepEqual(deliveries().at(-1), []);
});

test('friend refresh checks the age of saved tiles and sends successful updates to an open map', async () => {
  const now = Date.now();
  const old = now - 12 * 60 * 60 * 1000;
  const friend = (id, updatedAt, enabled = true) => ({
    id, code: id, name: id, updatedAt, enabled, color: '#1558D6', tiles: [[1, 2]], maxSquare: 1,
  });
  const store = storage({sharedProfiles: [friend('fresh', now), friend('unavailable', old), friend('stale', old), friend('legacy', undefined, false)]});
  const refreshedTiles = [[3, 4], [3, 5], [4, 4], [4, 5]];
  const bg = sharedProfileBackground(store, async code => code === 'unavailable'
    ? new Response(null, {status: 503})
    : friendTilesResponse(refreshedTiles));
  const tab = loader(store);
  const deliveredProfiles = () => tab.messages.filter(({key}) => key === 'sharedProfiles').at(-1).value;
  await tab.load();
  assert.deepEqual(bg.getAlarm(), {name: 'refresh-shared-profiles', periodInMinutes: 15});
  assert.deepEqual(deliveredProfiles().find(({id}) => id === 'stale').tiles, [[1, 2]]);
  await bg.fireAlarm('unrelated-alarm');
  assert.deepEqual(bg.calls, []);

  await bg.start();
  await pause();
  assert.deepEqual(bg.calls, ['unavailable', 'stale', 'legacy']);
  const {sharedProfiles: [fresh, unavailable, stale, legacy]} = await store.local.get('sharedProfiles');
  assert.deepEqual(fresh, friend('fresh', now));
  assert.deepEqual(unavailable, friend('unavailable', old));
  assert.deepEqual(stale.tiles, refreshedTiles);
  assert.equal(stale.maxSquare, 2);
  assert.ok(stale.updatedAt >= now);
  assert.deepEqual(legacy.tiles, refreshedTiles);
  assert.equal(legacy.enabled, false);
  assert.deepEqual(deliveredProfiles().map(({id, tiles}) => ({id, tiles})), [
    {id: 'fresh', tiles: [[1, 2]]},
    {id: 'unavailable', tiles: [[1, 2]]},
    {id: 'stale', tiles: refreshedTiles},
  ]);
  await bg.fireAlarm();
  assert.deepEqual(bg.calls, ['unavailable', 'stale', 'legacy', 'unavailable']);
});

test('friend refresh shares a manual import and preserves settings and removal during the download', async () => {
  const store = storage({sharedProfiles: ['kept', 'removed'].map(id => ({
    id, code: id, name: id, enabled: true, color: '#1558D6', tiles: [[1, 2]], updatedAt: 0,
  }))});
  const pending = new Map();
  const bg = sharedProfileBackground(store, code => new Promise(resolve => pending.set(code, resolve)));
  const update = (action, id, settings) => bg.env.updateSharedProfile(action, {id, ...settings});
  await pause();
  const automatic = bg.fireAlarm();
  await pause();
  assert.deepEqual(bg.calls, ['kept']);
  const manual = update('refresh', 'kept');
  await update('color', 'kept', {color: '#123456'});
  await update('toggle', 'kept', {enabled: false});
  pending.get('kept')(friendTilesResponse([[3, 4]]));
  const {profiles} = await manual;
  assert.equal(profiles[0].enabled, false);
  assert.equal(profiles[0].color, '#123456');
  await pause();
  assert.deepEqual(bg.calls, ['kept', 'removed']);

  await update('remove', 'removed');
  pending.get('removed')(friendTilesResponse([[5, 6]]));
  await automatic;
  const {sharedProfiles: [kept, removed]} = await store.local.get('sharedProfiles');
  assert.deepEqual(kept.tiles, [[3, 4]]);
  assert.equal(kept.enabled, false);
  assert.equal(kept.color, '#123456');
  assert.equal(removed, undefined);
});

function friendTilesResponse(tiles) {
  return Response.json({activities: [{tiles: tiles.map(([x, y]) => ({x, y}))}], meta: {limit: 50}});
}

test('Firefox no-op filter events accompanying opacity do not reload tiles', async () => {
  const store = storage();
  const tab = loader(store);
  await tab.load();
  tab.messages.length = 0;
  await store.handlers[0]({opacity: {oldValue: '5', newValue: '6'}, types_Ride: {oldValue: true, newValue: true}, dateFrom: {oldValue: false, newValue: false}}, 'sync');
  assert.deepEqual(tab.messages.map(({key}) => key), ['opacity']);
  await store.sync.set({types_Ride: true, dateFrom: '2025-01-01'});
  await pause();
  assert.deepEqual(tab.messages.at(-1), {from: 'statshunters', key: 'filters', value: {types: ['Ride'], dateFrom: '2025-01-01', dateTo: false}});
});

test('Mapy account removal clears activities that the extension added', () => {
  class GeometryLayer {
    constructor(id) {
      this.id = id;
    }
    enable() {}
    removeAll() {}
  }
  const route = new GeometryLayer('route');
  const layers = new Map([[route.id, route]]);
  const map = {
    addLayer: layer => layers.set(layer.id, layer),
    getLayer: id => layers.get(id),
    removeLayer: layer => layers.delete(layer.id),
  };
  const {env} = overlay('mapy', map, {SMap: {Layer: {Geometry: GeometryLayer}}});
  vm.runInContext("statshuntersTilesLoaded = true; statshuntersTypes.activities.show = true; draw('activities', [])", env);
  assert.equal(layers.size, 2);
  env.applyOwnAccount({configured: false, version: 2});
  assert.deepEqual([...layers.values()], [route]);
});

test('GPX Studio traverses five tiles in a sparse segment; separate tracks and antimeridian work', () => {
  const file = {_data: {geojson: {features: []}}};
  const {env} = overlay('gpxstudio', {
    getStyle: () => ({layers: [{id: 'gpx-0', source: 'source'}, {id: 'gpx-0-waypoints', source: 'unused'}]}),
    getSource: name => name === 'source' ? file : assert.fail('waypoint layer should be skipped'),
  });
  const point = (x, y) => [env.tile2long(x, 14), env.tile2lat(y, 14)];
  const tiles = () => [...env.getNewTilesGpxStudio()];
  const start = point(8192.25, 8192.25), end = point(8196.25, 8192.25);
  file._data.geojson.features = [feature('LineString', [start, end])];
  assert.deepEqual(tiles(), ['8192-8192', '8193-8192', '8194-8192', '8195-8192', '8196-8192']);
  file._data = {features: [feature('MultiLineString', [[end, start], [point(16383.5, 8000.5), point(.5, 8000.5)]])]};
  assert.deepEqual(tiles(), ['8196-8192', '8195-8192', '8194-8192', '8193-8192', '8192-8192', '16383-8000', '0-8000']);
});

test('Strava route events supply the popup and route removal clears the result', () => {
  const map = {getStyle: () => ({layers: []}), on: noop};
  const {env, emit} = overlay('strava', map);
  vm.runInContext('addRouteEventListeners(); drawType = () => {}; bringPathLayerToFront = () => {};', env);
  emit('strava:route:change', {detail: {features: [feature('LineString', [[1, 1], [1.02, 1]])]}});
  assert.equal(env.summarizeRoute()?.total, 2);
  emit('strava:route:change', {detail: {features: []}});
  assert.equal(env.summarizeRoute(), null);
  const legacy = overlay('strava', {
    getStyle: () => ({layers: [{id: 'route-test-polyline', source: 'legacy'}]}),
    getSource: () => ({_data: {features: [feature('LineString', [[1, 1], [1.02, 1]])]}}),
  });
  assert.equal(legacy.env.summarizeRoute()?.total, 2);
});

test('popup remembers each collapsible section across reopenings', () => {
  const saved = new Map();
  const localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, value),
  };
  function openPopup() {
    const elements = new Map();
    const getElementById = id => {
      if (!elements.has(id)) {
        const summary = new EventTarget();
        elements.set(id, Object.assign(new EventTarget(), {
          open: true, querySelector: () => summary, querySelectorAll: () => [],
        }));
      }
      return elements.get(id);
    };
    context('sharedProfileOptions.js', {
      document: {getElementById}, localStorage,
      browser: {storage: storage(), runtime: {sendMessage: () => new Promise(() => {})}},
    });
    return ['about-section', 'friends-section', 'route-summary'].map(getElementById);
  }
  const sections = openPopup();
  assert.deepEqual(sections.map(section => section.open), [true, true, true]);
  for (const section of sections) {
    section.querySelector('summary').dispatchEvent(new Event('click'));
    section.open = false;
  }

  const reopened = openPopup();
  assert.deepEqual(reopened.map(section => section.open), [false, false, false]);
  reopened[0].open = true;
  reopened[0].dispatchEvent(new Event('toggle'));
  assert.deepEqual(openPopup().map(section => section.open), [true, false, false]);
});

test('popup can use global visibility without a personal account', () => {
  const elements = new Map();
  const element = id => {
    if (!elements.has(id)) elements.set(id, {style: {}, hidden: false});
    return elements.get(id);
  };
  const env = context('options.js', {
    window: {}, document: {getElementById: element}, browser: {storage: storage()}, chrome: {storage: storage()},
  });
  env.updateTypes(false);
  assert.notEqual(element('display').style.display, 'none');
  assert.equal(element('personal-display').hidden, true);
});

test('square moves persist for the current account and reach an open map', async () => {
  const store = storage({ownAccount: {code: 'a', revision: 'original'}, ownTileCache: {revision: 'original', data: {data: {square: cur}}}},
    {squareCorners: {cur: {x1: 50, x2: 60, y1: 70, y2: 80}}});
  const bg = background(store, () => ({tiles: [], square: cur}));
  const tab = loader(store, message => bg.send(message, page));
  await tab.load();
  assert.deepEqual((await store.local.get('ownSquareCorners')).ownSquareCorners, {revision: 'original', cur});
  assert.deepEqual(await store.sync.get('squareCorners'), {});
  const handlers = {};
  const elements = new Map();
  const element = id => {
    if (!elements.has(id)) elements.set(id, {addEventListener: (type, fn) => {handlers[id] = fn;}});
    return elements.get(id);
  };
  const env = context('options.js', {
    window: {}, document: {getElementById: element}, chrome: {storage: store},
    browser: {storage: store, runtime: {sendMessage: bg.send}},
  });
  env.updateSquareCorners((await store.local.get('ownSquareCorners')).ownSquareCorners);
  env.addClickHandlerResizer();
  await Promise.all([handlers.squareRight(), handlers.squareRight(), handlers.plusSE()]);
  await pause();
  const expected = {x1: 7, y1: 5, x2: 9, y2: 7};
  assert.deepEqual((await store.local.get('ownSquareCorners')).ownSquareCorners.new, expected);
  assert.deepEqual(tab.messages.filter(message => message.key === 'squareCorners').at(-1).value, expected);
  assert.equal(element('newSquare').textContent, '3 x 3');
  await bg.send({from: 'statshunters', endpoint: 'tiles'}, page);
  assert.deepEqual((await store.local.get('ownSquareCorners')).ownSquareCorners.new, expected);
  await handlers.squareReset();
  assert.deepEqual((await store.local.get('ownSquareCorners')).ownSquareCorners.new, cur);
  await bg.send({ownAccount: 'save', code: 'b'});
  await bg.send({ownAccount: 'resize-square', revision: 'original', direction: 'squareLeft'});
  await pause();
  assert.deepEqual(await store.local.get('ownSquareCorners'), {});
  assert.equal(tab.messages.filter(message => message.key === 'squareCorners').at(-1).value, undefined);
});

test('profile stats persist, refresh on meta changes or reload, and are cleared on account change', async () => {
  const store = storage({ownAccount: {code: 'a', revision: 'original'}});
  let lastChange = 1;
  const produce = endpoint => endpoint.endsWith('/meta') ? {last_change: lastChange, last_cache_bust: 1} : {tiles: [1, 2], square: cur};
  let bg = background(store, produce);
  const request = (force = false) => bg.send({ownAccount: 'tile-stats', force});
  const tileRequests = () => bg.calls.filter(call => call.endsWith('/tiles')).length;
  const expected = {count: 2, maxSquare: 2};
  assert.deepEqual(copy(await request()), expected);
  assert.deepEqual(copy(await request()), expected);
  assert.equal(tileRequests(), 1);
  bg = background(store, produce);
  assert.deepEqual(copy(await request()), expected);
  assert.equal(tileRequests(), 0);
  lastChange++;
  await Promise.all([request(), request()]);
  assert.equal(tileRequests(), 1);
  await request(true);
  assert.equal(tileRequests(), 2);
  await bg.send({ownAccount: 'remove'});
  assert.equal(await request(), null);
  assert.deepEqual(await store.local.get('ownTileStatsCache'), {});
});

test('account changes discard a stats response already in flight', async () => {
  const store = storage({ownAccount: {code: 'a', revision: 'original'}});
  let release;
  let entered;
  const fetchingTiles = new Promise(resolve => {entered = resolve;});
  const bg = background(store, endpoint => {
    if (endpoint.endsWith('/meta')) return {last_change: 1, last_cache_bust: 1};
    entered();
    return new Promise(resolve => {release = resolve;});
  });
  const result = bg.send({ownAccount: 'tile-stats'});
  await fetchingTiles;
  await bg.send({ownAccount: 'save', code: 'b'});
  release({tiles: [1], square: cur});
  assert.equal(await result, null);
  assert.deepEqual(await store.local.get('ownTileStatsCache'), {});
});

test('a failed stats cache write does not block account reads or later refreshes', async () => {
  const store = storage({ownAccount: {code: 'a', revision: 'original'}});
  const bg = background(store, endpoint => endpoint.endsWith('/meta')
    ? {last_change: 1, last_cache_bust: 1} : {tiles: [1], square: cur});
  const set = store.local.set;
  store.local.set = async items => {
    if (items.ownTileStatsCache) {
      store.local.set = set;
      throw new Error('test storage failure');
    }
    return set(items);
  };
  await assert.rejects(bg.send({ownAccount: 'tile-stats'}), /test storage failure/);
  assert.equal((await bg.send({ownAccount: 'status'})).revision, 'original');
  assert.deepEqual(copy(await bg.send({ownAccount: 'tile-stats'})), {count: 1, maxSquare: 2});
});

function mapboxFixture() {
  const sources = new Map();
  const layers = new Map();
  const layerAdds = [];
  const map = {
    style: {},
    on: noop,
    getZoom: () => 10,
    getStyle: () => ({layers: [...layers.values()]}),
    getLayer: id => layers.has(id) ? {...layers.get(id)} : undefined,
    addLayer: (layer, before) => {
      layers.set(layer.id, layer);
      layerAdds.push([layer.id, before]);
    },
    removeLayer: id => layers.delete(id),
    getSource: id => sources.get(id),
    addSource: (id, source) => sources.set(id, {...source, setData(data) {this.data = data;}}),
    removeSource: id => sources.delete(id),
    setPaintProperty: noop,
  };
  return {map, sources, layers, layerAdds};
}

test('map cleanup preserves layers and sources owned by the planner', () => {
  const {map, sources, layers} = mapboxFixture();
  const plannerData = {type: 'FeatureCollection', features: [feature('LineString', [[0, 0], [1, 1]])]};
  map.addSource('activities', {type: 'geojson', data: plannerData});
  map.addLayer({id: 'activities', type: 'line', source: 'activities'});
  const {env} = overlay('gpxstudio', map);
  env.applyOwnAccount({configured: false, version: 1});
  assert.ok(layers.has('activities'));
  assert.equal(sources.get('activities').data, plannerData);
  vm.runInContext("statshuntersTilesLoaded = true; statshuntersTypes.activities.show = true; draw('activities', [])", env);
  assert.equal(sources.get('activities').data, plannerData);
  env.applyOwnAccount({configured: false, version: 2});
  assert.deepEqual([...layers.keys()], ['activities']);
  assert.deepEqual([...sources.keys()], ['activities']);
});

test('disconnect clears grid and shared personal sources but retains friends', () => {
  const {map, sources, layers} = mapboxFixture();
  const {env, emit} = overlay('gpxstudio', map);
  vm.runInContext(`
    statshuntersMapLoaded = ownAccountConfigured = statshuntersTilesLoaded = statshuntersShowGrid = true;
    statshuntersTypes.tile.show = true;
    statshuntersTypes.tile.data = [[5, 5]];
    getGridLines = () => [];
    setSharedProfiles([{id: 'friend', tiles: [[6, 6]], color: '#000000'}]);
    drawGrid();
  `, env);
  assert.equal(layers.size, 3);
  assert.equal(sources.size, 3);
  env.applyOwnAccount({configured: false, version: 2});
  assert.equal(layers.size, 1);
  assert.equal(sources.size, 1);
  assert.match([...layers.keys()][0], /friend$/);
  emit('message', {data: {from: 'statshunters', key: 'disable', value: true}});
  env.drawAllWait();
  assert.equal(layers.size, 0);
  assert.equal(sources.size, 0);
});

test('returning to a retained map clears the previous account and comparison data', () => {
  const first = mapboxFixture();
  const second = mapboxFixture();
  const {env} = overlay('gpxstudio', first.map);
  first.map.addSource('planner', {type: 'geojson', data: null});
  first.map.addLayer({id: 'planner', type: 'line', source: 'planner'});
  env.applyOwnAccount({configured: true, version: 1});
  env.initAfterMapLoad();
  vm.runInContext(`
    statshuntersTilesLoaded = statshuntersTypes.activities.show = true;
    draw('activities', []);
    setSharedProfiles([{id: 'friend', tiles: [[6, 6]], color: '#000000'}]);
    drawMissingProfileTiles({minX: 5, maxX: 5, minY: 5, maxY: 5}, [
      {id: 'sharedTile-friend-missing', color: '#000000', visited: new Set(), features: []},
    ]);
  `, env);
  assert.ok(first.sources.has('sh-together-sharedTile-friend-missing'));

  env.window.routeMap = second.map;
  env.initAfterMapLoad();
  env.window.routeMap = first.map;
  env.initAfterMapLoad();
  assert.ok(first.layers.has('sh-together-activities'));

  env.window.routeMap = second.map;
  env.initAfterMapLoad();
  env.applyOwnAccount({configured: false, version: 2});
  env.window.routeMap = first.map;
  env.initAfterMapLoad();

  assert.deepEqual([...first.layers.keys()].sort(), ['planner', 'sh-together-sharedTile-friend']);
  assert.deepEqual([...first.sources.keys()].sort(), ['planner', 'sh-together-sharedTile-friend']);
});

test('Mapy WASM draws the active map’s comparison layers and clears the canvas without an active map', () => {
  const {env} = overlay('mapy-wasm', {isMapyWasmShim: true});
  const operations = [];
  env.window.requestAnimationFrame = noop;
  env.ensureMapyWasmCanvas = () => ({getBoundingClientRect: () => ({width: 100, height: 100})});
  env.mapyWasmCanvasCtx = {
    clearRect: () => operations.push('clear'), fill: () => operations.push('fill'),
    beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop,
  };
  vm.runInContext(`
    drawMissingProfileTiles({minX: 5, maxX: 5, minY: 5, maxY: 5}, [
      {id: 'sharedTile-friend-missing', color: '#000000', visited: new Set(), features: []},
    ]);
  `, env);
  env.redrawMapyWasmFillCanvas();
  env.window.routeMap = null;
  env.redrawMapyWasmFillCanvas();
  assert.deepEqual(operations, ['clear', 'fill', 'clear']);
});

test('Mapbox still places the extension grid below its tiles and clears a hidden personal source', () => {
  const {map, sources, layers, layerAdds} = mapboxFixture();
  const {env} = overlay('gpxstudio', map);
  vm.runInContext(`
    statshuntersTilesLoaded = statshuntersShowGrid = statshuntersTypes.tile.show = true;
    sharedViewEnabled = false;
    getGridLines = () => [];
    draw('tile', []);
    drawGrid();
    removeLayerFromMap('tile');
  `, env);
  assert.deepEqual(layerAdds[1], ['sh-together-grid', 'sh-together-tile']);
  assert.equal(layers.has('sh-together-tile'), false);
  assert.equal(sources.has('sh-together-tile'), true);
  env.applyOwnAccount({configured: false, version: 2});
  assert.equal(sources.size, 0);
});

test('Ride with GPS preserves extension overlays across style updates and keeps the new planner layers', () => {
  const {map, layers, sources} = mapboxFixture();
  map.setStyle = (style, {transformStyle}) =>
    transformStyle({layers: [...layers.values()], sources: Object.fromEntries(sources)}, style);
  const oldPlannerLayer = {id: 'activities', source: 'activities'};
  const newPlannerLayer = {...oldPlannerLayer, paint: {'line-color': 'red'}};
  map.addLayer(oldPlannerLayer);
  map.addSource('activities', {type: 'geojson', data: null});
  const {env} = overlay('ridewithgps', map);
  vm.runInContext("addRouteEventListeners(); statshuntersTilesLoaded = true; statshuntersTypes.activities.show = true; draw('activities', []);", env);
  const next = map.setStyle({layers: [newPlannerLayer], sources: {activities: {type: 'geojson', data: {}}}}, {});
  assert.deepEqual([...next.layers.map(layer => layer.id)], ['activities', 'sh-together-activities']);
  assert.equal(next.layers[0], newPlannerLayer);
  assert.deepEqual(next.sources.activities.data, {});
});

test('Ride with GPS keeps incoming overlay IDs and sources without duplicating them', () => {
  const {map, layers, sources} = mapboxFixture();
  map.setStyle = (style, {transformStyle}) =>
    transformStyle({layers: [...layers.values()], sources: Object.fromEntries(sources)}, style);
  const {env} = overlay('ridewithgps', map);
  env.addRouteEventListeners();
  vm.runInContext(`
    statshuntersMapLoaded = true;
    setSharedProfiles([
      {id: 'friend', tiles: [[6, 6]], color: '#000000'},
      {id: 'other', tiles: [[7, 7]], color: '#000000'},
    ]);
  `, env);
  const friend = 'sh-together-sharedTile-friend';
  const other = 'sh-together-sharedTile-other';
  const newLayer = {...layers.get(friend), paint: {'fill-color': 'red'}};
  const newSource = {type: 'geojson', data: {type: 'FeatureCollection', features: []}};

  const next = map.setStyle({layers: [newLayer], sources: {[friend]: newSource}}, {});
  assert.deepEqual([...next.layers.map(layer => layer.id)], [friend, other]);
  assert.equal(next.layers[0], newLayer);
  assert.equal(next.sources[friend], newSource);
  assert.equal(next.sources[other], sources.get(other));

  const withoutLayer = map.setStyle({layers: [], sources: {[friend]: newSource}}, {});
  assert.equal(withoutLayer.sources[friend], newSource);

  const withoutSource = map.setStyle({layers: [newLayer], sources: {}}, {});
  assert.equal(withoutSource.sources[friend], sources.get(friend));
});

test('disconnecting during a Ride with GPS style load discards stale layers and orphaned sources', () => {
  const {map, layers, sources} = mapboxFixture();
  map.setStyle = (next, {transformStyle, initial}) => {
    const previous = initial ? undefined : {layers: [...layers.values()], sources: Object.fromEntries(sources)};
    return () => transformStyle(previous, next);
  };
  const {env} = overlay('ridewithgps', map);
  env.addRouteEventListeners();
  env.applyOwnAccount({configured: true, version: 1});
  vm.runInContext(`
    statshuntersTilesLoaded = statshuntersTypes.activities.show = true;
    draw('activities', [{type: 'Feature', geometry: {type: 'LineString', coordinates: [[1, 1], [1.01, 1]]}}]);
  `, env);
  const activity = 'sh-together-activities';
  const orphan = 'sh-together-squarePlanner';
  const plannerLayer = {id: 'activities', type: 'line', source: 'activities'};
  const plannerSource = {type: 'geojson', data: null};
  const activitySource = sources.get(activity);
  const incoming = {
    layers: [plannerLayer, layers.get(activity)],
    sources: {activities: plannerSource, [activity]: activitySource, [orphan]: activitySource},
  };
  const finish = map.setStyle(incoming, {diff: false});
  const finishWithPreviousOnly = map.setStyle({layers: [plannerLayer], sources: {activities: plannerSource}}, {diff: false});
  const finishWithoutPrevious = map.setStyle(incoming, {diff: false, initial: true});
  env.applyOwnAccount({configured: false, version: 2});

  for (const next of [finish(), finishWithPreviousOnly(), finishWithoutPrevious(), map.setStyle(incoming, {})()]) {
    assert.deepEqual([...next.layers], [plannerLayer]);
    assert.deepEqual(Object.keys(next.sources), ['activities']);
    assert.equal(next.sources.activities, plannerSource);
  }
});

test('Ride with GPS style diff keeps freshly redrawn friends after an account switch', () => {
  const {map, layers, sources} = mapboxFixture();
  map.setStyle = (next, {transformStyle}) =>
    () => transformStyle({layers: [...layers.values()], sources: Object.fromEntries(sources)}, next);
  const {env} = overlay('ridewithgps', map);
  env.addRouteEventListeners();
  env.applyOwnAccount({configured: true, version: 1});
  vm.runInContext(`
    statshuntersMapLoaded = statshuntersTilesLoaded = statshuntersTypes.tile.show = true;
    statshuntersTypes.tile.data = [[6, 6]];
    setSharedProfiles([{id: 'friend', tiles: [[6, 6]], color: '#000000'}]);
  `, env);
  const friend = 'sh-together-sharedTile-friend';
  const staleData = copy(sources.get(friend).data);
  const finish = map.setStyle({layers: [layers.get(friend)], sources: {[friend]: {type: 'geojson', data: staleData}}}, {});
  env.applyOwnAccount({configured: false, version: 2});
  assert.notDeepEqual(copy(sources.get(friend).data), staleData);
  const next = finish();
  assert.equal(next.layers.length, 1);
  assert.equal(next.layers[0], layers.get(friend));
  assert.equal(next.sources[friend], sources.get(friend));
});

test('Strava discards the previous route after the planner replaces the map', () => {
  const map = {getStyle: () => ({layers: []}), on: noop};
  const {env, emit} = overlay('strava', map);
  env.addRouteEventListeners();
  emit('strava:route:change', {detail: {features: [feature('LineString', [[1, 1], [1.1, 1]])]}});
  assert.ok(env.summarizeRoute());
  env.window.routeMap = {...map};
  assert.equal(env.summarizeRoute(), null);
});

test('both Strava adapters count the five tiles crossed by a sparse segment', () => {
  const {map} = mapboxFixture();
  const {env, emit} = overlay('strava', map);
  const position = (x, y) => [env.tile2long(x, 14), env.tile2lat(y, 14)];
  const features = [feature('LineString', [position(8192.25, 8192.25), position(8196.25, 8192.25)])];
  map.addSource('route-0-source', {_data: {features}});
  map.addLayer({id: 'route-0-polyline', source: 'route-0-source'});
  env.addRouteEventListeners();
  assert.equal(env.summarizeRoute()?.total, 5);
  emit('strava:route:change', {detail: {features}});
  assert.equal(env.summarizeRoute()?.total, 5);
});

test('TrailMap waits without polling and detects the first map and later replacements', () => {
  let mutate;
  const {env, emit} = overlay('trailmap', null, {
    MutationObserver: class {
      constructor(callback) { mutate = callback; }
      observe() {}
    },
  });
  const {window} = env;
  window.location = {host: 'trailmap.fi', pathname: '/'};
  const scheduled = [];
  window.setTimeout = callback => scheduled.push(callback);
  env.initAfterMapLoad = noop;
  env.loading();
  assert.equal(scheduled.length, 0);

  emit('trailmap:map:ready');
  scheduled.pop()();
  assert.equal(scheduled.length, 0);

  let map = {};
  window.trailmap = {getMap: () => map};
  mutate();
  scheduled.pop()();
  assert.equal(window.routeMap, map);
  mutate();
  assert.equal(scheduled.length, 0);

  map = {};
  emit('trailmap:map:ready');
  scheduled.pop()();
  assert.equal(window.routeMap, map);
});
