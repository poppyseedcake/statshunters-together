const shareOrigin = 'https://www.statshunters.com';
const sharedProfileRefreshAlarm = 'refresh-shared-profiles';
const sharedProfileMaxAge = 12 * 60 * 60 * 1000;
const sharedProfileRequests = new Map();
let refreshingStaleProfiles = false;

function parseShareCode(link) {
  try {
    const url = new URL(link);
    const match = url.pathname.match(/^\/share\/([a-z0-9_-]{1,128})(?:\/heatmap)?\/?$/i);
    if (url.protocol === 'https:' && ['statshunters.com', 'www.statshunters.com'].includes(url.host) &&
        !url.username && !url.password && match) {
      return match[1];
    }
  } catch {
    // Display the same input error for an invalid URL and an unsupported host.
  }
  throw new Error('Enter a StatsHunters share link.');
}

async function fetchSharedTiles(code) {
  const tiles = new Map();
  const lastActivityIds = new Set();
  let lastWorkerActivity = Date.now();
  for (let page = 1; page <= 1000; page++) {
    // Keep an active paginated import alive in Chrome's background worker.
    if (Date.now() - lastWorkerActivity >= 5_000) {
      await browser.runtime.getPlatformInfo();
      lastWorkerActivity = Date.now();
    }
    const url = new URL(`/share/${code}/api/activities`, shareOrigin);
    url.searchParams.set('page', page);
    let body;
    try {
      const response = await fetch(url, {
        credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(20000),
      });
      if ([401, 403, 404].includes(response.status)) {
        throw new Error('Share link unavailable. Check that the heatmap is shared.');
      }
      if (!response.ok) throw new Error('StatsHunters is unavailable. Try again later.');
      try {
        body = await response.json();
      } catch {
        throw new Error('Share link unavailable. Check that the heatmap is shared.');
      }
    } catch (error) {
      if (error instanceof TypeError || error.name === 'TimeoutError') {
        throw new Error('Could not reach StatsHunters. Try again.');
      }
      throw error;
    }
    if (!Array.isArray(body?.activities) || !Number.isInteger(body.meta?.limit) || body.meta.limit < 1) {
      throw new Error('Unexpected response from StatsHunters.');
    }
    for (const activity of body.activities) {
      for (const tile of Array.isArray(activity?.tiles) ? activity.tiles : []) {
        if (Number.isInteger(tile?.x) && Number.isInteger(tile?.y) &&
            tile.x >= 0 && tile.x < 16384 && tile.y >= 0 && tile.y < 16384) {
          tiles.set(tile.x * 16384 + tile.y, [tile.x, tile.y]);
        }
      }
    }
    if (body.activities.length < body.meta.limit) return [...tiles.values()];
    const lastId = body.activities.at(-1)?.id;
    if (lastId != null) {
      if (lastActivityIds.has(lastId)) throw new Error('StatsHunters repeated a page. Try again.');
      lastActivityIds.add(lastId);
    }
  }
  throw new Error('Could not finish importing this profile.');
}

const profileColors = ['#1558D6', '#00835A', '#8A3EB4', '#B45D00', '#00798A', '#B92C74'];
const mapModes = new Set(['individual', 'missing-all', 'missing-any', 'visited-all']);
const defaultOwnColor = '#C94B0A';
const sharedProfilesReady = migrateSharedProfiles();
let sharedProfileWrites = sharedProfilesReady;

browser.alarms.onAlarm.addListener(({name}) => {
  if (name === sharedProfileRefreshAlarm) return refreshStaleSharedProfiles();
});
browser.runtime.onStartup.addListener(refreshStaleSharedProfiles);
browser.runtime.onInstalled.addListener(refreshStaleSharedProfiles);
ensureSharedProfileAlarm().catch(() => console.warn('Could not schedule friend tile refreshes.'));

async function ensureSharedProfileAlarm() {
  if (!await browser.alarms.get(sharedProfileRefreshAlarm)) {
    await browser.alarms.create(sharedProfileRefreshAlarm, {periodInMinutes: 15});
  }
}

async function migrateSharedProfiles() {
  const {sharedProfile, sharedProfiles} = await browser.storage.local.get(['sharedProfile', 'sharedProfiles']);
  if (!sharedProfile) return;
  if (!sharedProfiles) {
    await browser.storage.local.set({sharedProfiles: [{
      ...sharedProfile, id: crypto.randomUUID(), name: 'Friend 1', color: profileColors[0], enabled: true,
    }]});
  }
  await browser.storage.local.remove('sharedProfile');
}

function summarizeSharedProfiles(profiles, mode) {
  return {mode: mode ?? 'individual', profiles: profiles.map(({id, name, color, enabled, tiles, maxSquare, updatedAt}) => ({
    id, name, color, enabled, count: tiles.length, maxSquare: maxSquare ?? largestSharedSquare(tiles), updatedAt,
  }))};
}

function largestSharedSquare(tiles) {
  const width = 16384;
  const keys = tiles.map(([x, y]) => x * width + y).sort((a, b) => a - b);
  // Store the side of the largest square ending at each visited tile.
  const sides = new Map();
  let largest = 0;
  for (const key of keys) {
    const above = key % width === 0 ? 0 : sides.get(key - 1) ?? 0;
    const left = sides.get(key - width) ?? 0;
    const diagonal = above && left ? sides.get(key - width - 1) ?? 0 : 0;
    const side = 1 + Math.min(above, left, diagonal);
    sides.set(key, side);
    largest = Math.max(largest, side);
  }
  return largest;
}

