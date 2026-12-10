const settingKeys = ['tile', 'square', 'squarePlanner', 'maxCluster', 'cluster', 'routeTile', 'newTile', 'grid', 'showTilesAsOutline', 'opacity', 'disable', 'activities', 'badges'];
const cacheKeys = new Map([['tiles', 'ownTileCache'], ['activities', 'ownActivityCache']]);
const sharedViewKeys = ['sharedViewEnabled', 'sharedOwnEnabled', 'sharedOwnColor'];
let ownRevision;
let ownAccountVersion = 0;
let ownSettingsRequest = 0;
let sharedViewRequest = 0;
let sharedProfilesRequest = 0;

function sendData(key, value) {
  window.postMessage({from: 'statshunters', key, value}, '*');
}

async function publishOwnSettings() {
  const request = ++ownSettingsRequest;
  const {configured, revision, squareCorners} = await browser.runtime.sendMessage({type: 'ownAccountReady'});
  if (request !== ownSettingsRequest) return;
  if (ownAccountVersion === 0 || ownRevision !== revision) {
    ownRevision = revision;
    sendData('ownAccount', {configured, version: ++ownAccountVersion});
  }
  sendData('squareCorners', squareCorners?.new ?? squareCorners?.cur);
  return configured;
}

function sendFilters(settings) {
  sendData('filters', {
    types: Object.keys(settings).filter(key => key.startsWith('types_') && settings[key]).map(key => key.slice(6)),
    dateFrom: settings.dateFrom || false,
    dateTo: settings.dateTo || false,
  });
}

window.addEventListener('message', async event => {
  const message = event.data;
  if (event.source !== window || message?.from !== 'statshunters' ||
      message.accountVersion !== ownAccountVersion || !ownRevision) return;

  const version = ownAccountVersion;
  if (message.payload) {
    const {endpoint, data} = message.payload;
    try {
      const response = await browser.runtime.sendMessage({from: 'statshunters', endpoint, data});
      if (version !== ownAccountVersion) return;
      if (!response?.success) {
        sendData('dataError', {endpoint});
        return;
      }
      sendData('data', {endpoint, data: response.data});
    } catch {
      if (version === ownAccountVersion) sendData('dataError', {endpoint});
    }
    return;
  }

  const key = cacheKeys.get(message.cacheKey);
  if (message.type === 'getCached' && key) {
    const cached = (await browser.storage.local.get(key))[key];
    if (version === ownAccountVersion) {
      sendData('cachedData', {cacheKey: message.cacheKey, data: cached?.revision === ownRevision ? cached.data : null});
    }
  } else if (message.type === 'setCached' && key) {
    await browser.storage.local.set({[key]: {revision: ownRevision, data: message.data}});
  } else if (message.type === 'clearCache') {
    await browser.storage.local.remove(Array.from(cacheKeys.values()));
  }
});

async function publishSharedView() {
  const request = ++sharedViewRequest;
  const {sharedViewEnabled, sharedOwnEnabled, sharedOwnColor} = await browser.storage.local.get(sharedViewKeys);
  if (request !== sharedViewRequest) return;
  sendData('sharedView', {enabled: sharedViewEnabled !== false, ownEnabled: sharedOwnEnabled !== false, ownColor: sharedOwnColor});
}

async function publishSharedProfiles() {
  const request = ++sharedProfilesRequest;
  const {sharedProfiles = [], sharedViewEnabled} = await browser.storage.local.get(['sharedProfiles', 'sharedViewEnabled']);
  if (request !== sharedProfilesRequest) return;
  const profiles = sharedViewEnabled !== false
    ? sharedProfiles.filter(profile => profile.enabled).map(({id, color, tiles}) => ({id, color, tiles}))
    : [];
  sendData('sharedProfiles', profiles);
  return sharedProfiles.length;
}

function requestRouteSummary() {
  return new Promise(resolve => {
    const requestId = crypto.randomUUID();
    const receive = event => {
      if (event.source === window && event.data?.from === 'statshunters' &&
          event.data.type === 'routeSummary' && event.data.requestId === requestId) finish(event.data.summary);
    };
    function finish(summary) {
      clearTimeout(timeout);
      window.removeEventListener('message', receive);
      resolve(summary);
    }
    const timeout = setTimeout(() => finish(null), 750);
    window.addEventListener('message', receive);
    sendData('routeSummaryRequest', requestId);
  });
}

browser.runtime.onMessage.addListener((message, sender) => {
  if (sender.url !== browser.runtime.getURL('options.html')) return;
  if (message.key === 'routeSummary') return requestRouteSummary();
  if (message.key === 'refresh' && ['cache', 'colors'].includes(message.value)) {
    sendData('refresh', message.value);
  }
});

browser.storage.onChanged.addListener(async (changes, area) => {
  if (area === 'local') {
    if (changes.sharedMapMode) sendData('sharedMapMode', changes.sharedMapMode.newValue || 'individual');
    const updates = [];
    if (sharedViewKeys.some(key => changes[key])) updates.push(publishSharedView());
    if (changes.sharedProfiles || changes.sharedViewEnabled) updates.push(publishSharedProfiles());
    if (changes.ownAccount || changes.ownSquareCorners) updates.push(publishOwnSettings());
    await Promise.all(updates);
    return;
  }
  if (area !== 'sync') return;
  for (const key of settingKeys) {
    if (changes[key] && changes[key].oldValue !== changes[key].newValue) sendData(key, changes[key].newValue);
  }
  if (Object.entries(changes).some(([key, {oldValue, newValue}]) =>
    (key.startsWith('types_') || key === 'dateFrom' || key === 'dateTo') &&
    (oldValue || false) !== (newValue || false))) {
    sendFilters(await browser.storage.sync.get(null));
  }
});

async function initializeOverlay() {
  const [settings, {sharedMapMode}] = await Promise.all([
    browser.storage.sync.get(null),
    browser.runtime.sendMessage({type: 'sharedProfilesReady'}).then(() => browser.storage.local.get('sharedMapMode')),
  ]);
  for (const key of settingKeys) sendData(key, settings[key]);
  sendFilters(settings);
  sendData('sharedMapMode', sharedMapMode || 'individual');
  const [configured, profileCount] = await Promise.all([
    publishOwnSettings(),
    publishSharedView().then(publishSharedProfiles),
  ]);
  if (configured === false && profileCount === 0) {
    alert('Open the SH Together extension and enter a StatsHunters API code to show your tiles.');
  }
}

if (browser.runtime.getManifest().manifest_version === 3) {
  // The page and isolated scripts can start in either order.
  const receive = event => {
    if (event.source !== window || event.data?.from !== 'statshunters' || event.data.type !== 'overlayReady') return;
    window.removeEventListener('message', receive);
    initializeOverlay();
  };
  window.addEventListener('message', receive);
  sendData('overlayReadyRequest', null);
} else {
  const overlay = document.createElement('script');
  overlay.src = browser.runtime.getURL('statshuntersRouteOverlay.js');
  overlay.onload = () => {
    overlay.remove();
    return initializeOverlay();
  };
  (document.head || document.documentElement).appendChild(overlay);
}
