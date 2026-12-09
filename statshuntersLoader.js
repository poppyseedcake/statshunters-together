const settingKeys = ['tile', 'square', 'squarePlanner', 'squareCorners', 'maxCluster', 'cluster', 'routeTile', 'newTile', 'grid', 'showTilesAsOutline', 'opacity', 'disable', 'activities', 'badges'];
const cacheKeys = new Map([['tiles', 'ownTileCache'], ['activities', 'ownActivityCache']]);
const sharedViewKeys = ['sharedViewEnabled', 'sharedOwnEnabled', 'sharedOwnColor'];
let ownRevision;
let ownAccountVersion = 0;

function sendData(key, value) {
  window.postMessage({from: 'statshunters', key, value}, '*');
}

function publishOwnAccount({configured, revision}) {
  if (ownAccountVersion !== 0 && ownRevision === revision) return;
  ownRevision = revision;
  sendData('ownAccount', {configured, version: ++ownAccountVersion});
}

function sendFilters(settings) {
  sendData('filters', {
    types: Object.keys(settings).filter(key => key.startsWith('types_') && settings[key]).map(key => key.slice(6)),
    dateFrom: settings.dateFrom,
    dateTo: settings.dateTo,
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
      if (endpoint === 'tiles' && response.data.square) {
        const {squareCorners} = await browser.storage.sync.get('squareCorners');
        if (version !== ownAccountVersion) return;
        const square = response.data.square;
        const current = squareCorners?.cur;
        if (!current || ['x1', 'y1', 'x2', 'y2'].some(key => current[key] !== square[key])) {
          await browser.storage.sync.set({squareCorners: {cur: square}});
        }
      }
      if (version === ownAccountVersion) sendData('data', {endpoint, data: response.data});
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

function publishSharedView({sharedViewEnabled, sharedOwnEnabled, sharedOwnColor}) {
  sendData('sharedView', {enabled: sharedViewEnabled !== false, ownEnabled: sharedOwnEnabled !== false, ownColor: sharedOwnColor});
}

function publishSharedProfiles(profiles) {
  sendData('sharedProfiles', profiles.filter(profile => profile.enabled).map(({id, color, tiles}) => ({id, color, tiles})));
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
    if (sharedViewKeys.some(key => changes[key])) {
      publishSharedView(await browser.storage.local.get(sharedViewKeys));
    }
    if (changes.sharedMapMode) sendData('sharedMapMode', changes.sharedMapMode.newValue || 'individual');
    if (changes.sharedProfiles) publishSharedProfiles(changes.sharedProfiles.newValue ?? []);
    if (changes.ownAccount) publishOwnAccount(await browser.runtime.sendMessage({type: 'ownAccountReady'}));
    return;
  }
  if (area !== 'sync') return;
  for (const key of settingKeys) {
    if (changes[key]) sendData(key, changes[key].newValue);
  }
  if (Object.keys(changes).some(key => key.startsWith('types_') || key === 'dateFrom' || key === 'dateTo')) {
    sendFilters(await browser.storage.sync.get(null));
  }
});

const overlay = document.createElement('script');
overlay.src = browser.runtime.getURL('statshuntersRouteOverlay.js');
overlay.onload = async () => {
  overlay.remove();
  const [settings, account, sharedSettings] = await Promise.all([
    browser.storage.sync.get(null),
    browser.runtime.sendMessage({type: 'ownAccountReady'}),
    browser.runtime.sendMessage({type: 'sharedProfilesReady'}).then(() => browser.storage.local.get(['sharedProfiles', 'sharedMapMode', ...sharedViewKeys])),
  ]);
  const {sharedProfiles = [], sharedMapMode = 'individual'} = sharedSettings;
  if (!account.configured && sharedProfiles.length === 0) {
    alert('Open the SH Together extension and enter a StatsHunters API code to show your tiles.');
  }
  for (const key of settingKeys) sendData(key, settings[key]);
  sendFilters(settings);
  publishSharedView(sharedSettings);
  sendData('sharedMapMode', sharedMapMode);
  publishSharedProfiles(sharedProfiles);
  publishOwnAccount(account);
};
(document.head || document.documentElement).appendChild(overlay);
