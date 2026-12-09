var dataTypes = ['hash', 'tile', 'square', 'squarePlanner', 'squareCorners', 'maxCluster', 'cluster', 'routeTile', 'newTile', 'grid', 'showTilesAsOutline', 'opacity', 'disable', 'activities', 'badges'];

var loadSettings = function (type, hasSharedProfile = false) {
  chrome.storage.sync.get(null, function (result) {
    if (type === 'all' && !result.hash && !hasSharedProfile) {
      alert('Open the SH Together extension and enter a StatsHunters API code to show your tiles.');
    }

    if (type == 'all') {
      dataTypes.forEach(function (type) {
        sendData(type, result[type])
      });
    }

    if (['all', 'filters'].includes(type)) {
      var types = [];
      Object.keys(result).forEach(function (res) {
        if (res.startsWith('types_') && result[res]) {
          types.push(res.replace('types_', ''));
        }
      })
      var filters = {
        types: types,
        dateFrom: result['dateFrom'],
        dateTo: result['dateTo']
      }
      sendData('filters', filters)
    }
  });
}

/**
 * Because of CORS in some websites it is not allowed to call
 * the StatsHunters API in the site.
 *
 * So we push data from the injected script to the content-script
 * and from the content-script to the background script.
 *
 * The call to StatsHunters is then done in the background script
 * and the data is pushed back to here and back to the injected script
 */

window.addEventListener('message', (event) => {
  if (event.source === window && event.data?.from === 'statshunters') {
    if (event.data.payload) {
      const ext = typeof browser !== "undefined" ? browser : chrome;
      ext.runtime.sendMessage({from: 'statshunters', payload: event.data.payload})
        .then(response => {
          if (!response?.success) {
            sendData('dataError', {endpoint: event.data.payload.endpoint});
            return;
          }

          // When we fetch tiles we want to check if the square planner current square
          // is the same as the square we get back. If not we want to store the new square
          if (event.data.payload.endpoint == 'tiles') {
            chrome.storage.sync.get('squareCorners', function (result) {
              if (result !== null && result !== undefined) {
                var obj = {'cur': response.data.square};
                if (changed('squareCorners', result.squareCorners, obj)) {
                  chrome.storage.sync.set({'squareCorners' : obj})
                }
              }
            })
          }

          sendData('data', {endpoint: event.data.payload.endpoint, data: response.data})
        })
        .catch(err => {
          console.error("Error sending message:", err);
        });
      return;
    }

    // Handle local storage cache operations
    const ext = typeof browser !== "undefined" ? browser : chrome;
    const cacheKey = event.data.cacheKey;
    if (['getCached', 'setCached'].includes(event.data.type) &&
        (typeof cacheKey !== 'string' || !/^sth-(tiles|activities)-/.test(cacheKey))) return;
    if (event.data.type === 'getCached') {
      ext.storage.local.get(cacheKey, function (result) {
        sendData('cachedData', { cacheKey: cacheKey, data: result[cacheKey] || null });
      });
      return;
    }
    if (event.data.type === 'setCached') {
      var obj = {};
      obj[event.data.cacheKey] = event.data.data;
      ext.storage.local.set(obj);
      return;
    }
    if (event.data.type === 'clearCache') {
      ext.storage.local.remove(['sth-tiles-' + event.data.hash, 'sth-activities-' + event.data.hash]);
      return;
    }

    // Handle storage.sync.set requests
    if (event.data.key && typeof event.data.value !== "undefined") {
      // Only store known keys for safety
      if (dataTypes.includes(event.data.key)) {
        let obj = {};
        obj[event.data.key] = event.data.value;
        chrome.storage.sync.set(obj);
      }
    }
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  sendData(message.key, message.value)
  return true
});

// Listen for storage changes
chrome.storage.onChanged.addListener(function (changes, namespace) {
  if (namespace === 'local') {
    if (changes.sharedProfile) sendData('sharedTiles', changes.sharedProfile.newValue?.tiles ?? []);
    return;
  }
  if (namespace !== 'sync') return;
  var updateTypes = false;
  for (const key in changes) {
    if (changed(key, changes[key].newValue, changes[key].oldValue)) {
      if (key.startsWith('types_') || key.startsWith('date')) {
        updateTypes = true;
      } else {
        var storageChange = changes[key];
        sendData(key, storageChange.newValue)
      }
    }
  }
  if (updateTypes) {
    loadSettings('filters');
  }
});

var changed = function (type, newValue, oldValue) {
  if (type == 'squareCorners' && newValue && oldValue) {
    if (newValue.hasOwnProperty('cur')) {
      if (oldValue.hasOwnProperty('cur')) {
        if (newValue.cur.x1 == oldValue.cur.x1 && newValue.cur.y1 == oldValue.cur.y1 && newValue.cur.x2 == oldValue.cur.x2 && newValue.cur.y2 == oldValue.cur.y2) {
          return false
        }
      }
    }
    return true;
  }
  return newValue !== oldValue;
}

var sendData = function (key, value) {
  window.postMessage({ from: 'statshunters', key: key, value: value }, "*");
}

var init = function () {
  var s = document.createElement('script');
  s.src = chrome.runtime.getURL('statshuntersRouteOverlay.js');
  (document.head || document.documentElement).appendChild(s);
  s.onload = async function () {
    sendData('host', statshuntersHost)
    const {sharedProfile} = await browser.storage.local.get('sharedProfile');
    if (sharedProfile) sendData('sharedTiles', sharedProfile.tiles);
    loadSettings('all', Boolean(sharedProfile));
    s.parentNode.removeChild(s);
  };
}

init();
