var shDebug = function (msg) {
  if (window.statshuntersDebugger) {
    console.log('SH Debug: ', msg)
  }
}

var loading = function () {
  window.routeType = getRouteType();
  window.waitTileUpdate = false;
  if (!checkPage()) {
    // when moving to a not whitelisted page we want to reset the routeMap
    window.routeMap = null;
    shDebug('page is not whitelisted')
    return;
  }

  try {
    if (window.routeMap == null || !(window.routeMap instanceof Object) || checkForType()) {
      getMapForType();
    } else {
      shDebug('already have a map instance')
      return;
    }
  } catch (e) {
    if (e.name && e.name == 'wait') {
      shDebug('error when get map: wait')
      return;
    }
    shDebug('retry loading')
    retryLoading();
    return;
  }

  initAfterMapLoad();
}

var initAfterMapLoad = function () {
  clearStaleOwnLayers();
  addRouteEventListeners();

  statshuntersMapLoaded = true;
  if (statshuntersTilesLoaded) {
    drawAll();
  } else {
    getMeta();
    drawSharedTiles();
  }
  getNewTiles();
}

var initColors = function () {
  if (!ownAccountConfigured) {
    return;
  }

  getData('user/colors', function (data) {
    Object.keys(statshuntersTypes).forEach(function (item) {
      var key = item;
      if (item == 'activities') {
        key = 'defaultLine';
      }

      if (data.colors[key + 'Color']) {
        var color = data.colors[key + 'Color'];
        if (!statshuntersTypes[item].oriColor) {
          statshuntersTypes[item].oriColor = statshuntersTypes[item].color
          statshuntersTypes[item].oriOpacity = statshuntersTypes[item].opacity
        }
        statshuntersTypes[item].color = color.substring(0, 7);
        statshuntersTypes[item].opacity = hexOpacity(color.substring(7, 9));
      } else {
        if (statshuntersTypes[item].oriColor) {
          statshuntersTypes[item].color = statshuntersTypes[item].oriColor
          statshuntersTypes[item].opacity = statshuntersTypes[item].oriOpacity
        }
      }
    })
    drawAll();
    drawActivities();
    drawBadges();
  })
}

// check if the layer has a path
var checkLayerForNewTilesKomoot = function (e) {
  if (e.dataType === 'source' && /^komoot_tour/.test(e.sourceId)) {
    getNewTiles();
  }
}

// the route being planned (line + via points)
var LOCUS_PLANNED_SOURCE = 'planned-track-geometry-source';

var checkLayerForNewTilesLocus = function (e) {
  if (e.dataType == 'source' && e.sourceId == LOCUS_PLANNED_SOURCE) {
    getNewTiles();
  }
}

var checkLayerForNewTilesVeloplanner = function (e) {
  getNewTiles();
}

var checkLayerForNewTilesMapa = function (e) {
  getNewTiles();
}

var checkLayerForNewTilesGarmin = function (e) {
  if (!e.layer.options.isTile && e.layer.options.className != 'polyline-course') {
    if (!e.layer.isToFront || e.layer.isToFront == 0) {
      getNewTiles();
    } else if (e.layer.isToFront > 0) {
      e.layer.isToFront--;
    }
  }
}

var checkLayerForNewTilesStrava = function (e) {
  if (e.dataType == 'source' && e.sourceId.match(/^route-.*-source/)) {
    getNewTiles();
  }
}

var checkLayerForNewTilesGaiagps = function (e) {
  if (e.dataType == 'source' && e.sourceId === 'route-builder-source') {
    getNewTiles();
  }
}

var checkLayerForNewTilesHammerhead = function (e) {
  if (e.dataType == 'source' && e.sourceId.match(/^route-line-source/)) {
    getNewTiles();
  }
}

var checkLayerForNewTilesAlltrails = function (e) {
  if (e.dataType == 'source' && e.sourceId === 'polyline-source-custom-route-active-segment') {
    getNewTiles();
  }
}

// gpx.studio gives every file a source + layer `gpx-<n>` (first free n), plus
// `gpx-<n>-waypoints` / `gpx-<n>-direction` which we skip
var gpxStudioFileId = /^gpx-\d+$/;

var checkLayerForNewTilesGpxStudio = function (e) {
  if (e.dataType == 'source' && gpxStudioFileId.test(e.sourceId)) {
    getNewTiles();
  }
}

/**
 * Add event listeners for the different route builders
 */
var addRouteEventListeners = function () {
  switch (window.routeType) {
    case 'alltrails':
      window.routeMap.on('moveend', drawGrid);
      window.routeMap.on('data', checkLayerForNewTilesAlltrails);
      window.routeMap.on('style.load', () => {
        drawAll();
        drawActivities();
        drawGrid();
        drawBadges();
      });
      break;
    case 'gpxstudio':
      window.routeMap.on('moveend', drawGrid);
      window.routeMap.on('data', checkLayerForNewTilesGpxStudio);
      window.routeMap.on('style.load', () => {
        drawAll();
        drawActivities();
        drawGrid();
        drawBadges();
      });
      break;
    case 'gaiagps':
      window.routeMap.on('moveend', drawGrid);
      window.routeMap.on('data', checkLayerForNewTilesGaiagps);
      window.routeMap.on('style.load', () => {
        drawAll();
        drawActivities();
        drawGrid();
        drawBadges();
      });
      break;
    case 'hammerhead':
      window.routeMap.on('moveend', drawGrid);
      window.routeMap.on('data', checkLayerForNewTilesHammerhead);
      window.routeMap.on('style.load', () => {
        drawAll();
        drawActivities();
        drawGrid();
        drawBadges();
      });
      break;
    case 'geovelo':
      // the route changes come in via the geovelo-routechange window event, see getMapForHookSite
      window.routeMap.on('moveend', drawGrid);
      window.routeMap.on('style.load', () => {
        drawAll();
        drawActivities();
        drawGrid();
        drawBadges();
      });
      break;
    case 'veloplanner':
      window.routeMap.on('moveend', drawGrid);
      window.routeMap.on('data', checkLayerForNewTilesVeloplanner);
      window.routeMap.on('style.load', () => {
        drawAll();
        drawActivities();
        drawGrid();
        drawBadges();
      });
      break;
    case 'komoot':
      window.routeMap.on('moveend', drawGrid);
      window.routeMap.on('data', checkLayerForNewTilesKomoot);
      window.routeMap.on('style.load', () => {
        drawAll();
        drawActivities();
        drawGrid();
        drawBadges();
      });
      break;
    case 'cycle':
    case 'brouter':
    case 'dynamic':
      window.routeMap.on('moveend', drawGrid);
      window.routeMap.on('layeradd', getNewTiles);
      break;
    case 'locusmap':
      window.routeMap.on('moveend', drawGrid);
      window.routeMap.on('data', checkLayerForNewTilesLocus);
      window.routeMap.on('style.load', () => {
        drawAll();
        drawActivities();
        drawGrid();
        drawBadges();
      });
      break;
    case 'outdooractive':
    case 'garmin':
    case 'openrunner':
    case 'plotaroute':
      window.routeMap.on('moveend', drawGrid);
      window.routeMap.on('layeradd', checkLayerForNewTilesGarmin);
      window.routeMap.on('layerremove', checkLayerForNewTilesGarmin);
      break;
    case 'judise':
    case 'applepicycle':
    case 'tempelo':
      // the route changes come in via the site's routechange window event, see getMapForHookSite
      window.routeMap.on('moveend', drawGrid);
      break;
    case 'mapaturystyczna':
      window.routeMap.on('moveend', drawGrid);
      window.routeMap.on('layeradd', checkLayerForNewTilesMapa);
      window.routeMap.on('layerremove', checkLayerForNewTilesMapa);
      break;
    case 'strava':
      window.addEventListener('strava:route:change', onStravaRouteChange);

      window.routeMap.on('moveend', drawGrid);

      // can be removed when old map is gone
      window.routeMap.on('data', checkLayerForNewTilesStrava);
      window.routeMap.on('style.load', () => {
        shDebug('Style changed')
        drawAll();
      });

      break;
    case 'trailmap':
      window.routeMap.on('moveend', drawGrid);

      // Trailmap shows its users an on/off button for the tiles
      if (window.trailmap.registerExtension) {
        window.trailmap.registerExtension({ name: 'StatsHunters' });
        statshuntersHiddenByPage = !window.trailmap.isOverlayVisible();
      }

      // On a re-created map (page change) initAfterMapLoad only redraws the tiles
      drawActivities();
      drawGrid();
      drawBadges();
      getSquarePlanner();

      // window events outlive a map instance, so add them only once
      if (!trailmapListenersAdded) {
        trailmapListenersAdded = true;
        window.addEventListener('trailmap:overlay:visibility', (event) => {
          shDebug('Overlay visible: ' + event.detail.visible);
          statshuntersHiddenByPage = !event.detail.visible;
          drawAllWait();
          drawActivities();
          drawGrid();
          drawBadges();
          getSquarePlanner();
        });
        window.addEventListener('trailmap:route:change', getNewTiles);
        window.addEventListener('trailmap:style:change', () => {
          shDebug('Style changed');
          drawAll();
          drawActivities();
          drawGrid();
          drawBadges();
          getSquarePlanner();
        });
      }
      break;
    case 'mapy':
      var signals = window.routeMap.getSignals();
      signals.addListener(window, "zoom-stop", function () {
        drawGrid();
        getNewTiles();
      });
      signals.addListener(window, "layer-enable", function (e) {
        if (e.target.constructor.NAME == 'SMap.Layer.Geometry' && e.target._id !== overlayLayerId('newTile')) {
          getNewTiles();
        }
      });
      signals.addListener(window, "map-pan", function () {
        window.setTimeout(() => {
          drawGrid();
          getNewTiles()
        }, 100)
      });
      break;
    case 'mapy-wasm':
      window.routeMap.onViewChange(function () {
        drawGrid();
        getNewTiles();
      });
      break;
    case 'ridewithgps':
      window.addEventListener("mouseup", function () {
        if (!window.routeMap) {
          return;
        }
        setTimeout(getNewTiles, 500);
        setTimeout(checkRwgpsMapChange, 500)
      });

      if (rideWithGpsIsGoogle) {
        window.routeMap.addListener('zoom_changed', drawGrid)
        window.routeMap.addListener('dragend', drawGrid)
      } else {
        const map = window.routeMap;
        map.on('moveend', drawGrid);

        // Intercept setStyle to preserve our custom layers so RWGPS route
        // updates don't wipe them, eliminating the redraw flicker.
        const origSetStyle = map.setStyle.bind(map);
        map.setStyle = function (style, options) {
          const accountVersion = ownAccountVersion;
          return origSetStyle(style, {
            ...options,
            transformStyle: (previousStyle, nextStyle) => preserveRwgpsOverlays(previousStyle, nextStyle, accountVersion)
          });
        };

        map.on('style.load', () => {
          if (map !== window.routeMap) return;
          if (!map.getSource(overlayLayerId('tile'))) {
            // transformStyle not supported or first load — full redraw needed
            drawAllWait();
            drawActivities();
            drawGrid();
            drawBadges();
          }
          getNewTiles();
        });
      }
      break;
  }
}

var checkRwgpsMapChange = function () {
  if (!window.rwgps || !window.rwgps.MapDelegate || !window.rwgps.MapDelegate.props) {
    return;
  }
  if (!rideWithGpsIsGoogle && window.rwgps.MapDelegate.props.mapInstance.__gm) {
    shDebug('RWGPS is google')
    rideWithGpsIsGoogle = true;
    window.routeMap = null;
    loading();
  } else if (rideWithGpsIsGoogle && !window.rwgps.MapDelegate.props.mapInstance.__gm) {
    shDebug('RWGPS is not google')
    rideWithGpsIsGoogle = false;
    window.routeMap = null;
    loading();
  }
}

/**
* Check for single pages if we are on the route page
*/
var checkPage = function () {
  switch (window.routeType) {
    case 'openrunner':
      return window.location.pathname.match(/\/{0,1}([a-z]*)\/route-planner/);
    case 'hammerhead':
      return window.location.pathname.startsWith('/routes/');
    case 'geovelo':
      // /route/, /en/route/, /fr/route/computed-route/<id>/, ...
      return /^\/([a-z]{2}\/)?route(\/|$)/.test(window.location.pathname);
    case 'tempelo':
      // Ride Builder /<lang>/plan/new, /<lang>/plan/<id>; Ride Route /<lang>/route/setup, /<lang>/route/forecast
      return /^\/[a-z]{2}\/(plan|route)(\/|$)/.test(window.location.pathname);
    case 'ridewithgps':
      return window.location.pathname.startsWith('/routes/new') ||
        window.location.pathname.match(/^\/routes\/[^\/]+\/edit/);
    case 'komoot':
      return window.location.pathname.startsWith('/plan') ||
        window.location.pathname.match(/\/([a-z]+)-([a-z]+)\/plan/) ||
        window.location.pathname.match(/\/tour\/([0-9]+)\/edit/) ||
        window.location.pathname.match(/\/collection\/([0-9]+)\/edit-trip/);
  }
  return true;
}

/**
 * Check if the map is still valid
 */
var checkForType = function () {
  switch (window.routeType) {
    case 'strava':
      return window.routeMap != null && window.routeMap instanceof Object;
    case 'komoot':
      return window.routeMap != null && window.routeMap instanceof Object && !window.routeMap.getCanvasContainer().checkVisibility();
    case 'trailmap':
      // the map is re-created on some page changes
      return !window.trailmap || window.routeMap !== window.trailmap.getMap();
    case 'judise':
    case 'applepicycle':
    case 'geovelo':
    case 'tempelo':
      // the route editor (and its map) can be re-created by the site
      return window.routeMap !== getHookSiteMap(hookSites[window.routeType]);
  }
  return false;
}

/**
* Get the type of route builder based on the location host
*/
var getRouteType = function () {
  if (window.location.host.indexOf("komoot") >= 0) {
    return 'komoot';
  } else if (window.location.host.indexOf("mapy") >= 0) {
    return 'mapy';
  } else if (window.location.host == "brouter.de") {
    return 'brouter';
  } else if (window.location.host == "bikerouter.de") {
    return 'brouter';
  } else if (window.location.host == "brouter.m11n.de") {
    return 'brouter';
  } else if (window.location.host == "brouter.damsy.net") {
    return 'brouter';
  } else if (window.location.host == "ridewithgps.com") {
    return 'ridewithgps';
  } else if (window.location.host.indexOf("outdooractive") >= 0) {
    return 'outdooractive';
  } else if (window.location.host == "connect.garmin.com") {
    return 'garmin';
  } else if (window.location.host == "cycle.travel") {
    return 'cycle';
  } else if (window.location.host == "dashboard.hammerhead.io") {
    return 'hammerhead'
  } else if (window.location.host == "www.gaiagps.com") {
    return 'gaiagps'
  } else if (window.location.host == "web.locusmap.app" || window.location.host == 'web.dev.locusmap.app') {
    return 'locusmap'
  } else if (window.location.host == "dynamic.watch") {
    return 'dynamic'
  } else if (window.location.host == "mapa-turystyczna.pl") {
    return 'mapaturystyczna'
  } else if (window.location.host == "www.alltrails.com") {
    return 'alltrails'
  } else if (window.location.host == "www.openrunner.com") {
    return 'openrunner'
  } else if (window.location.host == "gpx.studio") {
    return 'gpxstudio'
  } else if (window.location.host == "veloplanner.com") {
    return 'veloplanner'
  } else if (window.location.host == "www.plotaroute.com") {
    return 'plotaroute'
  } else if (window.location.host == "trailmap.fi" || window.location.host == "web.trailmap.fi" || window.location.host == "trailmap.guide" || window.location.host == "web.trailmap.guide") {
    return 'trailmap'
  } else if (window.location.host == "judise.nl" || window.location.host == "www.judise.nl") {
    return 'judise'
  } else if (window.location.host == "applepicycle.com" || window.location.host == "www.applepicycle.com") {
    return 'applepicycle'
  } else if (window.location.host == "geovelo.app" || window.location.host == "www.geovelo.app" || window.location.host == "dev.geovelo.app") {
    return 'geovelo'
  } else if (window.location.host == "tempelo.app" || window.location.host == "review.tempelo.app") {
    return 'tempelo'
  } else {
    return 'strava';
  }
  return false;
}

var PDDwCZM = function (object, maxMileage, stopAtPrefix) {
  let mileage = 0;
  const visited = [];
  const queue = [{
    object: object,
    path: [],
  }];

  while (queue.length > 0) {
    const next = queue.shift();

    if (!next.object || visited.includes(next.object)) {
      continue;
    }

    if (next.object._mapId) {
      return next.object;
    }

    visited.push(next.object);

    for (const property of Object.getOwnPropertyNames(next.object)) {
      if (stopAtPrefix && property.startsWith(stopAtPrefix)) {
        return next.object[property];
      }

      queue.push({
        object: next.object[property],
        path: [...next.path, property],
      });
    }
    if (mileage++ > maxMileage) {
      return null;
    }
  }
  return null;
}

