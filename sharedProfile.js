const shareOrigin = 'https://www.statshunters.com';
let updatingSharedProfile = false;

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
  for (let page = 1; page <= 1000; page++) {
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
  if (updatingSharedProfile) return {error: 'An update is already running. Try again shortly.'};

  updatingSharedProfile = true;
  try {
    const {sharedProfiles = []} = await browser.storage.local.get('sharedProfiles');
    const index = sharedProfiles.findIndex(profile => profile.id === id);
    if (action === 'add') {
      const code = parseShareCode(link);
      if (sharedProfiles.some(profile => profile.code === code)) return {error: 'This profile is already saved.'};
      const usedColors = new Set(sharedProfiles.map(profile => profile.color));
      const color = profileColors.find(candidate => !usedColors.has(candidate)) ?? profileColors[sharedProfiles.length % profileColors.length];
      let number = sharedProfiles.length + 1;
      while (sharedProfiles.some(profile => profile.name === `Friend ${number}`)) number++;
      const tiles = await fetchSharedTiles(code);
      sharedProfiles.push({
        id: crypto.randomUUID(), name: typeof name === 'string' && name.trim() ? name.trim().slice(0, 40) : `Friend ${number}`,
        code, color, enabled: true, tiles, maxSquare: largestSharedSquare(tiles), updatedAt: Date.now(),
      });
    } else {
      if (index < 0) return {error: 'This profile is no longer saved.'};
      const profile = sharedProfiles[index];
      if (action === 'remove') {
        sharedProfiles.splice(index, 1);
      } else if (action === 'toggle') {
        profile.enabled = enabled === true;
      } else if (action === 'color') {
        if (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)) return {error: 'Select a valid color.'};
        profile.color = color;
      } else {
        profile.tiles = await fetchSharedTiles(profile.code);
        profile.maxSquare = largestSharedSquare(profile.tiles);
        profile.updatedAt = Date.now();
      }
    }
    await browser.storage.local.set({sharedProfiles});
    return summarizeSharedProfiles(sharedProfiles);
  } catch (error) {
    return {error: error.message};
  } finally {
    updatingSharedProfile = false;
  }
}
