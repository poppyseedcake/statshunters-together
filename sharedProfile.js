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

function sharedProfileSummary(profile) {
  if (!profile) return {configured: false};
  return {configured: true, count: profile.tiles.length, updatedAt: profile.updatedAt};
}

async function updateSharedProfile(action, link) {
  if (action === 'status') {
    const {sharedProfile} = await browser.storage.local.get('sharedProfile');
    return sharedProfileSummary(sharedProfile);
  }
  if (!['save', 'remove', 'refresh'].includes(action)) return {error: 'Unknown action.'};
  if (updatingSharedProfile) return {error: 'An update is already running. Try again shortly.'};

  updatingSharedProfile = true;
  try {
    if (action === 'remove') {
      await browser.storage.local.remove('sharedProfile');
      return sharedProfileSummary();
    }
    const {sharedProfile} = await browser.storage.local.get('sharedProfile');
    const code = action === 'save' ? parseShareCode(link) : sharedProfile?.code;
    if (!code) return {error: 'Add a share link first.'};
    const tiles = await fetchSharedTiles(code);
    const profile = {code, tiles, updatedAt: Date.now()};
    await browser.storage.local.set({sharedProfile: profile});
    return sharedProfileSummary(profile);
  } catch (error) {
    return {error: error.message};
  } finally {
    updatingSharedProfile = false;
  }
}