/**
* Get the map based on the type
*/
var getMapForType = function () {
  var mapClass = null;
  switch (window.routeType) {
    case 'cycle':
      window.routeMap = window.map.map;
      break;
    case 'gaiagps':
      if (window.map) {
        window.routeMap = window.map;
      } else {
        throw 'wait until map is ready';
      }
      break;
    case 'dynamic':
      window.routeMap = window.map;
      break;
    case 'plotaroute':
      if (window.map) {
        window.routeMap = window.map;
      } else {
        throw 'wait until map is ready';
      }
      break;
    case 'openrunner':
      window.routeMap = window.mapsPlaceholder[0];
      break;
    case 'outdooractive':
    case 'garmin':
      if (window.routeMap && !document.body.contains(window.routeMap.getContainer())) {
        window.routeMap = false;
      }

      if (!window.routeMap) {
        var self = this;
        L.Map.addInitHook(function () {
          shDebug('Add init hook');
          this.whenReady(function () {
            shDebug('map ready in init hook');
            window.routeMap = this;
            self.initAfterMapLoad();
          })
        });
        throw { name: 'wait', message: 'hook added, wait for next' };
      }
      break;
    case 'gpxstudio':
      if (window._map) {
        window.routeMap = window._map;
      } else {
        throw 'wait until map is ready';
      }
      break;
    case 'mapy':
      if (!window.routeMap) {
        var wasmComponent = window.Mapy && typeof window.Mapy.getComponent === 'function'
          ? window.Mapy.getComponent('wasm')
          : null;

        if (wasmComponent && wasmComponent.wasm) {
          shDebug('Mapy renderer: WASM/vector (window.routeType = mapy-wasm)');
          window.routeType = 'mapy-wasm';
          window.routeMap = createMapyWasmShim(wasmComponent.wasm);
          break;
        }

        // The wasm bridge (if this session is bucketed into Mapy's WASM AB
        // test) can take several seconds to finish loading. Give it a fair
        // chance before falling through to the classic SMap.prototype.setZoom
        // hook below: Mapy's own bootstrap builds a classic (but hidden,
        // 0x0-sized) SMap instance and calls .setZoom() on it almost
        // immediately, even in wasm sessions - well before wasm is ready -
        // so installing that hook too early would win the race every time
        // and permanently lock window.routeMap onto the invisible classic
        // canvas. (Can't gate this on the AB-test cookie - it's httpOnly,
        // invisible to document.cookie.)
        //
        // Note this needs an explicit retry: loading()'s catch block only
        // reschedules itself for exceptions NOT named 'wait' - the 'wait'
        // path (used everywhere else in this switch for a hook-and-listen
        // pattern) just returns, relying on some later async event to call
        // initAfterMapLoad() directly. There's no such event here, so
        // without this we'd throw exactly once and then wait forever.
        mapyWasmWaitAttempts++;
        if (mapyWasmWaitAttempts < 60) {
          retryLoading(100);
          throw { name: 'wait', message: 'waiting for wasm to finish loading' };
        }

        if (SMap) {
          if (!SMap.prototype.prevZoom) {
            shDebug('Mapy renderer: classic/SMap (window.routeType = mapy, no wasm bridge found after ' + mapyWasmWaitAttempts + ' checks)');
            this.showZoomInfoWindow();
            var self = this;
            SMap.prototype.prevZoom = SMap.prototype.setZoom;
            SMap.prototype.setZoom = function (a, b, c) {
              if (!window.routeMap) {
                window.routeMap = this.getMap();

                self.initAfterMapLoad();
                document.getElementById('statshunters-info').remove();
              }
              this.prevZoom(a, b, c)
            }
          }
          throw { name: 'wait', message: 'hook added, wait for next' };
        }

        throw { name: 'wait', message: 'waiting for SMap or wasm' };
      }
      break;
    case 'veloplanner':
      if (window.map) {
        window.routeMap = window.map;
      } else {
        throw 'wait until map is ready';
      }
      break;
    case 'komoot':
      shDebug('start looking for komoot map');
      var elements = document.getElementsByTagName('*');
      for (const el of elements) {
        if ((el.className && el.className.toString().toLowerCase().includes("map"))) {
          shDebug('look for map')
          var react = PDDwCZM(el, 5000, '__reactInternal');
          if (react) {
            shDebug('found level one react')
            var map = PDDwCZM(react, 25000);
            if (map && map instanceof Object) {
              shDebug('found map')
              window.routeMap = map;
              break;
            }
          }
        }
      }
      if (window.routeMap == null || !(window.routeMap instanceof Object)) {
        throw 'route map is null try again'
      }
      break;
    case 'alltrails':
      // the old version uses 'map'
      var element = document.getElementById('map');
      if (element == null) {
        // the new version uses 'defaultMap'
        element = document.getElementById('defaultMap');
        window.routeMap = Object.entries(element)[0][1].child.memoizedProps.value.map.getMap();
      } else {
        window.routeMap = Object.entries(element)[0][1].return.memoizedProps.value.mapInstance;
      }
      break;
    case 'brouter':
      window.routeMap = BR.debug.map;
      break;
    case 'ridewithgps':
      var instance = window.rwgps.MapDelegate.getMapInstance();
      if (instance == null) {
        shDebug('not loaded yet')
        throw 'rwgp map not loaded yet'
      }

      rideWithGpsIsGoogle = !!window.rwgps.MapDelegate.props.mapInstance.__gm;
      window.routeMap = instance;
      break;
    case 'hammerhead':
      var elements = document.getElementsByClassName('mapboxgl-map');
      if (elements[0] == null) {
        throw 'mapbox element not found';
      }

      var element = elements[0];
      var react = PDDwCZM(element, 5000, '__reactInternal');
      if (react) {
        shDebug('found level one react')
        var map = PDDwCZM(react, 25000);
        if (map && map instanceof Object) {
          shDebug('found map')
          window.routeMap = map;
          break;
        }
      }
      if (window.routeMap == null || !(window.routeMap instanceof Object)) {
        throw 'route map is null try again'
      }
      break;
    case 'strava':
      if (window.strava && window.strava.maps && window.strava.maps.getMap()) {
        window.routeMap = window.strava.maps.getMap();
        break;
      }

      var elements = document.getElementsByClassName('mapboxgl-map');
      if (elements[0] == null) {
        throw 'mapbox element not found';
      }

      var element = elements[0];
      Object.entries(element).find(([k, _]) => k.startsWith('__react'))[1].return.memoizedProps.mapboxRef((x) => (window.routeMap = x, x));
      if (window.routeMap == null) {
        shDebug('Route map is null try again')
        throw 'route map is null try again'
      }
      break;
    case 'mapaturystyczna':

      if (!origFireDOMEvent) {
        origFireDOMEvent = L.Map.prototype._fireDOMEvent;
      }

      var self = this;
      L.Map.prototype._fireDOMEvent = function (e, type) {
        if (!window.routeMap) {
          if (type == 'mousemove') {
            window.routeMap = this;
            self.initAfterMapLoad();
          }
        }
        origFireDOMEvent.call(this, ...arguments);
      }

      for (const [ev, _handleDOMEvent] of Object.entries(document.getElementsByClassName('leaflet-container')?.[0]._leaflet_events)) {
        if (ev.startsWith('click')) {
          _handleDOMEvent(new Event('getRouteMap'));
          break;
        }
      }

      break;
    case 'locusmap':
      if (window.mapInstance) {
        window.routeMap = window.mapInstance;
        break;
      }

      throw 'route map is null try again';
    case 'trailmap':
      if (window.trailmap && window.trailmap.getMap()) {
        window.routeMap = window.trailmap.getMap();
        break;
      }

      // not every Trailmap page has a map: wait for trailmap:map:ready, don't poll
      throw { name: 'wait', message: 'wait for trailmap:map:ready' };
    case 'judise':
    case 'applepicycle':
    case 'geovelo':
    case 'tempelo':
      getMapForHookSite(hookSites[window.routeType]);
      break;
  }

}

/**
* For Mapy show a info dialog to notifiy that you need to zoom before it works
*/
var showZoomInfoWindow = function () {
  const newDiv = document.createElement("div");
  newDiv.id = 'statshunters-info';
  newDiv.style.cssText = 'top:0;margin-left:-175px;left:50%;position:absolute;width:350px;height:30px;line-height:30px;z-index:100;background:#FFF;text-align:center;';
  const newContent = document.createTextNode("Zoom to activate or refresh StatsHunters tiles");
  newDiv.appendChild(newContent);
  document.body.appendChild(newDiv);
}

/**
* Calc long 2 tile
*/
var long2tile = function (long, zoom) {
  return Math.floor(longitudeInTiles(long, zoom));
}

function longitudeInTiles(long, zoom) {
  return (long + 180) / 360 * Math.pow(2, zoom);
}

/**
* Calc lat 2 tile
*/
var lat2tile = function (lat, zoom) {
  return Math.floor(latitudeInTiles(lat, zoom));
}

function latitudeInTiles(lat, zoom) {
  return (1 - Math.log(Math.tan(lat * Math.PI / 180) + 1 / Math.cos(lat * Math.PI / 180)) / Math.PI) / 2 * Math.pow(2, zoom);
}

/**
* Calc tile 2 long
*/
var tile2long = function (x, z) {
  return (x / Math.pow(2, z) * 360 - 180);
}

/**
* Calc tile 2 lat
*/
var tile2lat = function (y, z) {
  var n = Math.PI - 2 * Math.PI * y / Math.pow(2, z);
  return (180 / Math.PI * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))));
}

/**
* Create geojson features for tiles
*/
var createFeatures = function (tiles) {
  var features = [];
  tiles.forEach(function (item) {
    features.push(createFeature(item[0], item[1], item[0], item[1]));
  });
  return features;
}

/**
* Create geojson feature for tile or square
*/
var createFeature = function (x1, y1, x2, y2) {
  var topLat = this.tile2lat(y1, 14);
  var topLng = this.tile2long(x1, 14);
  var bottomLat = this.tile2lat(parseInt(y2) + 1, 14);
  var bottomLng = this.tile2long(parseInt(x2) + 1, 14);
  var coor = [[[bottomLng, bottomLat], [bottomLng, topLat], [topLng, topLat], [topLng, bottomLat], [bottomLng, bottomLat]]];
  return {
    "type": "Feature",
    "geometry": {
      "type": "Polygon",
      "coordinates": coor
    }
  };
}

/**
* Compute boundary edges of a tile set and trace them into GeoJSON polygon rings.
* Tiles are [x, y] pairs at zoom 14.
*/
var tilesToOutlineGeoJSON = function (tiles) {
  if (!tiles || tiles.length === 0) return null;

  // Normalize to integers — newTile stores coordinates as strings after split('-')
  tiles = tiles.map(function (t) { return [+t[0], +t[1]]; });

  var tileSet = new Set(tiles.map(function (t) { return t[0] + ',' + t[1]; }));

  var allEdges = new Set();
  tiles.forEach(function (t) {
    var x = t[0], y = t[1];
    if (!tileSet.has(x + ',' + (y - 1)))     allEdges.add(x + ',' + y + ',' + (x + 1) + ',' + y);
    if (!tileSet.has((x + 1) + ',' + y))     allEdges.add((x + 1) + ',' + y + ',' + (x + 1) + ',' + (y + 1));
    if (!tileSet.has(x + ',' + (y + 1)))     allEdges.add((x + 1) + ',' + (y + 1) + ',' + x + ',' + (y + 1));
    if (!tileSet.has((x - 1) + ',' + y))     allEdges.add(x + ',' + (y + 1) + ',' + x + ',' + y);
  });

  if (allEdges.size === 0) return null;

  var dirDeltas = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  var getDir = function (fx, fy, tx, ty) { return tx > fx ? 0 : ty > fy ? 1 : tx < fx ? 2 : 3; };

  var usedEdges = new Set();
  var rings = [];

  allEdges.forEach(function (edge) {
    if (usedEdges.has(edge)) return;
    var p = edge.split(',').map(Number);
    var sx = p[0], sy = p[1], fx = p[2], fy = p[3];
    usedEdges.add(edge);

    var ring = [];
    var cx = sx, cy = sy, nx = fx, ny = fy;
    var prevDir = getDir(sx, sy, fx, fy);

    for (var safety = 0; safety < 200000; safety++) {
      ring.push([cx, cy]);
      cx = nx; cy = ny;
      if (cx === sx && cy === sy) break;

      var found = false;
      for (var i = 1; i <= 4; i++) {
        var tryDir = (prevDir + i) % 4;
        var ex = cx + dirDeltas[tryDir][0], ey = cy + dirDeltas[tryDir][1];
        var eKey = cx + ',' + cy + ',' + ex + ',' + ey;
        if (allEdges.has(eKey) && !usedEdges.has(eKey)) {
          usedEdges.add(eKey);
          nx = ex; ny = ey;
          prevDir = tryDir;
          found = true;
          break;
        }
      }
      if (!found) break;
    }
    if (ring.length >= 3) rings.push(ring);
  });

  if (rings.length === 0) return null;

  var geoRings = rings.map(function (ring) {
    var geo = ring.map(function (c) { return [tile2long(c[0], 14), tile2lat(c[1], 14)]; });

    // Remove consecutive collinear points (straight tile edges produce many collinear
    // vertices). Leaving them in causes earcut triangulation artifacts in Mapbox at
    // higher zoom levels, producing the characteristic X / triangular-cutout pattern.
    var simplified = [geo[0]];
    for (var i = 1; i < geo.length; i++) {
      var prev = simplified[simplified.length - 1];
      var curr = geo[i];
      var next = geo[(i + 1) % geo.length];
      var cross = (curr[0] - prev[0]) * (next[1] - prev[1]) - (curr[1] - prev[1]) * (next[0] - prev[0]);
      if (Math.abs(cross) > 1e-10) {
        simplified.push(curr);
      }
    }
    simplified.push(simplified[0]);

    // Reverse for RFC 7946 winding: exterior rings CCW, holes CW
    return simplified.reverse();
  });

  var signedArea = function (ring) {
    var a = 0;
    for (var i = 0; i < ring.length - 1; i++)
      a += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
    return a;
  };

  // After reversal: exterior rings are CCW (SA > 0), holes are CW (SA < 0)
  var exterior = geoRings.filter(function (r) { return signedArea(r) > 0; });
  var holes    = geoRings.filter(function (r) { return signedArea(r) < 0; });

  if (exterior.length === 0) return null;

  var pointInRing = function (lng, lat, ring) {
    var inside = false, n = ring.length - 1;
    for (var i = 0, j = n - 1; i < n; j = i++) {
      var xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
      if ((yi > lat) !== (yj > lat) && lng < (xj - xi) * (lat - yi) / (yj - yi) + xi)
        inside = !inside;
    }
    return inside;
  };

  if (exterior.length === 1) {
    return [{
      'type': 'Feature',
      'geometry': { 'type': 'Polygon', 'coordinates': [exterior[0]].concat(holes) },
      'properties': {}
    }];
  }

  return exterior.map(function (ext) {
    return {
      'type': 'Feature',
      'geometry': {
        'type': 'Polygon',
        'coordinates': [ext].concat(holes.filter(function (h) { return pointInRing(h[0][0], h[0][1], ext); }))
      },
      'properties': {}
    };
  });
};

/**
* Draw grid
*/
var drawGrid = function () {
  if (sharedViewEnabled && (sharedMapMode === 'missing-all' || sharedMapMode === 'missing-any')) {
    clearTimeout(comparisonTimer);
    comparisonTimer = setTimeout(drawComparisonTiles, 100);
  }
  if (!window.routeMap) return;
  if (!statshuntersTilesLoaded || statshuntersDisable || statshuntersHiddenByPage ||
      !statshuntersShowGrid || window.routeMap.getZoom() < 9) {
    removeLayerFromMap('grid', true);
    return;
  }

  var data = {
    'type': 'Feature',
    'properties': {},
    'geometry': {
      'type': 'MultiLineString',
      'coordinates': getGridLines()
    }
  };

  addLayerToMap(data, 'grid');
}

/**
* Get layer options for leaflet feature
*/
var getLayerOptionsLeaflet = function (type) {
  switch (type) {
    case 'badges':

      return {
        'isTile': true,
        'z-index': statshuntersTypes[type].zindex,
        pointToLayer: function (feature, latlng) {
          return L.circleMarker(latlng, {
            renderer: getBadgeRendererLeaflet(),
            radius: 8,
            fillColor: badgeColor(feature),
            color: "#000",
            weight: 1,
            opacity: 1,
            fillOpacity: 0.8,
            isTile: true
          }).bindTooltip(badgeTooltipContent(feature.properties))
            .on('tooltipopen', function (e) {
              e.tooltip.getElement().style.padding = '2px 6px';
            });
        }
      }
    case 'grid':
      return {
        'isTile': true,
        'z-index': statshuntersTypes[type].zindex,
        'style': {
          'color': statshuntersTypes[type].color,
          'weight': 1,
          'opacity': unifyOpacity(statshuntersTypes[type].opacity),
        }
      }
    case 'squarePlanner':
      return {
        'interactive': false,
        'isTile': false,
        'z-index': statshuntersTypes[type].zindex,
        'style': {
          'color': statshuntersTypes[type].color,
          'fillColor': statshuntersTypes[type].color,
          'weight': 2,
          'opacity': unifyOpacity(statshuntersTypes[type].opacity),
          'fillOpacity': 0,
        }
      }
    default:
      return {
        'interactive': false,
        'isTile': true,
        'style': {
          'color': statshuntersTypes[type].color,
          'fillColor': statshuntersTypes[type].color,
          'weight': 1,
          'opacity': unifyOpacity(statshuntersTypes[type].opacity),
          'fillOpacity': unifyOpacity(statshuntersTypes[type].opacity)
        }
      }
  }
}

/**
* Badges get their own pane above the overlay pane: on BRouter
* bringPathLayerToFront raises the route canvas over our SVG in the overlay
* pane, which would swallow the badge mouse events (tooltip).
*
* The pane gets its own renderer from window.L: cycle.travel's map comes from
* a second, bundled Leaflet copy, and its renderer bounds fail the instanceof
* checks of our circle markers, so the dots were never drawn. cycle.travel's
* `svg { max-width: 100%; height: auto }` also collapses the svg to 0x0 inside
* the 0x0 pane (Leaflet only exempts the overlay pane), so it is sized inline
*/
var getBadgeRendererLeaflet = function () {
  var map = window.routeMap;
  if (!map._statshuntersBadgeRenderer) {
    map.createPane('statshuntersBadges').style.zIndex = 450;
    var renderer = L.svg({ pane: 'statshuntersBadges' });
    renderer.on('update', function () {
      var size = renderer._bounds.getSize();
      renderer._container.style.maxWidth = 'none';
      renderer._container.style.maxHeight = 'none';
      renderer._container.style.width = size.x + 'px';
      renderer._container.style.height = size.y + 'px';
    });
    map._statshuntersBadgeRenderer = renderer;
  }
  return map._statshuntersBadgeRenderer;
}

