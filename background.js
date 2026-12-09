const ownEndpoints = new Set(['meta', 'tiles', 'routetiles', 'badges', 'user/colors', 'activities/lines']);
const ownCacheKeys = ['ownTileCache', 'ownActivityCache', 'ownTileStatsCache', 'ownSquareCorners'];
const legacyOwnSettings = ['hash', 'squareCorners'];
const squareMoves = {
  plusNW: [-1, -1, 0, 0], minNW: [1, 1, 0, 0],
  plusNE: [0, -1, 1, 0], minNE: [0, 1, -1, 0],
  plusSW: [-1, 0, 0, 1], minSW: [1, 0, 0, -1],
  plusSE: [0, 0, 1, 1], minSE: [0, 0, -1, -1],
  squareUp: [0, -1, 0, -1], squareDown: [0, 1, 0, 1],
  squareLeft: [-1, 0, -1, 0], squareRight: [1, 0, 1, 0],
};
let ownAccountUpdate = migrateOwnAccount().catch(() => {
  console.warn('Could not migrate StatsHunters account settings.');
});
let ownStatsRequest;

browser.runtime.onMessage.addListener((message, sender) => {
  const fromPopup = sender.url === browser.runtime.getURL('options.html');
  if (fromPopup && message.sharedProfile) {
    return updateSharedProfile(message.sharedProfile, message);
  }
  if (fromPopup && message.ownAccount === 'status') return ownAccountStatus();
  if (fromPopup && message.ownAccount === 'tile-stats') return ownTileStats(message.force === true);
  if (fromPopup && message.ownAccount === 'resize-square') return resizeOwnSquare(message.revision, message.direction);
  if (fromPopup && message.ownAccount === 'save') return saveOwnAccount(message.code);
  if (fromPopup && message.ownAccount === 'remove') return saveOwnAccount('');
  if (fromPopup && message.ownAccount === 'types') return fetchOwnData('user/types');
  if (message.type === 'sharedProfilesReady') return sharedProfilesReady;
  if (message.type === 'ownAccountReady') return ownAccountStatus();
  if (message.from === 'statshunters' && ownEndpoints.has(message.endpoint)) {
    return fetchMapData(message.endpoint, message.data);
  }
});

async function migrateOwnAccount() {
  const [{hash}, local] = await Promise.all([
    browser.storage.sync.get('hash'), browser.storage.local.get(null),
  ]);
  if (!local.ownAccount && typeof hash === 'string' && hash.trim()) {
    await browser.storage.local.set({ownAccount: {code: hash.trim(), revision: crypto.randomUUID()}});
  }
  const cachedSquare = local.ownTileCache?.data?.data?.square;
  if (local.ownAccount?.code && !local.ownSquareCorners &&
      local.ownTileCache?.revision === local.ownAccount.revision && validSquare(cachedSquare)) {
    await browser.storage.local.set({ownSquareCorners: {revision: local.ownAccount.revision, cur: cachedSquare}});
  }
  const oldCaches = Object.keys(local).filter(key => /^sth-(tiles|activities)-/.test(key));
  await browser.storage.local.remove(oldCaches);
  await browser.storage.sync.remove(legacyOwnSettings);
}

browser.storage.onChanged.addListener(async (changes, area) => {
  if (area !== 'sync') return;
  const obsolete = legacyOwnSettings.filter(key => changes[key]?.newValue !== undefined);
  if (obsolete.length) {
    // Another device running an older version can sync the obsolete setting again.
    await ownAccountUpdate;
    await browser.storage.sync.remove(obsolete);
  }
});

function updateOwnAccount(update) {
  const result = ownAccountUpdate.then(update);
  ownAccountUpdate = result.catch(() => {});
  return result;
}

async function getOwnAccount() {
  await ownAccountUpdate;
  const {ownAccount} = await browser.storage.local.get('ownAccount');
  return ownAccount;
}

async function ownAccountStatus() {
  await ownAccountUpdate;
  const {ownAccount, ownSquareCorners} = await browser.storage.local.get(['ownAccount', 'ownSquareCorners']);
  if (!ownAccount?.code) return {configured: false};
  const {revision} = ownAccount;
  const squareCorners = ownSquareCorners?.revision === revision ? ownSquareCorners : undefined;
  return {configured: true, revision, squareCorners};
}

async function ownTileStats(force) {
  const account = await getOwnAccount();
  if (!account?.code) return null;
  if (ownStatsRequest?.revision === account.revision) {
    if (!force || ownStatsRequest.force) return ownStatsRequest.promise;
    await ownStatsRequest.promise;
    return ownTileStats(true);
  }
  const request = {revision: account.revision, force, promise: refreshOwnTileStats(account, force)};
  ownStatsRequest = request;
  try {
    return await request.promise;
  } finally {
    if (ownStatsRequest === request) ownStatsRequest = undefined;
  }
}

