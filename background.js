const ownEndpoints = new Set(['meta', 'tiles', 'routetiles', 'badges', 'user/colors', 'activities/lines']);
const ownCacheKeys = ['ownTileCache', 'ownActivityCache'];
let ownAccountUpdate = migrateOwnAccount();

browser.runtime.onMessage.addListener((message, sender) => {
  const fromPopup = sender.url === browser.runtime.getURL('options.html');
  if (fromPopup && message.sharedProfile) {
    return updateSharedProfile(message.sharedProfile, message);
  }
  if (fromPopup && message.ownAccount === 'status') return ownAccountStatus();
  if (fromPopup && message.ownAccount === 'tile-stats') return ownTileStats();
  if (fromPopup && message.ownAccount === 'save') return saveOwnAccount(message.code);
  if (fromPopup && message.ownAccount === 'remove') return saveOwnAccount('');
  if (fromPopup && message.ownAccount === 'types') return fetchOwnData('user/types');
  if (message.type === 'sharedProfilesReady') return sharedProfilesReady;
  if (message.type === 'ownAccountReady') return ownAccountStatus();
  if (message.from === 'statshunters' && ownEndpoints.has(message.endpoint)) {
    return fetchOwnData(message.endpoint, message.data);
  }
});

async function migrateOwnAccount() {
  const [{hash}, local] = await Promise.all([
    browser.storage.sync.get('hash'), browser.storage.local.get(null),
  ]);
  if (!local.ownAccount && typeof hash === 'string' && hash.trim()) {
    await browser.storage.local.set({ownAccount: {code: hash.trim(), revision: crypto.randomUUID()}});
  }
  const oldCaches = Object.keys(local).filter(key => /^sth-(tiles|activities)-/.test(key));
  await browser.storage.local.remove(oldCaches);
  await browser.storage.sync.remove('hash');
}

browser.storage.onChanged.addListener(async (changes, area) => {
  if (area === 'sync' && changes.hash?.newValue !== undefined) {
    // Another device running an older version can sync the obsolete setting again.
    await ownAccountUpdate;
    await browser.storage.sync.remove('hash');
  }
});

async function getOwnAccount() {
  await ownAccountUpdate;
  const {ownAccount} = await browser.storage.local.get('ownAccount');
  return ownAccount;
}

async function ownAccountStatus() {
  const account = await getOwnAccount();
  return {configured: Boolean(account?.code), revision: account?.code ? account.revision : undefined};
}

async function ownTileStats() {
  const result = await fetchOwnData('tiles');
  if (!result.success || !Array.isArray(result.data?.tiles)) return null;
  const {tiles, square} = result.data;
  const side = square?.x2 - square?.x1 + 1;
  const maxSquare = tiles.length === 0 ? 0 : Number.isInteger(side) && side > 0 ? side : null;
  return {count: tiles.length, maxSquare};
}

async function saveOwnAccount(input) {
  if (typeof input !== 'string' || (input !== '' && !/^[a-z0-9_-]{1,128}$/i.test(input.trim()))) {
    return {error: 'Enter a StatsHunters API code.'};
  }
  const code = input.trim();
  const update = ownAccountUpdate.catch(() => {}).then(async () => {
    const {ownAccount} = await browser.storage.local.get('ownAccount');
    if (ownAccount?.code !== code) {
      await browser.storage.local.remove(ownCacheKeys);
      await browser.storage.sync.remove(['hash', 'squareCorners']);
      await browser.storage.local.set({ownAccount: {code, revision: crypto.randomUUID()}});
    }
    return {configured: Boolean(code)};
  });
  ownAccountUpdate = update;
  return update;
}

async function fetchOwnData(endpoint, data) {
  try {
    const account = await getOwnAccount();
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