/**
* Get layer options for gmap feature
*/
var getLayerOptionsGmap = function (type) {
  switch (type) {
    case 'badges':
      return {
        'circle-radius': 10,
        'circle-color': badgeColorExpression(),
        'circle-stroke-color': '#000000',
        'circle-stroke-width': 2
      }
    case 'activities':
      return {
        'line-color': statshuntersTypes[type].color,
        'line-width': 1,
        'line-opacity': unifyOpacity(statshuntersTypes[type].opacity)
      }
    case 'grid':
      return {
        'line-color': statshuntersTypes[type].color,
        'line-opacity': unifyOpacity(statshuntersTypes[type].opacity)
      }
    case 'squarePlanner':
      return {
        'line-color': statshuntersTypes[type].color,
        'line-width': 2,
        'line-opacity': unifyOpacity(statshuntersTypes[type].opacity)
      }
    default:
      return {
        'fill-color': statshuntersTypes[type].color,
        'fill-opacity': unifyOpacity(statshuntersTypes[type].opacity)
      }
  }
}

/**
* Get layer options for mapbox feature
*/
var getLayerOptionsMapbox = function (type) {
  switch (type) {
    case 'badges':
      return {
        'type': 'circle',
        'paint': {
          'circle-radius': 10,
          'circle-color': badgeColorExpression(),
          'circle-stroke-color': '#000000',
          'circle-stroke-width': 2
        },
      }
    case 'activities':
    case 'grid':
      return {
        'type': 'line',
        'paint': {
          'line-color': statshuntersTypes[type].color,
          'line-width': 1,
          'line-opacity': unifyOpacity(statshuntersTypes[type].opacity)
        }
      }
    case 'squarePlanner':
      return {
        'type': 'line',
        'paint': {
          'line-color': statshuntersTypes[type].color,
          'line-width': 2,
          'line-opacity': unifyOpacity(statshuntersTypes[type].opacity)
        }
      }
    default:
      return {
        'type': 'fill',
        'layout': {},
        'paint': {
          'fill-color': statshuntersTypes[type].color,
          'fill-opacity': unifyOpacity(statshuntersTypes[type].opacity)
        }
      }
  }
}

const overlayLayerPrefix = 'sh-together-';

function overlayLayerId(type) {
  return overlayLayerPrefix + type;
}

function isOverlayMapboxLayer(layer) {
  return layer?.metadata?.['statshunters:overlay'] === true;
}

function isCurrentAccountOverlay(layer) {
  return isOverlayMapboxLayer(layer) && layer.metadata['statshunters:accountVersion'] === ownAccountVersion;
}

function preserveRwgpsOverlays(previousStyle, nextStyle, accountVersion) {
  const requestIsCurrent = accountVersion === ownAccountVersion;
  const rejectedSources = new Set();
  const nextLayers = (nextStyle.layers ?? []).filter(layer => {
    if (!isOverlayMapboxLayer(layer) || (requestIsCurrent && isCurrentAccountOverlay(layer))) return true;
    rejectedSources.add(layer.source);
    return false;
  });
  const nextLayerIds = new Set(nextLayers.map(layer => layer.id));
  const preservedLayers = (previousStyle?.layers ?? [])
    .filter(layer => isCurrentAccountOverlay(layer) && !nextLayerIds.has(layer.id));
  const layers = [...nextLayers, ...preservedLayers];
  const overlaySources = new Set(layers.filter(isCurrentAccountOverlay).map(layer => layer.source));
  const plannerSources = new Set(nextLayers.filter(layer => !isOverlayMapboxLayer(layer)).map(layer => layer.source));

  const nextSources = Object.fromEntries(Object.entries(nextStyle.sources ?? {}).filter(([id]) => {
    if (rejectedSources.has(id)) return false;
    if (!id.startsWith(overlayLayerPrefix) || plannerSources.has(id)) return true;
    return requestIsCurrent && overlaySources.has(id);
  }));
  const preservedSources = Object.fromEntries(Object.entries(previousStyle?.sources ?? {})
    .filter(([id]) => overlaySources.has(id) && !Object.hasOwn(nextSources, id)));

  return {...nextStyle, sources: {...preservedSources, ...nextSources}, layers};
}

const overlayStatesByMap = new WeakMap();

function overlayState(map) {
  let state = overlayStatesByMap.get(map);
  if (!state) {
    state = {layers: new Map(), missingProfileLayers: new Set(), ownAccountVersion: undefined};
    overlayStatesByMap.set(map, state);
  }
  return state;
}

/**
* Add layer to map
*/
var addLayerToMap = function (data, type) {
  switch (window.routeType) {
    case 'mapy':
      return addLayerToMapy(data, type)
    case 'mapy-wasm':
      return addLayerToMapyWasm(data, type)
    case 'strava':
    case 'hammerhead':
    case 'komoot':
    case 'alltrails':
    case 'veloplanner':
    case 'gpxstudio':
    case 'gaiagps':
    case 'locusmap':
    case 'trailmap':
    case 'geovelo':
      return addLayerToMapMapbox(data, type)
    case 'cycle':
    case 'brouter':
    case 'outdooractive':
    case 'garmin':
    case 'dynamic':
    case 'mapaturystyczna':
    case 'openrunner':
    case 'plotaroute':
    case 'judise':
    case 'applepicycle':
    case 'tempelo':
      return addLayerToMapLeaflet(data, type)
    case 'ridewithgps':
      if (rideWithGpsIsGoogle) {
        return addLayerToMapGmap(data, type)
      }
      return addLayerToMapMapbox(data, type)
  }
}

/**
 * Convert Hex to decimal opacity
 */
var hexOpacity = function (hex) {
  return (parseInt(hex, 16) / (255 / 100)) / 100;
}

var unifyOpacity = function (opacity) {
  return Math.min(1, opacity * (statshuntersOpacity / 10));
}

/**
* Add layer to Mapy map
*/
var addLayerToMapy = function (data, type) {
  var options = {
    color: statshuntersTypes[type].color,
    outlineColor: statshuntersTypes[type].color,
    outlineWidth: 0.5,
    outlineOpacity: unifyOpacity(statshuntersTypes[type].opacity),
    opacity: unifyOpacity(statshuntersTypes[type].opacity),
    width: 0.1,
  }

  if (type == 'squarePlanner') {
    options.opacity = 0;
    options.outlineWidth = 1;
  }

  if (type == 'activities' || type == 'grid') {
    options.width = 1;
  }

  const map = window.routeMap;
  const id = overlayLayerId(type);
  const {layers} = overlayState(map);
  let layer = map.getLayer(id);
  if (layer && layer !== layers.get(type)) return;
  if (!layer) {
    layer = new SMap.Layer.Geometry(id);
    map.addLayer(layer);
    layers.set(type, layer);
    layer.enable();
  }
  layer.removeAll();

  if (data.features) {
    data.features.forEach(function (item) {
      var points = [];
      if (item.geometry.type == 'LineString') {
        var coor = item.geometry.coordinates;
        var type = SMap.GEOMETRY_POLYLINE;
        coor.forEach(function (co) {
          points.push(SMap.Coords.fromWGS84(co[0], co[1]))
        })
      } else if (item.geometry.type == 'Point') {
        var co = item.geometry.coordinates;
        var type = SMap.GEOMETRY_CIRCLE;

        var angle = 0.005;
        points.push(SMap.Coords.fromWGS84(co[0], co[1]))
        points.push(SMap.Coords.fromWGS84(co[0] + angle, co[1]))
      } else {
        var coords = item.geometry.coordinates;
        var type = SMap.GEOMETRY_POLYGON;
        if (coords.length > 1) {
          // Bridge technique: merge exterior + hole rings into one polygon path so
          // the nonzero fill rule leaves hole areas unfilled.
          //
          // Critical: the bridge segments MUST be coincident (eN→h0 forward, h0→eN
          // back) so they don't enclose any corridor. Bridging back to e0 instead of
          // eN creates a V-shape with winding = 0 in the corridor, producing a visible
          // triangular gap in the fill. After all holes, close to e0 separately.
          //
          // Path shape: [e0…eN, h0…hM h0, eN, (next hole…eN,) e0]
          // Bridge stroke artifact is suppressed by near-zero outlineWidth/width.
          var ext = coords[0].slice(0, -1);  // [e0, ..., eN]
          var merged = ext.slice();
          for (var hi = 1; hi < coords.length; hi++) {
            var holeRing = coords[hi];
            for (var pi = 0; pi < holeRing.length; pi++) merged.push(holeRing[pi]);
            merged.push(ext[ext.length - 1]);  // bridge back to eN (coincident with forward)
          }
          merged.push(ext[0]);  // close exterior back to e0
          var fillPoints = merged.map(function (co) { return SMap.Coords.fromWGS84(co[0], co[1]); });
          var fillOptions = {
            color: options.color,
            outlineColor: options.color,
            outlineWidth: 0.001,
            outlineOpacity: options.outlineOpacity,
            opacity: options.opacity,
            width: 0.001,
          };
          layer.addGeometry(new SMap.Geometry(SMap.GEOMETRY_POLYGON, null, fillPoints, fillOptions));
          coords.forEach(function (ring) {
            var ringPoints = ring.map(function (co) { return SMap.Coords.fromWGS84(co[0], co[1]); });
            layer.addGeometry(new SMap.Geometry(SMap.GEOMETRY_POLYLINE, null, ringPoints, options));
          });
          return;
        } else {
          coords[0].forEach(function (co) {
            points.push(SMap.Coords.fromWGS84(co[0], co[1]));
          });
        }
      }
      var geometryOptions = options;
      if (item.geometry.type == 'Point') {
        geometryOptions = Object.assign({}, options, { color: badgeColor(item), outlineColor: badgeColor(item) });
      }
      var polyline = new SMap.Geometry(type, null, points, geometryOptions);
      layer.addGeometry(polyline);
    })
  } else {
    data.geometry.coordinates.forEach(function (item) {
      var points = [];
      item.forEach(function (co) {
        points.push(SMap.Coords.fromWGS84(co[0], co[1]))
      })
      var polyline = new SMap.Geometry(SMap.GEOMETRY_POLYLINE, null, points, options);
      layer.addGeometry(polyline);
    })
  }
}

/**
* Add layer to Leaflet map
*/
var addLayerToMapLeaflet = function (data, type) {
  removeLayerFromLeaflet(type);
  var options = getLayerOptionsLeaflet(type)
  const map = window.routeMap;
  overlayState(map).layers.set(type, L.geoJSON(data, options).addTo(map));
}

/**
* Add layer to Mapbox map
*/
var addLayerToMapMapbox = function (data, type) {
  const map = window.routeMap;
  if (!map?.style) {
    shDebug('map is gone, skip adding layer');
    return;
  }

  const id = overlayLayerId(type);
  const {layers} = overlayState(map);
  try {
    let layer = map.getLayer(id);
    if (isOverlayMapboxLayer(layer) && !isCurrentAccountOverlay(layer)) {
      removeLayerFromMapbox(type, true);
      layer = map.getLayer(id);
      if (layer) return;
    }
    const source = map.getSource(id);
    // A style reload can recreate a source alongside its tagged layer.
    if (layer ? !isOverlayMapboxLayer(layer) : source && source !== layers.get(type)) return;
    if (source) {
      source.setData(data);
    } else {
      map.addSource(id, {
        'type': 'geojson',
        'data': data
      });
    }
    layers.set(type, map.getSource(id));

    const options = {
      ...getLayerOptionsMapbox(type), id, source: id,
      metadata: {'statshunters:overlay': true, 'statshunters:accountVersion': ownAccountVersion},
    };
    if (type == 'badges') {
      addBadgeHoverMapbox();
    }
    if (!layer) {
      var below = getBelow(type);
      if (below) {
        map.addLayer(options, below);
      } else {
        map.addLayer(options);
      }
    } else {
      Object.entries(options.paint || {}).forEach(([key, value]) => {
        map.setPaintProperty(id, key, value);
      });
    }
  } catch (e) {
    shDebug('map was torn down while adding layer: ' + e.message);
    return;
  }
}

/**
* Add layer to Gmap map
*/
var addLayerToMapGmap = function (data, type) {
  var options = getLayerOptionsGmap(type);

  var layerType = 'fill';
  switch (type) {
    case 'grid':
    case 'activities':
      layerType = 'line';
      break;
    case 'badges':
      layerType = 'circle';
      break;
    case 'squarePlanner':
      layerType = 'line';
      break;
  }

  var myData = {
    type: 'geojson',
    data: data
  };

  if (rideWithGpsIsGoogle) {
    removeLayerFromGmap(type);
    // Merge all polygon features into one MultiPolygon so Google Maps handles
    // a single feature instead of N features — avoids O(N) remove/style calls per redraw.
    var polys = data.features
      .filter(function (f) { return f.geometry && f.geometry.coordinates; })
      .map(function (f) { return f.geometry.coordinates; });
    var merged = {
      type: 'FeatureCollection',
      features: polys.length ? [{
        type: 'Feature',
        geometry: { type: 'MultiPolygon', coordinates: polys },
        properties: {}
      }] : []
    };
    var d = window.routeMap.data.addGeoJson(merged);
    d.forEach(item => {
      window.routeMap.data.overrideStyle(item, {
        strokeColor: statshuntersTypes[type].color,
        fillColor: statshuntersTypes[type].color,
        fillOpacity: statshuntersTypes[type].opacity,
        strokeWeight: 1,
        clickable: false,
      })
    })
    overlayState(window.routeMap).layers.set(type, d);
  } else {
    window.rwgps.MapDelegate.props.mapEngine.setSource(type + '_source', myData);
    var opt = {
      zGroup: 'top',
      zIndex: statshuntersTypes[type].zIndex,
      layers: [{
        id: type + '_layer',
        source: type + '_source',
        type: layerType,
        paint: options
      }]
    };

    window.rwgps.MapDelegate.props.mapEngine.setLayersAtKey(type, opt)
    overlayState(window.routeMap).layers.set(type, type + '_layer');
  }
}

/**
* Remove layer from map
*/
var removeLayerFromMap = function (type, removeSource = false) {
  if (!window.routeMap) return;
  switch (window.routeType) {
    case 'mapy':
      removeLayerFromMapy(type)
      break;
    case 'mapy-wasm':
      removeLayerFromMapyWasm(type)
      break;
    case 'cycle':
    case 'brouter':
    case 'outdooractive':
    case 'garmin':
    case 'dynamic':
    case 'mapaturystyczna':
    case 'openrunner':
    case 'plotaroute':
    case 'judise':
    case 'applepicycle':
    case 'tempelo':
      removeLayerFromLeaflet(type);
      break;
    case 'ridewithgps':
      if (rideWithGpsIsGoogle) {
        removeLayerFromGmap(type);
      } else {
        removeLayerFromMapbox(type, removeSource);
      }
      break;
    case 'locusmap':
    case 'gpxstudio':
    case 'hammerhead':
    case 'komoot':
    case 'veloplanner':
    case 'strava':
    case 'gaiagps':
    case 'alltrails':
    case 'trailmap':
    case 'geovelo':
      removeLayerFromMapbox(type, removeSource);
      break;
  }
}

/**
* Remove layer from Mapy map
*/
var removeLayerFromMapy = function (type) {
  const map = window.routeMap;
  const {layers} = overlayState(map);
  const layer = layers.get(type);
  if (layer && map.getLayer(overlayLayerId(type)) === layer) map.removeLayer(layer);
  layers.delete(type);
}

/**
* Remove layer from Mapbox map
*/
var removeLayerFromMapbox = function (type, removeSource) {
  const map = window.routeMap;
  if (!map?.style) return;

  const id = overlayLayerId(type);
  const {layers} = overlayState(map);
  try {
    const layer = map.getLayer(id);
    const source = map.getSource(id);
    const ownsLayer = isOverlayMapboxLayer(layer);
    if (ownsLayer) {
      map.removeLayer(id);
      if (source) layers.set(type, source);
    }
    if (removeSource && source && (ownsLayer || (!layer && source === layers.get(type)))) {
      map.removeSource(id);
      layers.delete(type);
    }
  } catch (e) {
    shDebug('map was torn down while removing layer: ' + e.message);
  }
}

/**
* Remove layer from Leaflet map
*/
var removeLayerFromLeaflet = function (type) {
  const map = window.routeMap;
  const {layers} = overlayState(map);
  const layer = layers.get(type);
  if (layer) {
    map.removeLayer(layer);
    layers.delete(type);
  }
}

/**
* Remove layer from Gmap map
*/
var removeLayerFromGmap = function (type) {
  const map = window.routeMap;
  const {layers} = overlayState(map);
  const layer = layers.get(type);
  if (layer) {
    if (rideWithGpsIsGoogle) {
      if (Array.isArray(layer)) layer.forEach(item => map.data.remove(item));
    } else {
      window.rwgps.MapDelegate.props.mapEngine.setLayersAtKey(type, {})
    }
    layers.delete(type);
  }
}

/**
* Convert deg 2 rad
*/
var deg2rad = function (degrees) {
  var pi = Math.PI;
  return degrees * (pi / 180);
}