async function refreshOwnTileStats(account, force) {
  const {ownTileStatsCache} = await browser.storage.local.get('ownTileStatsCache');
  const cached = ownTileStatsCache?.revision === account.revision ? ownTileStatsCache : null;
  const meta = await fetchOwnData('meta', undefined, account);
  const lastChange = meta.data?.last_change;
  const lastCacheBust = meta.data?.last_cache_bust;
  const hasVersion = lastChange !== undefined && lastCacheBust !== undefined;
  if (!force && cached && (!hasVersion || (cached.lastChange === lastChange && cached.lastCacheBust === lastCacheBust))) {
    return (await getOwnAccount())?.revision === account.revision ? cached.stats : null;
  }
  const result = await fetchOwnData('tiles', undefined, account);
  if (!result.success || !Array.isArray(result.data?.tiles)) {
    return (await getOwnAccount())?.revision === account.revision ? cached?.stats ?? null : null;
  }
  const {tiles, square} = result.data;
  const side = square?.x2 - square?.x1 + 1;
  const maxSquare = tiles.length === 0 ? 0 : Number.isInteger(side) && side > 0 ? side : null;
  const stats = {count: tiles.length, maxSquare};
  return updateOwnAccount(async () => {
    const {ownAccount} = await browser.storage.local.get('ownAccount');
    if (ownAccount?.revision !== account.revision) return null;
    const version = hasVersion ? {lastChange, lastCacheBust} : {};
    await browser.storage.local.set({ownTileStatsCache: {revision: account.revision, ...version, stats}});
    return stats;
  });
}

async function saveOwnAccount(input) {
  if (typeof input !== 'string' || (input !== '' && !/^[a-z0-9_-]{1,128}$/i.test(input.trim()))) {
    return {error: 'Enter a StatsHunters API code.'};
  }
  const code = input.trim();
  return updateOwnAccount(async () => {
    const {ownAccount} = await browser.storage.local.get('ownAccount');
    if (ownAccount?.code !== code) {
      await browser.storage.local.remove(ownCacheKeys);
      await browser.storage.local.set({ownAccount: {code, revision: crypto.randomUUID()}});
    }
    return {configured: Boolean(code)};
  });
}

function validSquare(square) {
  const {x1, y1, x2, y2} = square ?? {};
  return [x1, y1, x2, y2].every(value => Number.isInteger(value) && value >= 0 && value <= 16383) &&
    x1 <= x2 && y1 <= y2;
}

function resizeOwnSquare(revision, direction) {
  return updateOwnAccount(async () => {
    const {ownAccount, ownSquareCorners} = await browser.storage.local.get(['ownAccount', 'ownSquareCorners']);
    if (!ownAccount?.code || ownAccount.revision !== revision || ownSquareCorners?.revision !== revision) return;
    const {cur, new: planned = cur} = ownSquareCorners;
    let next = cur;
    if (direction !== 'squareReset') {
      if (!Object.hasOwn(squareMoves, direction)) return;
      const [dx1, dy1, dx2, dy2] = squareMoves[direction];
      next = {x1: planned.x1 + dx1, y1: planned.y1 + dy1, x2: planned.x2 + dx2, y2: planned.y2 + dy2};
      if (!validSquare(next)) return;
    }
    await browser.storage.local.set({ownSquareCorners: {revision, cur, new: next}});
  });
}

async function fetchMapData(endpoint, data) {
  const account = await getOwnAccount();
  const result = await fetchOwnData(endpoint, data, account);
  if (endpoint !== 'tiles' || !result.success || !validSquare(result.data?.square)) return result;
  return updateOwnAccount(async () => {
    const {ownAccount, ownSquareCorners} = await browser.storage.local.get(['ownAccount', 'ownSquareCorners']);
    if (ownAccount?.revision !== account.revision) return {success: false};
    const square = result.data.square;
    const current = ownSquareCorners?.revision === account.revision ? ownSquareCorners.cur : undefined;
    if (!current || ['x1', 'y1', 'x2', 'y2'].some(key => current[key] !== square[key])) {
      await browser.storage.local.set({ownSquareCorners: {revision: account.revision, cur: square}});
    }
    return result;
  });
}

async function fetchOwnData(endpoint, data, account) {
  try {
    account ??= await getOwnAccount();
    if (!account?.code) return {success: false};
    const url = new URL(`/api/${encodeURIComponent(account.code)}/${endpoint}`, statshuntersHost);
    if (endpoint === 'tiles' || endpoint === 'activities/lines') {
      for (const key of ['types', 'dateFrom', 'dateTo', 'page']) {
        if (typeof data?.[key] === 'string' || typeof data?.[key] === 'number' ||
            (key === 'types' && Array.isArray(data?.types))) {
          url.searchParams.set(key, data[key]);
        }
      }
    }
    const response = await fetch(url, {credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(20000)});
    if (!response.ok) return {success: false, status: response.status};
    const result = await response.json();
    if ((await getOwnAccount())?.revision !== account.revision) return {success: false};
    return {success: true, data: result};
  } catch {
    return {success: false};
  }
}
