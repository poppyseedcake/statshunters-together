const ownEndpoints = new Set(['meta', 'tiles', 'routetiles', 'badges', 'user/colors', 'activities/lines']);

browser.runtime.onMessage.addListener((message, sender) => {
  if (message.from === 'statshunters' && ownEndpoints.has(message.payload?.endpoint)) {
    return fetchOwnData(message.payload);
  }
  if (sender.url === browser.runtime.getURL('options.html') && message.sharedProfile) {
    return updateSharedProfile(message.sharedProfile, message.link);
  }
});

async function fetchOwnData({endpoint, hash, data}) {
  if (typeof hash !== 'string' || !hash) return {success: false};
  const url = new URL(`/api/${encodeURIComponent(hash)}/${endpoint}`, statshuntersHost);
  url.search = new URLSearchParams(data).toString();
  try {
    const response = await fetch(url, {credentials: 'omit', redirect: 'error'});
    if (!response.ok) return {success: false, status: response.status};
    return {success: true, data: await response.json()};
  } catch {
    return {success: false};
  }
}