/**
* Calc tile from {lat, lng}
*/
var calcTile = function (item) {
  var x = Math.floor(((item.lng + 180) / 360) * Math.pow(2, 14));
  var y = Math.floor((1 - Math.log(Math.tan(this.deg2rad(item.lat)) + 1 /
    Math.cos(this.deg2rad(item.lat))) / Math.PI) / 2 * Math.pow(2, 14));
  return { x: x, y: y };
}

// Normalize viewport bounds across the supported map engines.
function getViewportCorners() {
  if (window.routeType == 'mapy') {
    var bounds = window.routeMap.getViewport();
    var nw = { lat: bounds.rty, lng: bounds.lbx };
    var se = { lat: bounds.lby, lng: bounds.rtx };
  } else if (window.routeType == 'mapy-wasm') {
    var bounds = mapyWasmGetViewportBounds();
    var nw = { lat: bounds.rty, lng: bounds.lbx };
    var se = { lat: bounds.lby, lng: bounds.rtx };
  } else if (window.routeType == 'ridewithgps') {
    var bounds = window.routeMap.getBounds();
    var ne = bounds.getNorthEast();
    var sw = bounds.getSouthWest();
    if (rideWithGpsIsGoogle) {
      var nw = { lat: ne.lat(), lng: sw.lng() };
      var se = { lat: sw.lat(), lng: ne.lng() };
    } else {
      var nw = { lat: ne.lat, lng: sw.lng };
      var se = { lat: sw.lat, lng: ne.lng };
    }
  } else {
    var bounds = window.routeMap.getBounds();
    var nw = bounds.getNorthWest();
    var se = bounds.getSouthEast();
  }
  return {nw, se};
}

var getGridLines = function () {
  var tileCoords = [];
  var {nw, se} = getViewportCorners();
  var nwt = calcTile(nw)
  var set = calcTile(se)

  var line = [];
  for (var i = nwt.x - 1; i <= set.x + 1; i++) {
    line.push(
      [this.tile2long(i, 14), this.tile2lat(nwt.y - 1, 14)],
      [this.tile2long(i, 14), this.tile2lat(set.y + 1, 14)],
      [this.tile2long(i + 1, 14), this.tile2lat(set.y + 1, 14)]
    );
  }
  tileCoords.push(line);

  var line = [];
  for (var j = nwt.y - 1; j <= set.y + 1; j++) {
    line.push(
      [this.tile2long(nwt.x - 1, 14), this.tile2lat(j, 14)],
      [this.tile2long(set.x + 1, 14), this.tile2lat(j, 14)],
      [this.tile2long(set.x + 1, 14), this.tile2lat(j + 1, 14)]
    );
  }
  tileCoords.push(line);
  return tileCoords;
}