const sharedViewKeys = ['sharedViewEnabled', 'sharedOwnEnabled', 'sharedOwnColor'];

function sharedViewSettings({sharedViewEnabled, sharedOwnEnabled, sharedOwnColor}) {
  return {enabled: sharedViewEnabled !== false, ownEnabled: sharedOwnEnabled !== false, ownColor: sharedOwnColor || defaultOwnColor};
}

async function getSharedProfiles() {
  const {sharedProfiles = []} = await browser.storage.local.get('sharedProfiles');
  return sharedProfiles;
}

function saveSharedProfiles(update) {
  const write = sharedProfileWrites.then(async () => {
    const profiles = await getSharedProfiles();
    update(profiles);
    await browser.storage.local.set({sharedProfiles: profiles});
    return profiles;
  });
  sharedProfileWrites = write.catch(() => {});
  return write;
}

function hasStaleTiles(profile) {
  return !Number.isFinite(profile.updatedAt) || Date.now() - profile.updatedAt >= sharedProfileMaxAge;
}

async function refreshSharedProfile(id, staleOnly = false) {
  const profiles = await getSharedProfiles();
  const profile = profiles.find(profile => profile.id === id);
  if (!profile) throw new Error('This profile is no longer saved.');
  if (staleOnly && !hasStaleTiles(profile)) return profiles;

  const inFlight = sharedProfileRequests.get(id);
  if (inFlight) return inFlight;
  const request = fetchSharedTiles(profile.code).then(tiles => {
    const maxSquare = largestSharedSquare(tiles);
    const updatedAt = Date.now();
    return saveSharedProfiles(current => {
      const saved = current.find(friend => friend.id === id);
      if (!saved) throw new Error('This profile is no longer saved.');
      Object.assign(saved, {tiles, maxSquare, updatedAt});
    });
  });
  sharedProfileRequests.set(id, request);
  try {
    return await request;
  } finally {
    sharedProfileRequests.delete(id);
  }
}

async function refreshStaleSharedProfiles() {
  if (refreshingStaleProfiles) return;
  refreshingStaleProfiles = true;
  try {
    await sharedProfilesReady;
    for (const {id} of (await getSharedProfiles()).filter(hasStaleTiles)) {
      try {
        await refreshSharedProfile(id, true);
      } catch {
        // Keep the last successful import and retry on the next check.
      }
    }
  } catch {
    console.warn('Could not check the age of saved friend tiles.');
  } finally {
    refreshingStaleProfiles = false;
  }
}

async function addSharedProfile(name, link) {
  const code = parseShareCode(link);
  const checkDuplicate = profiles => {
    if (profiles.some(profile => profile.code === code)) throw new Error('This profile is already saved.');
  };
  checkDuplicate(await getSharedProfiles());
  const tiles = await fetchSharedTiles(code);
  const maxSquare = largestSharedSquare(tiles);
  return saveSharedProfiles(profiles => {
    checkDuplicate(profiles);
    const usedColors = new Set(profiles.map(profile => profile.color));
    const color = profileColors.find(candidate => !usedColors.has(candidate)) ?? profileColors[profiles.length % profileColors.length];
    let number = profiles.length + 1;
    while (profiles.some(profile => profile.name === `Friend ${number}`)) number++;
    profiles.push({
      id: crypto.randomUUID(), name: typeof name === 'string' && name.trim() ? name.trim().slice(0, 40) : `Friend ${number}`,
      code, color, enabled: true, tiles, maxSquare, updatedAt: Date.now(),
    });
  });
}

async function updateSharedProfile(action, {id, name, link, enabled, color, mode} = {}) {
  await sharedProfilesReady;
  if (action === 'mode') {
    if (!mapModes.has(mode)) return {error: 'Select a map mode.'};
    await browser.storage.local.set({sharedMapMode: mode});
    return {mode};
  }
  if (action === 'visibility' || action === 'own-visibility') {
    const key = action === 'visibility' ? 'sharedViewEnabled' : 'sharedOwnEnabled';
    await browser.storage.local.set({[key]: enabled === true});
    return {view: sharedViewSettings(await browser.storage.local.get(sharedViewKeys))};
  }
  if (action === 'own-color') {
    if (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)) return {error: 'Select a valid color.'};
    await browser.storage.local.set({sharedOwnColor: color});
    return {view: sharedViewSettings(await browser.storage.local.get(sharedViewKeys))};
  }
  if (action === 'status') {
    const settings = await browser.storage.local.get(['sharedProfiles', 'sharedMapMode', ...sharedViewKeys]);
    return {...summarizeSharedProfiles(settings.sharedProfiles ?? [], settings.sharedMapMode), view: sharedViewSettings(settings)};
  }
  if (!['add', 'remove', 'refresh', 'toggle', 'color'].includes(action)) return {error: 'Unknown action.'};

  try {
    if (action === 'add') return summarizeSharedProfiles(await addSharedProfile(name, link));
    if (action === 'refresh') return summarizeSharedProfiles(await refreshSharedProfile(id));

    const profiles = await saveSharedProfiles(current => {
      const index = current.findIndex(profile => profile.id === id);
      if (index < 0) throw new Error('This profile is no longer saved.');
      if (action === 'remove') {
        current.splice(index, 1);
      } else if (action === 'toggle') {
        current[index].enabled = enabled === true;
      } else {
        if (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)) throw new Error('Select a valid color.');
        current[index].color = color;
      }
    });
    return summarizeSharedProfiles(profiles);
  } catch (error) {
    return {error: error.message};
  }
}