var decode = function (encoded) {
  var points = []
  var index = 0, len = encoded.length;
  var lat = 0, lng = 0;
  while (index < len) {
    var b, shift = 0, result = 0;
    do {
      b = encoded.charAt(index++).charCodeAt(0) - 63; // finds ascii and substract it by 63
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);


    var dlat = ((result & 1) != 0 ? ~(result >> 1) : (result >> 1));
    lat += dlat;
    shift = 0;
    result = 0;
    do {
      b = encoded.charAt(index++).charCodeAt(0) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    var dlng = ((result & 1) != 0 ? ~(result >> 1) : (result >> 1));
    lng += dlng;

    points.push({ latitude: (lat / 1E5), longitude: (lng / 1E5) })

  }
  return points
}

/**
* Draw features on a layer
*/
var draw = function (layer, features) {
  if (!statshuntersTilesLoaded && !isSharedLayer(layer)) {
    return;
  }

  if ((sharedViewEnabled && personalTileLayers.has(layer)) ||
      statshuntersDisable || statshuntersHiddenByPage || !statshuntersTypes[layer].show || (layer == 'cluster' && !statshuntersTypes['maxCluster'].show)) {
    removeLayerFromMap(layer);
    return;
  }

  var data = {
    "type": "FeatureCollection",
    "features": features
  }

  if (window.routeMap) addLayerToMap(data, layer);
}

/**
* get below for ordering layers
*/
var getBelow = function (type) {
  const below = (statshuntersTypes[type].below || []).map(overlayLayerId)
    .find(id => isOverlayMapboxLayer(window.routeMap.getLayer(id)));

  // Trailmap provides a slot for overlays, under its route lines and map labels
  if (!below && window.routeType == 'trailmap' && window.routeMap.getLayer(window.trailmap.overlayBeforeLayerId)) {
    return window.trailmap.overlayBeforeLayerId;
  }

  return below;
}

/**
* Draw a certain type to the map
*/
var drawType = function (type) {
  if (statshuntersHiddenByPage || (sharedViewEnabled && personalTileLayers.has(type))) {
    removeLayerFromMap(type);
    return;
  }

  var features = getFeatureByType(type);
  draw(type, features)
}

/**
* Get feature by type
*/
var getFeatureByType = function (type) {
  switch (type) {
    case 'tile':
    case 'maxCluster':
    case 'cluster':
    case 'square':
    case 'routeTile':
    case 'newTile':
    case 'squarePlanner':
      var data = filterData(type);
      if (statshuntersShowTilesAsOutline && type !== 'squarePlanner') {
        return tilesToOutlineGeoJSON(data) || [];
      }
      return createFeatures(data)
      break;
  }
}

/**
* Filter data of types based on the types that should be shown
*/
var filterData = function (type) {
  var data = statshuntersTypes[type].data;
  // when square is active we always want to remove these
  if (type != 'square' && statshuntersTypes['square'].show) {
    var square = statshuntersTypes['square'].data;
    data = filterItems(data, square)
  }

  // for tiles we want to filter maxCluster as well when it is active
  if ((type == 'tile' || type == 'routeTile') && statshuntersTypes['maxCluster'].show) {
    var maxCluster = statshuntersTypes['maxCluster'].data;
    data = filterItems(data, maxCluster)
  }

  // for tiles we want to filter cluster as well when it is active
  if ((type == 'tile' || type == 'routeTile') && statshuntersTypes['maxCluster'].show && statshuntersTypes['cluster'].show) {
    var cluster = statshuntersTypes['cluster'].data;
    data = filterItems(data, cluster)
  }

  if (type == 'routeTile' && statshuntersTypes['tile'].show) {
    var tile = statshuntersTypes['tile'].data;
    data = filterItems(data, tile)
  }

  if (type == 'newTile' && statshuntersTypes['newTile'].show) {
    var tile = statshuntersTypes['tile'].data;
    data = filterItems(data, tile);
  }

  return data;
}

/**
* Filter items from data
*/
var filterItems = function (data, to) {
  var toSet = new Set(to.map(function (t) { return t[0] + ',' + t[1]; }));
  return data.filter(function (item) {
    return !toSet.has(item[0] + ',' + item[1]);
  });
}

/**
* Get tiles from API data response
*/
var getTilesFromData = function (data) {
  var tiles = [];
  data.forEach(function (tile) {
    tiles.push([tile.x, tile.y]);
  });

  return tiles;
}

/**
* Get square tiles from API data response
*/
var getTilesFromSquare = function (data) {
  var tiles = [];
  for (var x = data.x1; x <= data.x2; x++) {
    for (var y = data.y1; y <= data.y2; y++) {
      tiles.push([x, y]);
    }
  }
  return tiles;
}

/**
* Draw all layers
*/
var drawTimer = false;
var drawAll = function () {
  if (drawTimer) {
    window.clearTimeout(drawTimer);
  }
  drawTimer = window.setTimeout(drawAllWait, 500);
}

var drawAllWait = function () {
  shDebug('draw all');
  drawType('tile');
  drawType('maxCluster');
  drawType('cluster');
  drawType('square');
  drawType('routeTile');
  drawType('newTile');
  drawSharedTiles();
  bringPathLayerToFront();
}

function isSharedLayer(type) {
  return typeof type === 'string' && type.startsWith('sharedTile-');
}

var sharedLayerIds = [];
var sharedMapMode = 'individual';
var sharedViewEnabled = true;
var sharedOwnEnabled = true;
var sharedOwnColor = '#C94B0A';
var comparisonTimer;
const personalTileLayers = new Set(['tile', 'maxCluster', 'cluster', 'square']);
const comparisonLayer = 'sharedTile-comparison';
const ownSharedLayer = 'sharedTile-own';
const comparisonColors = {'missing-all': '#945400', 'visited-all': '#02724D'};
const tileKey = ([x, y]) => `${x}-${y}`;

function applySharedMapMode(mode) {
  if (mode !== 'individual' && mode !== 'missing-any' && !Object.hasOwn(comparisonColors, mode)) return;
  sharedMapMode = mode;
  if (!sharedViewEnabled || !statshuntersMapLoaded || !window.routeMap) return;
  if (mode === 'individual') {
    hideSharedLayer(comparisonLayer);
    drawAllWait();
    return;
  }
  for (const layer of personalTileLayers) removeLayerFromMap(layer);
  drawSharedTiles();
  bringPathLayerToFront();
}

function selectedOwnTiles() {
  return sharedOwnEnabled && ownAccountConfigured && statshuntersTypes.tile.show ? statshuntersTypes.tile.data : null;
}

function setSharedProfiles(profiles) {
  const nextLayers = profiles.map(profile => `sharedTile-${profile.id}`);
  for (const layer of sharedLayerIds) {
    if (!nextLayers.includes(layer)) {
      hideSharedLayer(layer);
      delete statshuntersTypes[layer];
    }
  }
  profiles.forEach(({color, tiles}, index) => {
    statshuntersTypes[nextLayers[index]] = {color, data: tiles, show: tiles.length > 0, below: [], zindex: 13, opacity: 0.4};
  });
  sharedLayerIds = nextLayers;
  drawSharedTiles();
  bringPathLayerToFront();
}

function drawSharedTiles() {
  if (!statshuntersMapLoaded || !window.routeMap) return;
  if (!sharedViewEnabled || statshuntersDisable || statshuntersHiddenByPage) {
    for (const id of [...sharedLayerIds, ownSharedLayer, comparisonLayer]) hideSharedLayer(id);
    clearMissingProfileLayers();
    return;
  }
  if (sharedMapMode !== 'individual') {
    for (const id of [...sharedLayerIds, ownSharedLayer]) hideSharedLayer(id);
    drawComparisonTiles();
    return;
  }
  hideSharedLayer(comparisonLayer);
  clearMissingProfileLayers();
  const own = statshuntersTilesLoaded ? selectedOwnTiles() ?? [] : [];
  const layers = new Map([[ownSharedLayer, own], ...sharedLayerIds.map(id => [id, statshuntersTypes[id].data])]);
  const visits = new Map();
  for (const [id, tiles] of layers) {
    for (const tile of tiles) {
      const key = tileKey(tile);
      if (!visits.has(key)) visits.set(key, []);
      visits.get(key).push(id);
    }
  }
  statshuntersTypes[ownSharedLayer] = {color: sharedOwnColor, show: own.length > 0, below: [], zindex: 13, opacity: 0.4};
  for (const [id, tiles] of layers) {
    if (!tiles.length) {
      hideSharedLayer(id);
      continue;
    }
    const fullTiles = [];
    const bands = [];
    for (const tile of tiles) {
      const matching = visits.get(tileKey(tile));
      if (matching.length === 1) {
        fullTiles.push(tile);
      } else {
        bands.push(profileTileBand(tile[0], tile[1], matching.indexOf(id), matching.length));
      }
    }
    const polygons = statshuntersShowTilesAsOutline
      ? tilesToOutlineGeoJSON(fullTiles) || []
      : createFeatures(fullTiles);
    draw(id, polygons.concat(bands));
  }
}

function profileTileBand(x, y, index, count) {
  const west = tile2long(x + index / count, 14);
  const east = tile2long(x + (index + 1) / count, 14);
  const north = tile2lat(y, 14);
  const south = tile2lat(y + 1, 14);
  return {type: 'Feature', geometry: {type: 'Polygon', coordinates: [[[west, south], [east, south], [east, north], [west, north], [west, south]]]}};
}

function hideSharedLayer(layer) {
  removeLayerFromMap(layer, true);
}

function clearMissingProfileLayers(keep) {
  if (!window.routeMap) return;
  const {missingProfileLayers} = overlayState(window.routeMap);
  for (const id of missingProfileLayers) {
    if (keep?.has(id)) continue;
    hideSharedLayer(id);
    delete statshuntersTypes[id];
    missingProfileLayers.delete(id);
  }
}

function drawMissingProfileTiles({minX, maxX, minY, maxY}, profiles) {
  const {missingProfileLayers} = overlayState(window.routeMap);
  const activeLayers = new Set();
  for (let x = minX; x <= maxX; x++) {
    const wrappedX = ((x % 16384) + 16384) % 16384;
    for (let y = minY; y <= maxY; y++) {
      const key = tileKey([wrappedX, y]);
      const missing = profiles.filter(profile => !profile.visited.has(key));
      missing.forEach((profile, index) => {
        profile.features.push(profileTileBand(x, y, index, missing.length));
      });
    }
  }
  for (const {id, color, features} of profiles) {
    if (!features.length) continue;
    statshuntersTypes[id] = {color, show: true, below: [], zindex: 13, opacity: 0.4};
    activeLayers.add(id);
    missingProfileLayers.add(id);
    draw(id, features);
  }
  clearMissingProfileLayers(activeLayers);
}

function drawComparisonTiles() {
  if (!statshuntersMapLoaded || !window.routeMap) return;
  const isMissingAny = sharedMapMode === 'missing-any';
  if (!isMissingAny) clearMissingProfileLayers();
  if (!sharedViewEnabled || statshuntersDisable || statshuntersHiddenByPage || (!isMissingAny && !comparisonColors[sharedMapMode])) {
    hideSharedLayer(comparisonLayer);
    clearMissingProfileLayers();
    return;
  }
  const own = selectedOwnTiles();
  const isVisitedMode = sharedMapMode === 'visited-all';
  const visible = isVisitedMode ? null : comparisonViewport();
  if ((!isVisitedMode && !visible) || (own === null ? sharedLayerIds.length === 0 : !statshuntersTilesLoaded)) {
    hideSharedLayer(comparisonLayer);
    clearMissingProfileLayers();
    return;
  }
  if (isMissingAny) {
    hideSharedLayer(comparisonLayer);
    const profiles = sharedLayerIds.map(id => ({
      id: `${id}-missing`, color: statshuntersTypes[id].color,
      visited: new Set(statshuntersTypes[id].data.map(tileKey)), features: [],
    }));
    if (own !== null) {
      profiles.unshift({id: `${ownSharedLayer}-missing`, color: sharedOwnColor, visited: new Set(own.map(tileKey)), features: []});
    }
    drawMissingProfileTiles(visible, profiles);
    return;
  }
  const sets = sharedLayerIds.map(id => new Set(statshuntersTypes[id].data.map(tileKey)));
  if (own !== null) sets.push(new Set(own.map(tileKey)));
  let tiles;
  if (isVisitedMode) {
    const smallest = sets.reduce((a, b) => a.size <= b.size ? a : b);
    tiles = [...smallest].filter(key => sets.every(set => set.has(key))).map(key => key.split('-').map(Number));
  } else {
    tiles = selectTilesMissingForEveryone(visible, sets);
  }
  if (tiles.length === 0) {
    hideSharedLayer(comparisonLayer);
    return;
  }
  statshuntersTypes[comparisonLayer] = {color: comparisonColors[sharedMapMode], show: true, below: [], zindex: 13, opacity: 0.4};
  draw(comparisonLayer, createFeatures(tiles));
}

function comparisonViewport() {
  let corners;
  try {
    corners = getViewportCorners();
  } catch {
    return null;
  }
  const {nw, se} = corners;
  if (![nw.lat, nw.lng, se.lat, se.lng].every(Number.isFinite)) return null;
  const minX = long2tile(nw.lng, 14);
  const maxX = long2tile(se.lng < nw.lng ? se.lng + 360 : se.lng, 14);
  const clampLatitude = lat => Math.min(85.051128, Math.max(-85.051128, lat));
  const minY = lat2tile(clampLatitude(nw.lat), 14);
  const maxY = lat2tile(clampLatitude(se.lat), 14);
  const tileCount = (maxX - minX + 1) * (maxY - minY + 1);
  return tileCount > 0 && tileCount <= 4096 ? {minX, maxX, minY, maxY} : null;
}

function selectTilesMissingForEveryone({minX, maxX, minY, maxY}, sets) {
  const tiles = [];
  for (let x = minX; x <= maxX; x++) {
    const wrappedX = ((x % 16384) + 16384) % 16384;
    for (let y = minY; y <= maxY; y++) {
      const key = tileKey([wrappedX, y]);
      if (sets.every(set => !set.has(key))) tiles.push([x, y]);
    }
  }
  return tiles;
}

function summarizeRoute() {
  let routeTileKeys;
  try {
    routeTileKeys = collectRouteTiles();
  } catch {
    return null;
  }
  if (routeTileKeys.size === 0) return null;
  const countNew = tiles => {
    const visited = new Set(tiles.map(([x, y]) => `${x}-${y}`));
    let count = 0;
    for (const tile of routeTileKeys) {
      if (!visited.has(tile)) count++;
    }
    return count;
  };
  return {
    total: routeTileKeys.size,
    own: ownAccountConfigured && statshuntersTilesLoaded ? countNew(statshuntersTypes.tile.data) : null,
    profiles: (sharedViewEnabled ? sharedLayerIds : []).map(layer => ({id: layer.slice('sharedTile-'.length), count: countNew(statshuntersTypes[layer].data)})),
  };
}

function collectRouteTiles() {
  if (!window.routeMap) return new Set();
  let tiles = new Set();
  switch (window.routeType) {
    case 'brouter':
      tiles = getNewTilesForBrouter();
      break;
    case 'locusmap':
      tiles = getNewTilesForLocus();
      break;
    case 'cycle':
    case 'outdooractive':
    case 'garmin':
    case 'dynamic':
    case 'mapaturystyczna':
    case 'openrunner':
    case 'plotaroute':
      tiles = getNewTilesForLeaflet();
      break;
    case 'mapy':
      tiles = getNewTilesMapy();
      break;
    case 'mapy-wasm':
      tiles = getNewTilesMapyWasm();
      break;
    case 'alltrails':
      tiles = getNewTilesAlltrails();
      break;
    case 'gpxstudio':
      tiles = getNewTilesGpxStudio();
      break;
    case 'gaiagps':
      tiles = getNewTilesGaiagps();
      break;
    case 'hammerhead':
      tiles = getNewTilesHammerhead();
      break;
    case 'veloplanner':
      tiles = getNewTilesVeloplanner();
      break;
    case 'komoot':
      tiles = getNewTilesKomoot();
      break;
    case 'strava':
      tiles = getNewTilesStrava();
      break;
    case 'ridewithgps':
      tiles = getNewTilesRWGPS();
      break;
    case 'trailmap':
      tiles = getNewTilesTrailmap();
      break;
    case 'judise':
    case 'applepicycle':
    case 'geovelo':
    case 'tempelo':
      tiles = getNewTilesHookSite(hookSites[window.routeType]);
      break;
    default: {
      break;
    }
  }
  return tiles;
}

/**
* Get the new tiles of the route that is drawn
*/
var newTileTimer = false;
var getNewTiles = function () {
  if (newTileTimer) {
    window.clearTimeout(newTileTimer);
  }
  newTileTimer = window.setTimeout(getNewTilesWait, 300);
}

var getNewTilesWait = function () {
  if (window.waitTileUpdate) {
    return;
  }

  if (!statshuntersTypes.newTile.show) {
    drawType('newTile');
    if (window.routeType === 'brouter') bringPathLayerToFront();
    return;
  }

  window.waitTileUpdate = true;
  setTimeout(function () {
    if (!window.waitTileUpdate) {
      return;
    }

    const tiles = collectRouteTiles();

    let data = [];
    tiles.forEach(tile => {
      var coords = tile.split("-");
      data.push(coords);
    });

    if (statshuntersTypes['newTile'].data.toString() === data.toString()) {
      shDebug('tiles did not change')
      window.waitTileUpdate = false;
      return;
    }

    statshuntersTypes['newTile'].data = data;
    drawType('newTile');

    bringPathLayerToFront();

    window.waitTileUpdate = false;
  }, 250);
}

/**
* Bring the route path layer to front
*/
var bringPathLayerToFront = function () {
  if (!window.routeMap) {
    shDebug('Map not loaded yet, cancel bring to front');
    return;
  }

  switch (window.routeType) {
    case 'brouter':
      shDebug('Bring to front');
      for (const canvas of document.getElementsByTagName("canvas")) {
        if (canvas.className === "leaflet-zoom-animated") {
          canvas.style.setProperty("z-index", "1000");
        }
      }
      break;
    case 'mapy':
      shDebug('Bring to front');
      var layer = routeMap.getLayer("route-active-geometry-items");
      if (layer) {
        window.routeMap.removeLayer(layer);
        window.routeMap.addLayer(layer);
      }
      break;
    case 'garmin':
      shDebug('Bring to front');
      window.routeMap.eachLayer(layer => {
        if (layer.options.isTile) {
          return;
        }

        if (!layer._path || layer._path.className.baseVal.indexOf('leaflet-interactive') < 0) {
          return;
        }

        if (layer.isEmpty()) {
          return;
        }

        layer.isToFront = 2;
        window.routeMap.removeLayer(layer);
        window.routeMap.addLayer(layer);
      });
      break;
  }
}

/**
* Get new tiles for leaflet
*/
var getNewTilesForBrouter = function () {
  let tiles = new Set();

  var path = false;
  window.routeMap.eachLayer(layer => {
    if (layer.options.isTile) {
      return;
    }

    if (!layer._path && !layer._latlngs) {
      return;
    }

    if (layer.isEmpty() || layer.feature === undefined) {
      return;
    }

    var prev = false;
    path = layer.getLatLngs();
    if (path && path.length > 0) {
      path.forEach(c => {
        if (c.lng === undefined || c.lat === undefined) {
          return;
        }

        if (prev) {
          var dist = distance([prev.lng, prev.lat], [c.lng, c.lat]);
          if (dist > 1) {
            var cnt = dist / 0.1;
            var points = interpolateLineRange([[c.lng, c.lat], [prev.lng, prev.lat]], cnt)
            tiles = addPoints(points, tiles);
          } else {
            tiles = addPoints([[c.lng, c.lat]], tiles);
          }
        } else {
          tiles = addPoints([[c.lng, c.lat]], tiles);
        }
        prev = c;
      });
    }
  });

  return tiles;
}


/**
* Get new tiles for leaflet
*/
var getNewTilesForLeaflet = function () {
  let tiles = new Set();
  var path = false;
  window.routeMap.eachLayer(layer => {
    if (layer.options.isTile) {
      return;
    }

    if (window.routeType == 'mapaturystyczna') {
      if (layer.options.pane !== "route") {
        return;
      }

      if (!layer._latlngs) {
        return;
      }
      path = layer.getLatLngs();
    } else if (Array.isArray(layer._path)) {
      path = layer._path;
    } else if (window.routeType == 'plotaroute' && Array.isArray(layer._paths)) {
      path = layer._paths[0];
    } else {
      if (!layer._path || layer._path.className.baseVal.indexOf('leaflet-interactive') < 0) {
        return;
      }

      if (layer.isEmpty()) {
        return;
      }

      path = layer.getLatLngs();
    }
    if (path && path.length > 0) {
      path.forEach(c => {
        if (c.lng === undefined || c.lat === undefined) {
          return;
        }

        var long = long2tile(c.lng, 14);
        var lat = lat2tile(c.lat, 14);

        tiles.add(long + "-" + lat);
      });
    }
  });

  return tiles;
}

/**
* Get new tiles for type mapy
*/
var getNewTilesMapy = function () {
  let prev = false;
  let tiles = new Set();
  var geo = routeMap.getLayer("route-active-geometry-items");
  if (!geo) {
    shDebug('No geometries found');
    return [];
  }
  let route = geo.getGeometries();
  for (data in route) {
    let coords = route[data].getCoords();
    for (point of coords) {
      if (prev) {
        var dist = distance([prev.y, prev.x], [point.y, point.x]);
        if (dist > 1) {
          var cnt = dist / 0.1;
          var points = interpolateLineRange([[point.x, point.y], [prev.x, prev.y]], cnt)
          tiles = addPoints(points, tiles);
        } else {
          tiles = addPoints([[point.x, point.y]], tiles);
        }
      } else {
        tiles = addPoints([[point.x, point.y]], tiles);
      }
      prev = point;
    }
  }

  return tiles;
}

/* =========================================================================
 * Mapy.com WASM renderer support
 *
 * Seznam is AB-testing a WASM/WebGL map renderer on mapy.com. When active,
 * the classic SMap DOM/canvas layer system (window.routeMap via SMap.Layer.*)
 * still exists in the JS but renders into a hidden, zero-size #map element —
 * nothing added through it is visible. The visible surface is a WebGL canvas
 * (#wasm-canvas) driven by window.Mapy.getComponent('wasm').wasm, which only
 * exposes line/point primitives (createGeometry/createMarker), not filled
 * polygons. So: line-shaped layers (grid, activities, squarePlanner outline)
 * go through the native wasm line API; filled layers (the tile/square
 * heatmap, badges) are drawn on our own transparent canvas overlaid on top,
 * reprojected with our own Web Mercator math (validated against the wasm
 * bridge's own coordsToPixel output) since there's no pan/zoom event to hook.
 * ========================================================================= */

var MAPY_WASM_H = "0ABCD2EFGH4IJKLMN6OPQRST8UVWXYZ-1abcd3efgh5ijklmn7opqrst9uvwxyz.";

var mapyWasmBridge = null;
var mapyWasmWaitAttempts = 0;
var mapyWasmGeometries = {};
var mapyWasmFillData = {};
var mapyWasmFillTypeOrder = ['routeTile', 'newTile', 'tile', 'cluster', 'maxCluster', 'square', 'badges'];
var MAPY_WASM_LINE_TYPES = { grid: true, activities: true, squarePlanner: true };

var mapyWasmCanvas = null;
var mapyWasmCanvasCtx = null;
var mapyWasmRedrawScheduled = false;

var mapyWasmViewState = { lon: 0, lat: 0, zoom: 0 };
var mapyWasmLastViewKey = '';
var mapyWasmLastRouteKey = '';
var mapyWasmInteracting = false;
var mapyWasmViewListeners = [];

/**
* Mapy's route planner draws alternative routes (fastest/shortest, before
* one is confirmed) alongside the active one in the same geometry array we
* read for "new tiles" detection. The active route is always a vivid color;
* every alternative uses a desaturated gray (e.g. "#454C54", "#6b7580" -
* the same "inactive" tone Mapy's own style constants reuse elsewhere), so
* detect that instead of matching a specific hex value.
*/
var mapyWasmIsGrayishColor = function (hexColor) {
  if (!hexColor || typeof hexColor !== 'string') return false;
  var hex = hexColor.replace('#', '');
  if (hex.length === 3) {
    hex = hex.split('').map(function (c) { return c + c; }).join('');
  }
  if (hex.length < 6) return false;
  var r = parseInt(hex.substring(0, 2), 16);
  var g = parseInt(hex.substring(2, 4), 16);
  var b = parseInt(hex.substring(4, 6), 16);
  if (isNaN(r) || isNaN(g) || isNaN(b)) return false;
  return (Math.max(r, g, b) - Math.min(r, g, b)) < 25;
}

var mapyWasmIsAlternateRouteGeom = function (geom) {
  return !!(geom._options && mapyWasmIsGrayishColor(geom._options.color));
}

/**
* Encode a delta-quantized coordinate string in the format wasm's
* createGeometry({strPoints}) expects (28-bit fixed point, custom base64-like
* alphabet). Ported from Mapy's own Scene.coordsToString.
*/
var mapyWasmSerializeNumber = function (delta, abs28) {
  var out = "";
  if (delta >= -1024 && delta < 1024) {
    var v = delta + 1024;
    out += MAPY_WASM_H.charAt((v >> 6) & 63);
    out += MAPY_WASM_H.charAt(v & 63);
  } else if (delta >= -32768 && delta < 32768) {
    var v2 = 131072 | (delta + 32768);
    out += MAPY_WASM_H.charAt((v2 >> 12) & 63);
    out += MAPY_WASM_H.charAt((v2 >> 6) & 63);
    out += MAPY_WASM_H.charAt(v2 & 63);
  } else {
    var v3 = 805306368 | (268435455 & abs28);
    out += MAPY_WASM_H.charAt((v3 >> 24) & 63);
    out += MAPY_WASM_H.charAt((v3 >> 18) & 63);
    out += MAPY_WASM_H.charAt((v3 >> 12) & 63);
    out += MAPY_WASM_H.charAt((v3 >> 6) & 63);
    out += MAPY_WASM_H.charAt(v3 & 63);
  }
  return out;
}

var encodeMapyWasmLine = function (lonLatPairs) {
  var prevLon = 0, prevLat = 0, s = "";
  lonLatPairs.forEach(function (pair) {
    var lon28 = Math.round((pair[0] + 180) * (1 << 28) / 360);
    var lat28 = Math.round((pair[1] + 90) * (1 << 28) / 180);
    s += mapyWasmSerializeNumber(lon28 - prevLon, lon28);
    s += mapyWasmSerializeNumber(lat28 - prevLat, lat28);
    prevLon = lon28; prevLat = lat28;
  });
  return s;
}

/**
* Build the pipe-delimited style hash string wasm's createGeometryStyle
* expects (ported from Mapy's own getGeometryStyleHash).
*/
var buildMapyWasmStyleHash = function (opts) {
  var keepExactWidth = opts.keepExactWidth !== false;
  return [
    opts.color,
    opts.width,
    opts.edgeColor || '#000',
    opts.edgeWidth || 0,
    opts.lineCap || 'round',
    opts.lineJoin || 'round',
    keepExactWidth ? 'exact-true' : 'exact-false',
    opts.dashed || '',
  ].join('|');
}

var setMapyWasmOpacity = function (hexColor, opacity) {
  var hex = Math.max(0, Math.min(255, Math.round(opacity * 255))).toString(16);
  if (hex.length < 2) hex = '0' + hex;
  return hexColor + hex;
}

/**
* Draw (or redraw) a line-shaped layer type as a single native wasm geometry
* whose strPoints holds one encoded string per line/ring.
*/
var drawMapyWasmLineLayer = function (data, type) {
  var existing = mapyWasmGeometries[type];
  if (existing) {
    existing.destroy();
    delete mapyWasmGeometries[type];
  }

  if (!mapyWasmBridge) {
    return;
  }

  var features = data.features ? data.features : [data];
  var strPoints = [];
  features.forEach(function (feature) {
    if (!feature.geometry) return;
    var geomType = feature.geometry.type;
    var coords = feature.geometry.coordinates;
    if (geomType === 'LineString') {
      strPoints.push(encodeMapyWasmLine(coords));
    } else if (geomType === 'MultiLineString') {
      coords.forEach(function (line) { strPoints.push(encodeMapyWasmLine(line)); });
    } else if (geomType === 'Polygon') {
      // outline only (squarePlanner) - just trace the exterior ring
      strPoints.push(encodeMapyWasmLine(coords[0]));
    }
  });

  if (strPoints.length === 0) {
    return;
  }

  var typeOpts = statshuntersTypes[type];
  var width = (type === 'activities' || type === 'grid') ? 2 : 3;
  var opacity = unifyOpacity(typeOpts.opacity);
  var color = opacity < 1 ? setMapyWasmOpacity(typeOpts.color, opacity) : typeOpts.color;

  mapyWasmGeometries[type] = mapyWasmBridge.createGeometry({
    type: 'custom',
    strPoints: strPoints,
    points: [],
    zIndex: 5000,
    visible: true,
    visual: 'standard',
    interactionType: 'none',
    customStyleHash: {
      standard: buildMapyWasmStyleHash({ color: color, width: width }),
    },
    customData: { statshunters: type },
  });

  mapyWasmBridge.redraw();
}

/**
* Create (once) the transparent canvas we draw filled tile/square/badge
* shapes on, layered directly on top of the wasm WebGL canvas.
*/
var ensureMapyWasmCanvas = function () {
  if (mapyWasmCanvas && document.body.contains(mapyWasmCanvas)) {
    return mapyWasmCanvas;
  }
  var wasmDiv = document.getElementById('wasm');
  if (!wasmDiv) {
    return null;
  }
  if (getComputedStyle(wasmDiv).position === 'static') {
    wasmDiv.style.position = 'relative';
  }
  var canvas = document.createElement('canvas');
  canvas.id = 'statshunters-wasm-overlay';
  canvas.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:10;';
  wasmDiv.appendChild(canvas);
  wasmDiv.addEventListener('mousemove', mapyWasmBadgeHover, true);
  wasmDiv.addEventListener('mouseleave', hideBadgeTooltip);
  mapyWasmCanvas = canvas;
  mapyWasmCanvasCtx = canvas.getContext('2d');
  resizeMapyWasmCanvas();
  return canvas;
}

var resizeMapyWasmCanvas = function () {
  if (!mapyWasmCanvas) return;
  var sourceCanvas = document.getElementById('wasm-canvas');
  if (!sourceCanvas) return;
  var rect = sourceCanvas.getBoundingClientRect();
  var dpr = window.devicePixelRatio || 1;
  mapyWasmCanvas.width = Math.round(rect.width * dpr);
  mapyWasmCanvas.height = Math.round(rect.height * dpr);
  mapyWasmCanvasCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

/**
* Standard Web Mercator, 256px tiles at zoom 0 - validated live against the
* wasm bridge's own coordsToPixel() output before implementing this.
*/
var mapyWasmLonLatToWorldPx = function (lon, lat, worldSize) {
  var x = (lon + 180) / 360 * worldSize;
  var sinLat = Math.sin(lat * Math.PI / 180);
  var y = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * worldSize;
  return { x: x, y: y };
}

/**
* Project lon/lat to pixels relative to the overlay canvas (rect) for the
* current view
*/
var getMapyWasmProject = function (rect) {
  var worldSize = 256 * Math.pow(2, mapyWasmViewState.zoom);
  var centerPx = mapyWasmLonLatToWorldPx(mapyWasmViewState.lon, mapyWasmViewState.lat, worldSize);
  var halfW = rect.width / 2;
  var halfH = rect.height / 2;

  return function (lon, lat) {
    var px = mapyWasmLonLatToWorldPx(lon, lat, worldSize);
    return { x: halfW + (px.x - centerPx.x), y: halfH + (px.y - centerPx.y) };
  }
}

/**
* The overlay canvas ignores the mouse (so the map keeps working), so hit-test
* the badge dots ourselves to show their tooltip
*/
var mapyWasmBadgeHover = function (e) {
  var data = mapyWasmFillData['badges'];
  if (!data || mapyWasmInteracting || !mapyWasmCanvas || statshuntersDisable) {
    hideBadgeTooltip();
    return;
  }
  var rect = mapyWasmCanvas.getBoundingClientRect();
  var project = getMapyWasmProject(rect);
  var x = e.clientX - rect.left;
  var y = e.clientY - rect.top;
  var hit = data.features.find(function (feature) {
    var p = project(feature.geometry.coordinates[0], feature.geometry.coordinates[1]);
    return (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y) <= 64;
  });
  if (hit) {
    showBadgeTooltip(badgeTooltipText(hit.properties), e.clientX, e.clientY);
  } else {
    hideBadgeTooltip();
  }
}

var mapyWasmScheduleRedraw = function () {
  if (mapyWasmRedrawScheduled) return;
  mapyWasmRedrawScheduled = true;
  window.requestAnimationFrame(function () {
    mapyWasmRedrawScheduled = false;
    redrawMapyWasmFillCanvas();
  });
}

var redrawMapyWasmFillCanvas = function () {
  var canvas = ensureMapyWasmCanvas();
  if (!canvas) return;
  var ctx = mapyWasmCanvasCtx;
  var rect = canvas.getBoundingClientRect();
  ctx.clearRect(0, 0, rect.width, rect.height);

  const map = window.routeMap;
  if (statshuntersDisable || !map?.isMapyWasmShim) {
    return;
  }

  var project = getMapyWasmProject(rect);

  const {missingProfileLayers} = overlayState(map);
  const order = [...mapyWasmFillTypeOrder.slice(0, -1), ownSharedLayer, ...sharedLayerIds, comparisonLayer, ...missingProfileLayers, 'badges'];
  order.forEach(function (type) {
    var data = mapyWasmFillData[type];
    var typeOpts = statshuntersTypes[type];
    if (!data || !typeOpts) return;

    var features = data.features ? data.features : [data];
    ctx.globalAlpha = unifyOpacity(typeOpts.opacity);
    ctx.fillStyle = typeOpts.color;

    features.forEach(function (feature) {
      if (!feature.geometry) return;
      if (feature.geometry.type === 'Polygon') {
        ctx.beginPath();
        feature.geometry.coordinates.forEach(function (ring) {
          ring.forEach(function (coord, i) {
            var p = project(coord[0], coord[1]);
            if (i === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          });
          ctx.closePath();
        });
        // evenodd handles holes (e.g. tilesToOutlineGeoJSON) without needing
        // the bridge-technique winding hack the classic SMap path uses.
        ctx.fill('evenodd');
      } else if (feature.geometry.type === 'Point') {
        var p = project(feature.geometry.coordinates[0], feature.geometry.coordinates[1]);
        ctx.fillStyle = badgeColor(feature);
        ctx.beginPath();
        ctx.arc(p.x, p.y, 8, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  });
  ctx.globalAlpha = 1;
}

/**
* Add/remove dispatch for wasm-mode layers, mirroring addLayerToMapy /
* removeLayerFromMapy's calling convention.
*/
var addLayerToMapyWasm = function (data, type) {
  if (MAPY_WASM_LINE_TYPES[type]) {
    drawMapyWasmLineLayer(data, type);
  } else {
    mapyWasmFillData[type] = data;
    mapyWasmScheduleRedraw();
  }
  return type;
}

var removeLayerFromMapyWasm = function (type) {
  if (MAPY_WASM_LINE_TYPES[type]) {
    var existing = mapyWasmGeometries[type];
    if (existing) {
      existing.destroy();
      delete mapyWasmGeometries[type];
    }
  } else if (Object.hasOwn(mapyWasmFillData, type)) {
    delete mapyWasmFillData[type];
    mapyWasmScheduleRedraw();
  }
}

/**
* There's no "route geometry changed" event either (same reason as the pan/
* zoom case above), so poll a cheap fingerprint of the route's point counts
* alongside the view state and trigger getNewTiles() when it changes - this
* is what makes "new tiles" update as waypoints are added/moved, not just on
* pan/zoom.
*/
var mapyWasmCheckRouteChange = function () {
  if (!window.Mapy || typeof window.Mapy.getComponent !== 'function') {
    return;
  }
  var routeComp = window.Mapy.getComponent('route');
  if (!routeComp || typeof routeComp.isActive !== 'function' || !routeComp.isActive()) {
    return;
  }
  var inner = routeComp._route;
  var geomEntries = inner && inner._map && inner._map._geometry;
  if (!geomEntries) {
    return;
  }

  var key = '';
  geomEntries.forEach(function (entry) {
    (entry || []).forEach(function (geom) {
      if (!geom || mapyWasmIsAlternateRouteGeom(geom)) return;
      key += (typeof geom.getCoords === 'function') ? geom.getCoords().length : 'x';
      key += ',';
    });
    key += ';';
  });

  if (key !== mapyWasmLastRouteKey) {
    mapyWasmLastRouteKey = key;
    getNewTiles();
  }
}

/**
* There's no pan/zoom event on the wasm bridge, so poll getCenterZoom() -
* fast (rAF) while the user is actively interacting with the canvas, slow
* (every 300ms) as a safety net for programmatic moves/momentum/animations.
*/
var mapyWasmPollView = function () {
  if (!mapyWasmBridge) return;
  mapyWasmCheckRouteChange();
  mapyWasmBridge.getCenterZoom().then(function (cz) {
    var key = cz.lon.toFixed(6) + ',' + cz.lat.toFixed(6) + ',' + cz.zoom.toFixed(3);
    if (key === mapyWasmLastViewKey) return;
    mapyWasmLastViewKey = key;
    mapyWasmViewState.lon = cz.lon;
    mapyWasmViewState.lat = cz.lat;
    mapyWasmViewState.zoom = cz.zoom;
    resizeMapyWasmCanvas();
    mapyWasmScheduleRedraw();
    mapyWasmViewListeners.forEach(function (cb) { cb(); });
  });
}

var mapyWasmRafLoop = function () {
  mapyWasmPollView();
  if (mapyWasmInteracting) {
    window.requestAnimationFrame(mapyWasmRafLoop);
  }
}

var mapyWasmSetupListeners = function () {
  var canvas = document.getElementById('wasm-canvas');
  if (!canvas) return;

  var start = function () {
    if (!mapyWasmInteracting) {
      mapyWasmInteracting = true;
      window.requestAnimationFrame(mapyWasmRafLoop);
    }
  };
  var stop = function () { mapyWasmInteracting = false; };

  canvas.addEventListener('pointerdown', start);
  canvas.addEventListener('wheel', function () { mapyWasmPollView(); }, { passive: true });
  window.addEventListener('pointerup', stop);
  window.addEventListener('resize', function () {
    resizeMapyWasmCanvas();
    mapyWasmPollView();
  });

  window.setInterval(mapyWasmPollView, 300);
}

/**
* Compute the current viewport's NW/SE corners the same way SMap's own
* getViewport() would, for getGridLines(). Reuses the existing tile2long/
* tile2lat helpers (already proven for other route builders) rather than
* inlining a second inverse-Mercator implementation.
*/
var mapyWasmGetViewportBounds = function () {
  var canvas = document.getElementById('wasm-canvas');
  var rect = canvas ? canvas.getBoundingClientRect() : { width: 0, height: 0 };
  var zoom = mapyWasmViewState.zoom;
  var worldTiles = Math.pow(2, zoom);
  var sinLat = Math.sin(mapyWasmViewState.lat * Math.PI / 180);
  var centerTileX = (mapyWasmViewState.lon + 180) / 360 * worldTiles;
  var centerTileY = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * worldTiles;
  var halfWTiles = (rect.width / 2) / 256;
  var halfHTiles = (rect.height / 2) / 256;

  return {
    rty: tile2lat(centerTileY - halfHTiles, zoom),
    lbx: tile2long(centerTileX - halfWTiles, zoom),
    lby: tile2lat(centerTileY + halfHTiles, zoom),
    rtx: tile2long(centerTileX + halfWTiles, zoom),
  };
}

/**
* Create the window.routeMap stand-in for wasm mode. Kept intentionally
* minimal - just the bit of the classic SMap map API that shared code
* (drawGrid's zoom check) actually calls - since layer add/remove goes
* through addLayerToMapyWasm/removeLayerFromMapyWasm directly instead of a
* faked SMap.Layer API.
*/
var createMapyWasmShim = function (wasm) {
  mapyWasmBridge = wasm;
  ensureMapyWasmCanvas();
  mapyWasmSetupListeners();
  mapyWasmPollView();

  return {
    isMapyWasmShim: true,
    wasm: wasm,
    getZoom: function () {
      return mapyWasmViewState.zoom;
    },
    onViewChange: function (cb) {
      mapyWasmViewListeners.push(cb);
    },
  };
}

/**
* Get new tiles for wasm mode. Mirrors getNewTilesMapy, but the current
* planned-route geometry has to be read from the route component's internal
* state (Mapy.getComponent('route')._route._map._geometry) instead of a
* classic SMap.Layer.Lookup layer, since under wasm the route line itself is
* drawn through the same wasm-native path and never lands on a classic
* SMap layer named "route-active-geometry-items".
*/
var getNewTilesMapyWasm = function () {
  var tiles = new Set();
  if (!window.Mapy || typeof window.Mapy.getComponent !== 'function') {
    return tiles;
  }

  var routeComp = window.Mapy.getComponent('route');
  if (!routeComp || typeof routeComp.isActive !== 'function' || !routeComp.isActive()) {
    return tiles;
  }

  var inner = routeComp._route;
  var map = inner && inner._map;
  var geomEntries = map && map._geometry;
  if (!geomEntries || !geomEntries.length) {
    shDebug('No geometries found (wasm)');
    return tiles;
  }

  // Each entry can hold multiple geometries: one per route leg (segment
  // between consecutive waypoints) plus, when Mapy is offering alternatives,
  // one or more grayed-out alternative routes alongside the confirmed one.
  // Legs connect end-to-start and are always vividly colored; alternatives
  // are desaturated gray and must be skipped or they'd contribute tiles the
  // user hasn't actually planned to visit.
  var prev = false;
  geomEntries.forEach(function (entry) {
    (entry || []).forEach(function (geom) {
      if (!geom || typeof geom.getCoords !== 'function') return;
      if (mapyWasmIsAlternateRouteGeom(geom)) return;

      geom.getCoords().forEach(function (c) {
        var wgs = c.toWGS84();
        var point = { x: wgs[0], y: wgs[1] };
        if (prev) {
          var dist = distance([prev.y, prev.x], [point.y, point.x]);
          if (dist > 1) {
            var cnt = dist / 0.1;
            var points = interpolateLineRange([[point.x, point.y], [prev.x, prev.y]], cnt);
            tiles = addPoints(points, tiles);
          } else {
            tiles = addPoints([[point.x, point.y]], tiles);
          }
        } else {
          tiles = addPoints([[point.x, point.y]], tiles);
        }
        prev = point;
      });
    });
  });

  return tiles;
}

/**
* Add points to tiles
*/
var addPoints = function (points, tiles) {
  for (dat in points) {
    var long = long2tile(points[dat][0], 14);
    var lat = lat2tile(points[dat][1], 14);
    tiles.add(long + "-" + lat);
  }
  return tiles;
}

/**
 * @param {Point} pt1
 * @param {Point} pt1
 * @return number The Euclidean distance between `pt1` and `pt2`.
 */
/*function distance( pt1, pt2 ){
  var deltaX = pt1[0] - pt2[0];
  var deltaY = pt1[1] - pt2[1];
  return Math.sqrt( deltaX * deltaX + deltaY * deltaY );
}*/

/**
 * @param {Point} point The Point object to offset.
 * @param {number} dx The delta-x of the line segment from which `point` will
 *    be offset.
 * @param {number} dy The delta-y of the line segment from which `point` will
 *    be offset.
 * @param {number} distRatio The quotient of the distance to offset `point`
 *    by and the distance of the line segment from which it is being offset.
 */
function offsetPoint(point, dx, dy, distRatio) {
  return [
    point[0] - dy * distRatio,
    point[1] + dx * distRatio
  ];
}

/**
 * @param {array of Point} ctrlPoints The vertices of the (multi-segment) line
 *      to be interpolate along.
 * @param {int} number The number of points to interpolate along the line; this
 *      includes the endpoints, and has an effective minimum value of 2 (if a
 *      smaller number is given, then the endpoints will still be returned).
 * @param {number} [offsetDist] An optional perpendicular distance to offset
 *      each point from the line-segment it would otherwise lie on.
 * @param {int} [minGap] An optional minimum gap to maintain between subsequent
 *      interpolated points; if the projected gap between subsequent points for
 *      a set of `number` points is lower than this value, `number` will be
 *      decreased to a suitable value.
 */
function interpolateLineRange(ctrlPoints, number, offsetDist, minGap) {
  minGap = minGap || 0;
  offsetDist = offsetDist || 0;

  // Calculate path distance from each control point (vertex) to the beginning
  // of the line, and also the ratio of `offsetDist` to the length of every
  // line segment, for use in computing offsets.
  var totalDist = 0;
  var ctrlPtDists = [0];
  var ptOffsetRatios = [];
  for (var pt = 1; pt < ctrlPoints.length; pt++) {
    var dist = distance(ctrlPoints[pt], ctrlPoints[pt - 1]);
    totalDist += dist;
    ptOffsetRatios.push(offsetDist / dist);
    ctrlPtDists.push(totalDist);
  }

  if (totalDist / (number - 1) < minGap) {
    number = totalDist / minGap + 1;
  }

  // Variables used to control interpolation.
  var step = totalDist / (number - 1);
  var interpPoints = [offsetPoint(
    ctrlPoints[0],
    ctrlPoints[1][0] - ctrlPoints[0][0],
    ctrlPoints[1][1] - ctrlPoints[0][1],
    ptOffsetRatios[0]
  )];
  var prevCtrlPtInd = 0;
  var currDist = 0;
  var currPoint = ctrlPoints[0];
  var nextDist = step;

  for (pt = 0; pt < number - 2; pt++) {
    // Find the segment in which the next interpolated point lies.
    while (nextDist > ctrlPtDists[prevCtrlPtInd + 1]) {
      prevCtrlPtInd++;
      currDist = ctrlPtDists[prevCtrlPtInd];
      currPoint = ctrlPoints[prevCtrlPtInd];
    }

    // Interpolate the coordinates of the next point along the current segment.
    var remainingDist = nextDist - currDist;
    var ctrlPtsDeltaX = ctrlPoints[prevCtrlPtInd + 1][0] -
      ctrlPoints[prevCtrlPtInd][0];
    var ctrlPtsDeltaY = ctrlPoints[prevCtrlPtInd + 1][1] -
      ctrlPoints[prevCtrlPtInd][1];
    var ctrlPtsDist = ctrlPtDists[prevCtrlPtInd + 1] -
      ctrlPtDists[prevCtrlPtInd];
    var distRatio = remainingDist / ctrlPtsDist;

    currPoint = [
      currPoint[0] + ctrlPtsDeltaX * distRatio,
      currPoint[1] + ctrlPtsDeltaY * distRatio
    ];

    // Offset currPoint according to `offsetDist`.
    var offsetRatio = offsetDist / ctrlPtsDist;
    interpPoints.push(offsetPoint(
      currPoint, ctrlPtsDeltaX, ctrlPtsDeltaY, ptOffsetRatios[prevCtrlPtInd])
    );

    currDist = nextDist;
    nextDist += step;
  }

  interpPoints.push(offsetPoint(
    ctrlPoints[ctrlPoints.length - 1],
    ctrlPoints[ctrlPoints.length - 1][0] -
    ctrlPoints[ctrlPoints.length - 2][0],
    ctrlPoints[ctrlPoints.length - 1][1] -
    ctrlPoints[ctrlPoints.length - 2][1],
    ptOffsetRatios[ptOffsetRatios.length - 1]
  ));
  return interpPoints;
}

/**
* Get the distance between two points
*/
var distance = function (point0, point1) {
  var lat1 = point0[0];
  var lon1 = point0[1];
  var lat2 = point1[0];
  var lon2 = point1[1];
  var p = 0.017453292519943295;    // Math.PI / 180
  var c = Math.cos;
  var a = 0.5 - c((lat2 - lat1) * p) / 2 +
    c(lat1 * p) * c(lat2 * p) *
    (1 - c((lon2 - lon1) * p)) / 2;

  return 12742 * Math.asin(Math.sqrt(a)); // 2 * R; R = 6371 km
}

var getNewTilesAlltrails = function () {
  if (!window.routeMap) {
    return;
  }

  let tiles = new Set();
  const layers = window.routeMap.getStyle().layers.filter(function (layer) {
    return layer.id.match(/^trailPlannerMap-polylines/);
  });

  var source = window.routeMap.getSource('polyline-source-custom-route-active-segment');
  if (!source || !source._data || !source._data.features) {
    return tiles;
  }

  source._data.features.forEach(function (item) {
    if (!item.geometry || !item.geometry.coordinates) return;
    item.geometry.coordinates.forEach(function (coor) {
      let long = long2tile(coor[0], 14);
      let lat = lat2tile(coor[1], 14);
      tiles.add(long + "-" + lat);
    });
  });

  return tiles;
}

var getNewTilesForLocus = function() {
  let tiles = new Set();
  var data = getSourceGeoJSON(window.routeMap.getSource(LOCUS_PLANNED_SOURCE));
  if (!data || !data.features) {
    return tiles;
  }

  data.features.forEach(function (line) {
    // skip the via points
    if (!line.geometry || line.geometry.type !== 'LineString') return;
    line.geometry.coordinates.forEach(function (coor) {
      let long = long2tile(coor[0], 14);
      let lat = lat2tile(coor[1], 14);
      tiles.add(long + "-" + lat);
    })
  });

  return tiles;
}

var getNewTilesGpxStudio = function () {
  const tiles = new Set();
  for (const layer of window.routeMap.getStyle()?.layers ?? []) {
    if (!gpxStudioFileId.test(layer.id)) continue;
    const data = getSourceGeoJSON(window.routeMap.getSource(layer.source));
    for (const feature of data?.features ?? []) {
      const {type, coordinates = []} = feature.geometry ?? {};
      if (type === 'LineString') addRouteLineTiles(tiles, coordinates);
      if (type === 'MultiLineString') coordinates.forEach(line => addRouteLineTiles(tiles, line));
    }
  }
  return tiles;
}

function addRouteLineTiles(tiles, coordinates) {
  let previous;
  for (const [longitude, latitude] of coordinates) {
    if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) {
      previous = undefined;
      continue;
    }
    const wrappedLongitude = longitude < -180 || longitude > 180
      ? (((longitude + 180) % 360 + 360) % 360) - 180 : longitude;
    const x = longitudeInTiles(wrappedLongitude, 14);
    const y = latitudeInTiles(Math.max(-85.051128, Math.min(85.051128, latitude)), 14);
    const point = [x, y];
    addRouteSegmentTiles(tiles, previous ?? point, point);
    previous = point;
  }
}

function addRouteSegmentTiles(tiles, [fromX, fromY], [toX, toY]) {
  const width = 2 ** 14;
  // Follow the shorter path when two route points straddle the antimeridian.
  if (toX - fromX > width / 2) toX -= width;
  if (fromX - toX > width / 2) toX += width;
  const dx = toX - fromX;
  const dy = toY - fromY;
  const stepX = Math.sign(dx);
  const stepY = Math.sign(dy);
  let x = Math.floor(fromX);
  let y = Math.floor(fromY);
  const endX = Math.floor(toX);
  const endY = Math.floor(toY);
  while (true) {
    tiles.add(tileKey([((x % width) + width) % width, y]));
    if (x === endX && y === endY) break;
    // Compare the distance along the segment to the next grid line on each axis.
    const crossX = x === endX ? Infinity : (x + (stepX > 0 ? 1 : 0) - fromX) / dx;
    const crossY = y === endY ? Infinity : (y + (stepY > 0 ? 1 : 0) - fromY) / dy;
    if (crossX <= crossY) x += stepX;
    if (crossY <= crossX) y += stepY;
  }
}

/**
* GeoJSON of a Mapbox source: newer Mapbox GL versions keep it in _data.geojson
*/
var getSourceGeoJSON = function (source) {
  if (!source || !source._data) {
    return null;
  }
  return source._data.geojson || source._data;
}

var getNewTilesGaiagps = function () {
  let tiles = new Set();
  var data = getSourceGeoJSON(window.routeMap.getSource('route-builder-source'));
  if (!data || !data.features) {
    return tiles;
  }

  // Gaia updates the route with updateData(), which leaves _data at its
  // initial feature without coordinates, so read the lines from the source tiles
  var features = data.features.filter(function (line) {
    return line.geometry && line.geometry.coordinates && line.geometry.coordinates.length > 0;
  });
  if (features.length == 0) {
    features = window.routeMap.querySourceFeatures('route-builder-source');
  }

  var hasConfirmed = false;
  features.forEach(function (line) {
    if (!line.geometry || !line.geometry.coordinates) return;
    if (line.id >= 3000000000) return;
    var lines;
    switch (line.geometry.type) {
      case 'LineString':
        lines = [line.geometry.coordinates];
        break;
      case 'MultiLineString':
        lines = line.geometry.coordinates;
        break;
      default:
        return;
    }
    hasConfirmed = true;
    lines.forEach(function (coordinates) {
      var prev = false;
      coordinates.forEach(function (coor) {
        // tile geometry is simplified, so fill in long straight segments
        if (prev && distance(prev, coor) > 1) {
          tiles = addPoints(interpolateLineRange([coor, prev], distance(prev, coor) / 0.1), tiles);
        } else {
          tiles = addPoints([coor], tiles);
        }
        prev = coor;
      });
    });
  });

  if (!hasConfirmed && features.length > 0) {
    statshuntersTypes['newTile'].data.forEach(function (t) {
      tiles.add(t[0] + '-' + t[1]);
    });
  }

  return tiles;
}

var getNewTilesHammerhead = function () {
  let tiles = new Set();
  const layers = window.routeMap.getStyle().layers.filter(function (layer) {
    return layer.id.match(/^route-line/);
  });

  layers.forEach(function (layer) {
    var source = window.routeMap.getSource(layer.source);
    source._data.features.forEach(function (feature){
      if (feature.geometry.coordinates && feature.geometry.coordinates.length > 0) {
        feature.geometry.coordinates.forEach(function (coor) {
          let long = long2tile(coor[0], 14);
          let lat = lat2tile(coor[1], 14);
          tiles.add(long + "-" + lat);
        })
      }
    })
  });

  return tiles;
}

/**
* Get new tiles for type Strava
*/
const stravaRouteTilesByMap = new WeakMap();

var getNewTilesStrava = function () {
  const eventTiles = stravaRouteTilesByMap.get(window.routeMap);
  if (eventTiles) return eventTiles;
  const tiles = new Set();
  for (const layer of window.routeMap.getStyle()?.layers ?? []) {
    if (!/^route-.*-polyline/.test(layer.id)) continue;
    const data = getSourceGeoJSON(window.routeMap.getSource(layer.source));
    getStravaFeatureTiles(data?.features, tiles);
  }
  return tiles;
}

function onStravaRouteChange(event) {
  const map = window.routeMap;
  if (!map) return;
  stravaRouteTilesByMap.set(map, getStravaFeatureTiles(event.detail?.features));
  getNewTiles();
}

function getStravaFeatureTiles(features, tiles = new Set()) {
  for (const feature of features ?? []) {
    const {type, coordinates = []} = feature?.geometry ?? {};
    if (!type || type === 'LineString') addRouteLineTiles(tiles, coordinates);
    if (type === 'MultiLineString') coordinates.forEach(line => addRouteLineTiles(tiles, line));
  }
  return tiles;
}

var getNewTilesVeloplanner = function () {
  let tiles = new Set();

  var source = window.routeMap.getSource('route-arrows');
  if (!source || !source._data || !source._data.geojson || !source._data.geojson.features) {
    return tiles;
  }

  source._data.geojson.features.forEach(function (item) {
    item.geometry.coordinates.forEach(function (coor) {
      let long = long2tile(coor[0], 14);
      let lat = lat2tile(coor[1], 14);
      tiles.add(long + "-" + lat);
    });
  });

  return tiles;
}

/**
* Get new tiles for type Strava
*/
var getNewTilesKomoot = function () {
  let tiles = new Set();
  const layers = window.routeMap.getStyle().layers.filter(function (layer) {
    return layer.id.match(/^komoot-tour/);
  });

  layers.forEach(function (layer) {
    var source = window.routeMap.getSource(layer.source);
    source._data.features.map(function (e) {
      e.geometry.coordinates.forEach(function (coor) {
        let long = long2tile(coor[0], 14);
        let lat = lat2tile(coor[1], 14);
        tiles.add(long + "-" + lat);
      })
    });
  });

  return tiles;
}

/**
* Get new tiles for type RWGPS
*/
var getNewTilesRWGPS = function () {
  let tiles = new Set();

  if (typeof Routes === 'undefined' || !Routes.sampleGraph || !Routes.sampleGraph._data) {
    return tiles;
  }

  const array = Routes.sampleGraph._data._points;
  for (p in array) {
    if (!array[p].point) {
      continue;
    }

    let long = long2tile(array[p].point.lng, 14);
    let lat = lat2tile(array[p].point.lat, 14);
    tiles.add(long + "-" + lat);
  }

  return tiles;
}

/**
* Get new tiles for type Trailmap
*
* Trailmap gives the route as points, one inside every tile the route enters
*/
var getNewTilesTrailmap = function () {
  let tiles = new Set();
  if (!window.trailmap) {
    return tiles;
  }

  window.trailmap.getRoute().features.forEach(function (feature) {
    feature.geometry.coordinates.forEach(function (coor) {
      let long = long2tile(coor[0], 14);
      let lat = lat2tile(coor[1], 14);
      tiles.add(long + "-" + lat);
    });
  });

  return tiles;
}

/**
* Get new tiles for a hook site
*
* The site gives the active route via its route function (see hookSites) as an array of
* {lat, lng} objects (Leaflet LatLng objects work too). The data comes from the
* page, so anything that isn't a finite coordinate pair is skipped.
*/
var getNewTilesHookSite = function (site) {
  let tiles = new Set();
  if (!hookSiteVersionOk(site)) return tiles;
  const getRoute = window[site.route];
  if (typeof getRoute !== 'function') {
    return tiles;
  }

  const route = getRoute();
  if (!Array.isArray(route)) {
    return tiles;
  }

  var prev = false;
  route.forEach(c => {
    if (!c || !Number.isFinite(c.lat) || !Number.isFinite(c.lng)) {
      return;
    }
    if (prev) {
      var dist = distance([prev.lat, prev.lng], [c.lat, c.lng]);
      if (dist > 1) {
        var cnt = dist / 0.1;
        var points = interpolateLineRange([[c.lng, c.lat], [prev.lng, prev.lat]], cnt)
        tiles = addPoints(points, tiles);
      } else {
        tiles = addPoints([[c.lng, c.lat]], tiles);
      }
    } else {
      tiles = addPoints([[c.lng, c.lat]], tiles);
    }
    prev = c;
  });

  return tiles;
}

/**
* Get tiles of existing routes via API
*/
var getRouteTiles = function () {
  if (statshuntersRouteTilesLoaded || !ownAccountConfigured || !statshuntersMapLoaded) {
    return;
  }

  getData('routetiles', function (data) {
    var tiles = getTilesFromData(data.tiles);
    statshuntersTypes['routeTile'].data = tiles;
    statshuntersRouteTilesLoaded = true;
    drawAll();
  });
}

/**
 * Fetch meta (last_change, last_cache_bust) from API, then load all data
 */
var getMeta = function (force) {
  if (!ownAccountConfigured || !statshuntersMapLoaded || statshuntersMetaLoading) {
    return;
  }
  shDebug('Fetching meta');
  statshuntersMetaLoading = true;
  getData('meta', function (data) {
    shDebug('Meta received: last_change=' + data.last_change + ' last_cache_bust=' + data.last_cache_bust);
    statshuntersMeta = data;
    statshuntersMetaLoading = false;
    getTiles(force);
    getRouteTiles();
    getActivities(force);
    getBadges();
  });
}

/**
 * Read a cache entry from ext.storage.local via the content script
 */
var getCache = function (cacheKey, callback) {
  cacheCallbacks[cacheKey] = callback;
  window.postMessage({ from: 'statshunters', type: 'getCached', accountVersion: ownAccountVersion, cacheKey: cacheKey }, '*');
}

/**
 * Write a cache entry to ext.storage.local via the content script
 */
var setCache = function (cacheKey, data) {
  window.postMessage({ from: 'statshunters', type: 'setCached', accountVersion: ownAccountVersion, cacheKey: cacheKey, data: data }, '*');
}

/**
 * Clear the personal tile and activity caches via the content script
 */
var clearCache = function () {
  window.postMessage({ from: 'statshunters', type: 'clearCache', accountVersion: ownAccountVersion }, '*');
}

/**
 * Return true if a cache entry is still valid for the current meta and filters
 */
var isCacheValid = function (cached) {
  if (!cached || !statshuntersMeta) return false;
  if (cached.last_change !== statshuntersMeta.last_change) return false;
  if (cached.last_cache_bust !== statshuntersMeta.last_cache_bust) return false;
  return filtersMatch(cached.filters, statshuntersFilters);
}

var filtersMatch = function (a, b) {
  if (!a || !b) return false;
  if (a.dateFrom !== b.dateFrom || a.dateTo !== b.dateTo) return false;
  var aTypes = (a.types || []).slice().sort();
  var bTypes = (b.types || []).slice().sort();
  if (aTypes.length !== bTypes.length) return false;
  return aTypes.every(function (t, i) { return t === bTypes[i]; });
}

/**
* Get tiles via API
*/
var getTiles = function (force) {
  if (statshuntersTilesLoaded || statshuntersTilesLoading || !ownAccountConfigured || !statshuntersMapLoaded) {
    return;
  }
  if (statshuntersMetaLoading) {
    shDebug('getTiles: waiting for meta');
    return;
  }

  statshuntersTilesLoading = true;

  var loadFromApi = function () {
    shDebug('Loading tiles from API');
    var filterData = getFilterData();
    getData('tiles', function (data) {
      statshuntersTypes['tile'].data = getTilesFromData(data.tiles);
      statshuntersTypes['maxCluster'].data = getTilesFromData(data.cluster);
      statshuntersTypes['cluster'].data = getTilesFromData(data.restCluster);
      statshuntersTypes['square'].data = getTilesFromSquare(data.square);
      statshuntersTilesLoaded = true;
      statshuntersTilesLoading = false;
      if (statshuntersMeta) {
        setCache('tiles', {
          data: { tiles: data.tiles, cluster: data.cluster, restCluster: data.restCluster, square: data.square },
          filters: Object.assign({}, statshuntersFilters),
          last_change: statshuntersMeta.last_change,
          last_cache_bust: statshuntersMeta.last_cache_bust
        });
      }
      getSquarePlanner();
      drawAll();
      drawGrid();
      drawBadgesAfterTiles();
    }, filterData);
  }

  if (!statshuntersMeta) {
    shDebug('Loading tiles from API (no meta)');
    loadFromApi();
    return;
  }

  getCache('tiles', function (cached) {
    if (!force && isCacheValid(cached)) {
      shDebug('Using cached tiles');
      statshuntersTypes['tile'].data = getTilesFromData(cached.data.tiles);
      statshuntersTypes['maxCluster'].data = getTilesFromData(cached.data.cluster);
      statshuntersTypes['cluster'].data = getTilesFromData(cached.data.restCluster);
      statshuntersTypes['square'].data = getTilesFromSquare(cached.data.square);
      statshuntersTilesLoaded = true;
      statshuntersTilesLoading = false;
      getSquarePlanner();
      drawAll();
      drawGrid();
      drawBadgesAfterTiles();
    } else {
      loadFromApi();
    }
  });
}

/**
 * draw() skips everything until the tiles are loaded, so badges that arrived
 * first are drawn here
 */
var drawBadgesAfterTiles = function () {
  if (statshuntersBadgesLoaded) {
    drawBadges();
  }
}

/**
 * Get badges
 */
var getBadges = function () {
  if (!ownAccountConfigured || !statshuntersMapLoaded) {
    return;
  }

  if (statshuntersBadgesLoaded) {
    drawBadges();
    return;
  }

  if (!statshuntersTypes['badges'].show) {
    return;
  }

  getData('badges', function (data) {
    statshuntersTypes['badges'].data = data.badges;
    statshuntersTypes['badges'].achieved = data.achieved || [];

    statshuntersBadgesLoaded = true;
    drawBadges();
  })
}

/**
 * Draw badges
 */
var drawBadges = function () {
  if (statshuntersHiddenByPage) {
    removeLayerFromMap('badges');
    return;
  }

  hideBadgeTooltip();

  var achieved = new Set(statshuntersTypes['badges'].achieved);
  var features = [];
  statshuntersTypes['badges'].data.forEach(function (item) {
    if (item.coor) {
      var feature = badgeFeature(item.coor, item.name, achieved.has(item.id));
      features.push(feature);
    }
  })

  draw('badges', features)
}

var badgeFeature = function (coor, name, achieved) {
  return {
    "properties": {
      // shown in the hover tooltip
      "title": name,
      "achieved": achieved,
    },
    "type": "Feature",
    "geometry": {
      "type": "Point",
      "coordinates": coor
    }
  };
}

/**
 * Fill color of a badge feature, achieved badges are green
 */
var badgeColor = function (feature) {
  return feature.properties && feature.properties.achieved
    ? statshuntersTypes['badges'].achievedColor
    : statshuntersTypes['badges'].color;
}

/**
 * Mapbox style expression for the badge fill color
 */
var badgeColorExpression = function () {
  return ['case', ['boolean', ['get', 'achieved'], false],
    statshuntersTypes['badges'].achievedColor,
    statshuntersTypes['badges'].color];
}

/**
 * Hover text of a badge feature
 */
var badgeTooltipText = function (properties) {
  return properties.title + (properties.achieved ? ' ✓' : '');
}

/**
 * Leaflet tooltip content for a badge: text (never HTML) with a fixed font and
 * spacing, as sites like cycle.travel would otherwise make it inherit their
 * large text and spacing
 */
var badgeTooltipContent = function (properties) {
  var content = document.createElement('span');
  content.style.font = '12px/1.4 sans-serif';
  content.style.margin = '0';
  content.style.padding = '0';
  content.textContent = badgeTooltipText(properties);
  return content;
}

/**
 * Show our own badge tooltip at the mouse position, for maps without
 * a usable tooltip of their own (Mapbox, Mapy wasm)
 */
var badgeTooltip = null;
var showBadgeTooltip = function (text, clientX, clientY) {
  if (!badgeTooltip || !document.body.contains(badgeTooltip)) {
    badgeTooltip = document.createElement('div');
    badgeTooltip.id = 'statshunters-badge-tooltip';
    badgeTooltip.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;'
      + 'background:#fff;color:#333;border:1px solid #999;border-radius:3px;'
      + 'padding:2px 6px;font:12px/1.4 sans-serif;white-space:nowrap;box-shadow:0 1px 3px rgba(0,0,0,.3);';
    document.body.appendChild(badgeTooltip);
  }
  badgeTooltip.textContent = text;
  badgeTooltip.style.left = (clientX + 12) + 'px';
  badgeTooltip.style.top = (clientY + 12) + 'px';
  badgeTooltip.style.display = 'block';
}

var hideBadgeTooltip = function () {
  if (badgeTooltip) {
    badgeTooltip.style.display = 'none';
  }
}

/**
 * Badge hover for Mapbox/MapLibre maps. Listens on the document instead of the
 * map: Strava's route planner puts its own canvas over the map, so the map
 * never gets the mouse events. Registered once, it always uses the current
 * window.routeMap, so it survives the map or the badges layer being re-created
 */
var badgeHoverMapboxAdded = false;
var addBadgeHoverMapbox = function () {
  if (badgeHoverMapboxAdded) {
    return;
  }
  badgeHoverMapboxAdded = true;

  // at most one lookup per frame
  var pending = null;
  document.addEventListener('mousemove', function (e) {
    if (!pending) {
      window.requestAnimationFrame(function () {
        badgeHoverMapbox(pending);
        pending = null;
      });
    }
    pending = e;
  }, true);
}

var badgeHoverMapbox = function (e) {
  var map = window.routeMap;
  const id = overlayLayerId('badges');
  try {
    if (!isOverlayMapboxLayer(map?.getLayer?.(id))) {
      hideBadgeTooltip();
      return;
    }
    var rect = map.getCanvas().getBoundingClientRect();
    var x = e.clientX - rect.left;
    var y = e.clientY - rect.top;
    if (x < 0 || y < 0 || x > rect.width || y > rect.height) {
      hideBadgeTooltip();
      return;
    }
    var features = map.queryRenderedFeatures([x, y], { layers: [id] });
    if (features.length) {
      showBadgeTooltip(badgeTooltipText(features[0].properties), e.clientX, e.clientY);
    } else {
      hideBadgeTooltip();
    }
  } catch (err) {
    // map was torn down
    hideBadgeTooltip();
  }
}

/**
 * Get Square Planner
 */
var getSquarePlanner = function () {
  if (!ownAccountConfigured || !statshuntersMapLoaded) {
    return;
  }

  if (!statshuntersTypes['squarePlanner'].show) {
    return;
  }

  drawSquarePlanner();
}

/**
 * Draw Square Planner
*/
var drawSquarePlanner = function () {
  if (!window.routeMap) return;
  const square = statshuntersTypes.squareCorners.data;
  if (!square) {
    removeLayerFromMap('squarePlanner');
    return;
  }
  const feature = createFeature(square.x1, square.y1, square.x2, square.y2);
  draw('squarePlanner', [feature]);
}

/**
 * Get activities
 */
var getActivities = function (force) {
  if (!ownAccountConfigured || !statshuntersMapLoaded || !statshuntersMeta) {
    return;
  }

  if (statshuntersActivitiesLoaded) {
    drawActivities();
    return;
  }

  if (statshuntersActivitiesLoading) {
    return;
  }

  if (statshuntersMetaLoading) {
    shDebug('getActivities: waiting for meta');
    return;
  }

  if (!statshuntersTypes['activities'].show) {
    return;
  }

  statshuntersActivitiesLoading = true;
  statshuntersTypes['activities'].data = [];
  var filter = getFilterData();

  if (!statshuntersMeta) {
    shDebug('Loading activities from API (no meta)');
    getActivitiesPage(filter, 1, null);
    return;
  }

  var cacheKey = 'activities';
  getCache(cacheKey, function (cached) {
    if (!force && isCacheValid(cached)) {
      shDebug('Using cached activities');
      statshuntersTypes['activities'].data = cached.data;
      statshuntersActivitiesLoaded = true;
      statshuntersActivitiesLoading = false;
      drawActivities();
    } else {
      shDebug('Loading activities from API');
      getActivitiesPage(filter, 1, cacheKey);
    }
  });
}

var getActivitiesPage = function (filter, page, cacheKey) {
  var params = filter;
  params.page = page;
  getData('activities/lines', function (data) {
    statshuntersTypes['activities'].data = statshuntersTypes['activities'].data.concat(data.activities)

    if (data.activities.length < data.meta.limit) {
      statshuntersActivitiesLoaded = true;
      statshuntersActivitiesLoading = false;
      setCache(cacheKey, {
        data: statshuntersTypes['activities'].data,
        filters: Object.assign({}, statshuntersFilters),
        last_change: statshuntersMeta.last_change,
        last_cache_bust: statshuntersMeta.last_cache_bust
      });
      drawActivities();
    } else {
      getActivitiesPage(filter, ++page, cacheKey)
    }
  }, params)
}

var drawActivities = function () {
  // hidden on Trailmap: skip decoding every activity
  if (statshuntersHiddenByPage) {
    removeLayerFromMap('activities');
    return;
  }

  var features = [];
  statshuntersTypes['activities'].data.forEach(function (item) {
    var data = decode(item.data);
    var feature = activityFeature(data);
    features.push(feature);
  })

  draw('activities', features)
}

var activityFeature = function (coor) {
  var data = [];
  coor.forEach(function (item) {
    data.push([item.longitude, item.latitude]);
  });

  return {
    "type": "Feature",
    "geometry": {
      "type": "LineString",
      "coordinates": data
    }
  };
}

var getFilterData = function () {
  var data = {};
  if (statshuntersFilters.types && statshuntersFilters.types.length > 0) {
    data.types = statshuntersFilters.types;
  }
  if (statshuntersFilters.dateFrom) {
    data.dateFrom = statshuntersFilters.dateFrom;
  }
  if (statshuntersFilters.dateTo) {
    data.dateTo = statshuntersFilters.dateTo;
  }
  return data;
}

/**
* We pass this to the statshuntersLoader because cors
* some sites might block requests to statshunters.com so by passing it
* the "extesion" we can do the call in that context and then send the
* data back to here.
*/
var getData = function (endpoint, callback, data = {}) {
  window.callbacks[endpoint] = callback;
  window.postMessage({
    from: 'statshunters',
    accountVersion: ownAccountVersion,
    payload: {endpoint: endpoint, data: data}
  });
  return;
}

const ownDataLayers = ['tile', 'square', 'maxCluster', 'cluster', 'routeTile', 'newTile', 'activities', 'badges', 'squarePlanner'];

function clearStaleOwnLayers() {
  if (!window.routeMap) return;
  const state = overlayState(window.routeMap);
  if (state.ownAccountVersion === ownAccountVersion) return;

  for (const type of [...ownDataLayers, 'grid', ownSharedLayer, comparisonLayer]) {
    removeLayerFromMap(type, true);
  }
  clearMissingProfileLayers();
  state.ownAccountVersion = ownAccountVersion;
}

// A configuration change invalidates all results from the previous account.
var applyOwnAccount = function ({configured, version}) {
  ownAccountVersion = version;
  ownAccountConfigured = configured;
  window.callbacks = [];
  cacheCallbacks = {};
  statshuntersMeta = null;
  statshuntersMetaLoading = false;
  statshuntersTilesLoaded = false;
  statshuntersTilesLoading = false;
  statshuntersRouteTilesLoaded = false;
  statshuntersActivitiesLoaded = false;
  statshuntersActivitiesLoading = false;
  statshuntersBadgesLoaded = false;

  for (const type of ownDataLayers) statshuntersTypes[type].data = [];
  clearStaleOwnLayers();
  hideBadgeTooltip();
  statshuntersTypes.squareCorners.data = undefined;
  statshuntersTypes.badges.achieved = [];
  drawSharedTiles();
  getMeta();
  initColors();
};

// Add message event handler to handle options
window.addEventListener('message', function (ev) {
  if (ev.data?.from !== 'statshunters') {
    return;
  }

  switch (ev.data.key) {
    case 'overlayReadyRequest':
      announceOverlayReady();
      break;
    case 'sharedView':
      sharedViewEnabled = ev.data.value.enabled;
      sharedOwnEnabled = ev.data.value.ownEnabled !== false;
      sharedOwnColor = ev.data.value.ownColor ?? '#C94B0A';
      if (statshuntersMapLoaded && window.routeMap) drawAllWait();
      break;
    case 'sharedMapMode':
      applySharedMapMode(ev.data.value);
      break;
    case 'sharedProfiles':
      setSharedProfiles(ev.data.value);
      break;
    case 'routeSummaryRequest':
      window.postMessage({from: 'statshunters', type: 'routeSummary', requestId: ev.data.value, summary: summarizeRoute()}, '*');
      break;
    case 'data':
      window.callbacks[ev.data.value.endpoint]?.(ev.data.value.data);
      break;
    case 'cachedData':
      var cacheCb = cacheCallbacks[ev.data.value.cacheKey];
      if (cacheCb) {
        delete cacheCallbacks[ev.data.value.cacheKey];
        cacheCb(ev.data.value.data);
      }
      break;
    case 'dataError':
      if (ev.data.value.endpoint === 'meta') {
        shDebug('Meta endpoint failed, loading without cache');
        statshuntersMetaLoading = false;
        getTiles();
        getRouteTiles();
        getActivities();
        getBadges();
      } else if (ev.data.value.endpoint === 'tiles') {
        statshuntersTilesLoading = false;
      } else if (ev.data.value.endpoint === 'activities/lines') {
        statshuntersActivitiesLoading = false;
      }
      break;
    case 'disable':
      statshuntersDisable = ev.data.value;
      drawAll();
      drawGrid();
      drawActivities();
      drawBadges();
      drawSquarePlanner();
      break;
    case 'refresh':
      if (ev.data.value == 'colors') {
        initColors();
      }
      if (ev.data.value == 'cache') {
        statshuntersMeta = null;
        statshuntersMetaLoading = false;
        statshuntersTilesLoaded = false;
        statshuntersTilesLoading = false;
        statshuntersActivitiesLoaded = false;
        statshuntersActivitiesLoading = false;
        clearCache();
        getMeta(true);
      }
      break;
    case 'ownAccount':
      applyOwnAccount(ev.data.value);
      break;
    case 'tile':
    case 'square':
    case 'maxCluster':
    case 'cluster':
    case 'routeTile':
    case 'newTile':
      statshuntersTypes[ev.data.key].show = ev.data.value;
      if (ev.data.key === 'newTile') getNewTiles();
      drawAll();
      break;
    case 'grid':
      statshuntersShowGrid = ev.data.value;
      drawGrid();
      break;
    case 'showTilesAsOutline':
      statshuntersShowTilesAsOutline = ev.data.value;
      drawAll();
      break;
    case 'opacity':
      opacity = ev.data.value ? ev.data.value : 6;
      statshuntersOpacity = opacity;
      drawAll();
      drawActivities();
      drawGrid();
      break;
    case 'filters':
      handleFilters(ev.data.value)
      break;
    case 'activities':
      statshuntersTypes[ev.data.key].show = ev.data.value;
      getActivities();
      break;
    case 'badges':
      statshuntersTypes[ev.data.key].show = ev.data.value;
      getBadges();
      break;
    case 'squarePlanner':
      statshuntersTypes[ev.data.key].show = ev.data.value;
      if (ev.data.value) {
        getSquarePlanner();
      } else if (window.routeMap) {
        removeLayerFromMap('squarePlanner');
      }
      break;
    case 'squareCorners':
      statshuntersTypes[ev.data.key].data = ev.data.value;
      getSquarePlanner();
      break;
  }
}, true);

var handleFilters = function (value) {
  statshuntersTilesLoaded = false;
  statshuntersTilesLoading = false;
  statshuntersActivitiesLoaded = false;
  statshuntersActivitiesLoading = false;
  statshuntersFilters = value;
  getTiles();
  getActivities();
}

var rideWithGpsIsGoogle = false;
var trailmapListenersAdded = false;
/**
* Sites that integrate with the extension themselves by exposing, on window:
*   map()    the active map (once a route is open): L.Map, or a MapLibre map for
*            geovelo; null when there is none
*   route()  the active route as [{lat, lng}, ...]
*   init()   optional, called once by us; only after it the site fires
*   event    on window whenever the map or route changes
*   apiVersion optional {name, supported}: window[name] must equal supported,
*            a higher version means a breaking change on the site's side
* Keyed by route type (getRouteType). The sites we agreed the
* <prefix>Map/<prefix>Route/<prefix>InitStatsHunters/<prefix>-routechange names
* with are built by prefixHookSite.
*/
var prefixHookSite = function (prefix) {
  return {
    map: prefix + 'Map',
    route: prefix + 'Route',
    init: prefix + 'InitStatsHunters',
    event: prefix + '-routechange',
  };
}
var hookSites = {
  judise: prefixHookSite('judise'),
  applepicycle: prefixHookSite('applepicycle'),
  geovelo: prefixHookSite('geovelo'), // MapLibre (drawn with the Mapbox functions) instead of Leaflet
  // no init: the functions appear once the first map of a Ride Builder/Ride Route page
  // is loaded, and an empty map fires no event, so we poll for the map (see getMapForHookSite)
  tempelo: {
    map: 'getMapInstance',
    route: 'getCurrentRoute',
    event: 'tempelo-routechange',
    apiVersion: { name: 'tempeloApiVersion', supported: 1 },
  },
};
var hookSiteListenersAdded = {};

var hookSiteVersionOk = function (site) {
  return !site.apiVersion || window[site.apiVersion.name] === site.apiVersion.supported;
}

var getHookSiteMap = function (site) {
  if (!hookSiteVersionOk(site)) {
    return null;
  }
  const getMap = window[site.map];
  return typeof getMap === 'function' ? getMap() : null;
}

/**
* Find the map of a hook site, see hookSites. Throws (like getMapForType)
* while the map isn't there yet.
*/
var getMapForHookSite = function (site) {
  // The init function is available as soon as the page modules are loaded, the
  // map and route functions possibly only later, e.g. when the user opens the
  // route editor. The site only fires its event after init, so call it (once)
  // even when the map is already there, e.g. after navigating to the route page
  // within the site.
  const init = site.init ? window[site.init] : null;
  if (!hookSiteListenersAdded[site.event] && (!site.init || typeof init === 'function')) {
    hookSiteListenersAdded[site.event] = true;
    window.addEventListener(site.event, () => {
      const map = getHookSiteMap(site);
      if (window.routeMap !== map) {
        shDebug((map ? 'New ' : 'No ') + window.routeType + ' map');
        window.routeMap = null;
        // async: init() fires the first event synchronously, from within loading()
        retryLoading();
        return;
      }
      if (map) {
        getNewTiles();
      }
    });
    if (init) {
      init();
    }
  }

  if (site.apiVersion && window[site.apiVersion.name] !== undefined && !hookSiteVersionOk(site)) {
    // stop polling, an unknown version may have changed anything
    throw { name: 'wait', message: window.routeType + ' API version ' + window[site.apiVersion.name] + ' is not supported' };
  }

  const map = getHookSiteMap(site);
  if (map) {
    window.routeMap = map;
    return;
  }

  if (!site.init || typeof init !== 'function') {
    throw window.routeType + ' not ready yet';
  }
  throw { name: 'wait', message: 'wait for ' + site.event };
}
var origFireDOMEvent = false;
var callbacks = [];
var cacheCallbacks = {};

// Set some variables
var statshuntersDisable = false;
var statshuntersHiddenByPage = false;
var statshuntersFilters = {};
var statshuntersDebugger = true;
var ownAccountConfigured = false;
var ownAccountVersion = 0;
var statshuntersMeta = null;
var statshuntersMetaLoading = false;
var statshuntersTilesLoaded = false;
var statshuntersTilesLoading = false;
var statshuntersRouteTilesLoaded = false;
var statshuntersActivitiesLoaded = false;
var statshuntersActivitiesLoading = false;
var statshuntersBadgesLoaded = false;
var statshuntersMapLoaded = false;
var statshuntersShowGrid = false;
var statshuntersShowTilesAsOutline = false;
var statshuntersOpacity = 0.3;
var statshuntersTypes = {
  grid: {
    color: '#FC4C02',
    below: ['tile', 'maxCluster', 'square', 'routeTile', 'newTile'],
    zindex: 10,
    opacity: 0.3,
  },
  routeTile: {
    color: '#1F2FAB',
    below: ['tile', 'maxCluster', 'square', 'newTile'],
    data: [],
    show: false,
    zindex: 11,
    opacity: 0.3,
  },
  newTile: {
    color: '#FAEC2A',
    below: ['tile', 'maxCluster', 'square'],
    data: [],
    show: false,
    zindex: 12,
    opacity: 0.3,
  },
  tile: {
    color: '#FF0000',
    below: ['maxCluster', 'square'],
    data: [],
    show: false,
    zindex: 13,
    opacity: 0.3,
  },
  cluster: {
    color: '#2CA57E',
    below: ['cluster'],
    data: [],
    show: false,
    zindex: 14,
    opacity: 0.3,
  },
  maxCluster: {
    color: '#2CA57E',
    below: ['square'],
    data: [],
    show: false,
    zindex: 14,
    opacity: 0.3,
  },
  square: {
    color: '#428CF4',
    below: false,
    data: [],
    show: false,
    zindex: 15,
    opacity: 0.3,
  },
  activities: {
    color: '#FF0000',
    below: false,
    data: [],
    show: false,
    zindex: 9,
    opacity: 0.5,
  },
  badges: {
    show: false,
    data: [],
    achieved: [],
    zindex: 16,
    color: '#ff5533',
    achievedColor: '#33914e',
    opacity: 1
  },
  squarePlanner: {
    show: false,
    data: [],
    zindex: 17,
    color: '#3a3a3a',
    opacity: 1
  },
  squareCorners: {
    data: undefined,
  }
}

// observe for URL changes to handle single pager websites
let lastUrl = location.pathname;
new MutationObserver(() => {
  const url = location.pathname;
  if (url !== lastUrl || window.routeType == 'komoot') {
    lastUrl = url;
    shDebug('observer reload');
    retryLoading(1000);
  }
  // Trailmap adds window.trailmap with its first map
  if (!trailmapFound && window.trailmap) {
    trailmapFound = true;
    retryLoading();
  }
}).observe(document, { subtree: true, childList: true });

var trailmapFound = false;
window.addEventListener('trailmap:map:ready', () => {
  shDebug('New map');
  retryLoading();
});

// Wait for the map to be loaded
var timer = false;
var retryLoading = function (wait = 100) {
  if (timer) {
    window.clearTimeout(timer);
  }
  timer = window.setTimeout(loading, wait)
}
function announceOverlayReady() {
  window.postMessage({from: 'statshunters', type: 'overlayReady'}, '*');
}
announceOverlayReady();
retryLoading();
