window.onload = function () {
  init();
};

var types = ['tile', 'square', 'squarePlanner', 'maxCluster', 'cluster', 'grid', 'showTilesAsOutline', 'routeTile', 'newTile', 'disable', 'activities', 'badges'];
var values = ['opacity'];
var filters = ['dateFrom', 'dateTo'];
var resizeTypes = ['plusNW', 'minNW', 'squareUp', 'plusNE', 'minNE', 'squareLeft', 'squareReset', 'squareRight', 'plusSW', 'minSW', 'squareDown', 'plusSE', 'minSE'];

var timer = false;

var squareCorners = {};
var minimumTile = 0;
var maximumTile = 16383; // 2^14 - 1

var defaults = {
  tile: true,
  square: true,
  maxCluster: true,
  cluster: false,
  routeTile: false,
  grid: false,
  newTile: false,
  opacity: 10,
  dateFrom: false,
  dateTo: false,
  activities: false,
  badges: false,
  squarePlanner: false,
  showTilesAsOutline: true,
}

var show = function (type) {
  if (document.getElementById(type).style.display === 'none') {
    document.getElementById(type).style.display = 'block';
  } else {
    document.getElementById(type).style.display = 'none';
  }
}

var updateOpacityValue = function (value) {
  var val = document.getElementById('opacity-value');
  val.textContent = (value * 10);
}

var updateCluster = function (value) {
  var cluster = document.getElementById('cluster');
  cluster.disabled = !value;
}

var resizeSquare = function (value) {
  if (squarePlanner.disabled) {
    return
  }

  var data = squareCorners;
  if (data && data.hasOwnProperty('new')) {
    x1 = data.new.x1;
    y1 = data.new.y1;
    x2 = data.new.x2;
    y2 = data.new.y2;
  } else if (data && data.hasOwnProperty('cur')) {
    x1 = data.cur.x1;
    y1 = data.cur.y1;
    x2 = data.cur.x2;
    y2 = data.cur.y2;
  } else {
    return
  }

  switch (value) {
    case 'plusNW':
      if (x1 > minimumTile && y1 > minimumTile) {
        x1 = x1 - 1;
        y1 = y1 - 1;
      }
      break;
    case 'minNW':
      if (x1 < x2 && y1 < y2) {
        x1 = x1 + 1;
        y1 = y1 + 1;
      }
      break;
    case 'squareUp':
      if (y1 > minimumTile) {
        y1 = y1 - 1;
        y2 = y2 - 1;
      }
      break;
    case 'plusNE':
      if (y1 > minimumTile && x2 < maximumTile) {
        y1 = y1 - 1;
        x2 = x2 + 1;
      }
      break;
    case 'minNE':
      if (x1 < x2 && y1 < y2) {
        y1 = y1 + 1;
        x2 = x2 - 1;
      }
      break;
    case 'squareLeft':
      if (x1 > minimumTile) {
        x1 = x1 - 1;
        x2 = x2 - 1;
      }
      break;
    case 'squareReset':
      x1 = data.cur.x1;
      y1 = data.cur.y1;
      x2 = data.cur.x2;
      y2 = data.cur.y2;
      break;
    case 'squareRight':
      if (x2 < maximumTile) {
        x1 = x1 + 1;
        x2 = x2 + 1;
      }
      break;
    case 'plusSW':
      if (x1 > minimumTile && y2 < maximumTile) {
        x1 = x1 - 1;
        y2 = y2 + 1;
      }
      break;
    case 'minSW':
      if (x1 < x2 && y1 < y2) {
        x1 = x1 + 1;
        y2 = y2 - 1;
      }
      break;
    case 'squareDown':
      if (y2 < maximumTile) {
        y1 = y1 + 1;
        y2 = y2 + 1;
      }
      break;
    case 'plusSE':
      if (x2 < maximumTile && y2 < maximumTile) {
        x2 = x2 + 1;
        y2 = y2 + 1;
      }
      break;
    case 'minSE':
      if (x1 < x2 && y1 < y2) {
        x2 = x2 - 1;
        y2 = y2 - 1;
      }
  }
  newValue = (x2 - x1 + 1) + " x " + (y2 - y1 + 1);
  document.getElementById('newSquare').textContent = newValue;
  data['new'] = { "x1": x1, "x2": x2, "y1": y1, "y2": y2 };
  return data;
}

/**
 * Show blocks and load types
 */
var updateTypes = function (configured) {
  document.getElementById('remove-api-code').hidden = !configured;
  document.getElementById('api-code-status').textContent = configured ? 'API code saved on this device.' : '';
  if (configured) {
    document.getElementById('display').style.display = 'block';
    document.getElementById('types').style.display = 'block';
    document.getElementById('date').style.display = 'block';
    document.getElementById('apicontent').style.display = 'none';
    document.getElementById('planner').style.display = 'block';
    loadTypes();
  } else {
    document.getElementById('display').style.display = 'none';
    document.getElementById('types').style.display = 'none';
    document.getElementById('date').style.display = 'none';
    document.getElementById('apicontent').style.display = 'block';
    document.getElementById('planner').style.display = 'none';
  }
}

var loadTypes = async function () {
  const result = await browser.runtime.sendMessage({ownAccount: 'types'});
  if (result?.success && Array.isArray(result.data?.types)) addTypes(result.data.types);
}

var addTypes = function (types) {
  document.getElementById('typescontent').innerHTML = '';
  types.sort()

  types.forEach(function (item) {
    var div = document.createElement('div');
    var input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = false;
    input.name = item;
    input.id = item;
    input.className = 'types';
    var label = document.createElement('label');
    label.textContent = item;
    label.htmlFor = item;
    div.appendChild(input);
    div.appendChild(label);
    document.getElementById('typescontent').appendChild(div);

    input.onchange = autoUpdate;
  });

  var syncTypes = types.map(function (item) { return 'types_' + item; });
  chrome.storage.sync.get(syncTypes, function (result) {
    types.forEach(function (item) {
      document.getElementById(item).checked = result['types_' + item];
    })
  });
}

var getDaysInMonth = function (month, year) {
  return new Date(year, month, 0).getDate();
}

var addChangeHandler = function (type) {
  var month = document.getElementById(type + 'Day');
  month.onchange = autoUpdate;

  var month = document.getElementById(type + 'Month');
  month.onchange = function () {
    updateDayInput(type);
    autoUpdate();
  }
  var year = document.getElementById(type + 'Year');
  year.onchange = function () {
    updateDayInput(type);
    autoUpdate();
  }
  var toggle = document.getElementById(type + 'Toggle');
  toggle.onchange = function () {
    if (this.checked) {
      document.getElementById(type + 'Filter').style.display = 'block';
    } else {
      document.getElementById(type + 'Filter').style.display = 'none';
    }
    autoUpdate();
  }
}

var initDateInput = function (type) {
  var year = document.getElementById(type + 'Year');
  for (var y = (new Date).getFullYear(); y > 1900; y--) {
    year.options[year.options.length] = new Option(y, y);
  }
  updateDayInput(type);
  addChangeHandler(type);
}

var initDateTo = function () {
  var type = 'dateTo';
  var toggle = document.getElementById(type + 'Toggle');
  if (!toggle.checked) {
    var month = document.getElementById(type + 'Month');
    month.value = ((new Date).getMonth() + 1);
    var year = document.getElementById(type + 'Year');
    year.value = (new Date).getFullYear();
    var day = document.getElementById(type + 'Day');
    day.value = (new Date).getDate();
  }
}

var updateDayInput = function (type) {
  var month = document.getElementById(type + 'Month');
  var year = document.getElementById(type + 'Year');
  var day = document.getElementById(type + 'Day');
  var days = getDaysInMonth(month.value, year.value);

  day.innerHTML = '';
  for (var d = 1; d <= days; d++) {
    day.options[day.options.length] = new Option(d, d);
  }
}

var getDateValue = function (type) {
  var toggle = document.getElementById(type + 'Toggle');
  if (toggle.checked) {
    var year = document.getElementById(type + 'Year');
    var month = document.getElementById(type + 'Month');
    var day = document.getElementById(type + 'Day');
    return year.value + '-' + pad(month.value) + '-' + pad(day.value);
  } else {
    return false;
  }
}

var updateDateValue = function (type, val) {
  var toggle = document.getElementById(type + 'Toggle');
  toggle.checked = val;
  toggle.onchange();
  if (val) {
    var year = document.getElementById(type + 'Year');
    year.value = val.substring(0, 4);
    var month = document.getElementById(type + 'Month');
    month.value = parseInt(val.substring(5, 7));
    updateDayInput(type)
    var day = document.getElementById(type + 'Day');
    day.value = parseInt(val.substring(8, 10));
  }
}

var pad = function (val) {
  return ("0" + val).slice(-2);
}

var autoUpdate = function () {
  if (timer) {
    clearTimeout(timer);
  }
  timer = setTimeout(save, 1000);
}

var init = function () {

  var maxCluster = document.getElementById('maxCluster');
  maxCluster.onchange = function () {
    updateCluster(this.checked);
    autoUpdate();
  }

  var square = document.getElementById('square');
  square.onchange = autoUpdate;
  var tile = document.getElementById('tile');
  tile.onchange = autoUpdate;
  var cluster = document.getElementById('cluster');
  cluster.onchange = autoUpdate;
  var grid = document.getElementById('grid');
  grid.onchange = autoUpdate;
  var showTilesAsOutline = document.getElementById('showTilesAsOutline');
  showTilesAsOutline.onchange = autoUpdate;
  var newTile = document.getElementById('newTile');
  newTile.onchange = autoUpdate;
  var routeTile = document.getElementById('routeTile');
  routeTile.onchange = autoUpdate;
  var activities = document.getElementById('activities');
  activities.onchange = autoUpdate;
  var badges = document.getElementById('badges');
  badges.onchange = autoUpdate;
  var squarePlanner = document.getElementById('squarePlanner');
  var resizeButtons = document.getElementById('resizeButtons');
  squarePlanner.onchange = function () {
    if (this.checked) { // checkbox squarePlanner
      resizeButtons.style.display = 'block'; // shows resizeButtons
    } else {
      resizeButtons.style.display = 'none'; // hide resizeButtons
    }
    autoUpdate();
  }

  var disable = document.getElementById('disable');
  disable.onchange = function () {
    disableItems();
    autoUpdate();
  }

  var item = document.getElementById('version');
  item.textContent = chrome.runtime.getManifest().version;

  var opacity = document.getElementById('opacity');
  opacity.onchange = function () {
    updateOpacityValue(this.value);
    autoUpdate();
  }

  loadData();

  var button = document.getElementById('clear')
  button.addEventListener('click', async function () {
    await browser.storage.sync.clear();
    await changeOwnAccount('remove');
    loadData();
  });

  var reloadCacheButton = document.getElementById('reload-cache');
  reloadCacheButton.addEventListener('click', function () {
    chrome.tabs.query({}, function (tabs) {
      tabs.forEach(function (tab) {
        chrome.tabs.sendMessage(tab.id, { key: 'refresh', value: 'cache' });
      });
    });
  });

  addClickHandler('api');
  addClickHandler('display');
  addClickHandler('types');
  addClickHandler('date');
  addClickHandler('planner');
  addClickHandlerResetColor();
  addClickHandlerResizer();
  initDateInput('dateFrom');
  initDateInput('dateTo');
  initDateTo()
  disableItems();

  // Add clickhandler to button and save on click
  document.getElementById('save').addEventListener('click', () => changeOwnAccount('save'));
  document.getElementById('remove-api-code').addEventListener('click', () => changeOwnAccount('remove'));
}

var disableItems = function () {
  var disable = document.getElementById('disable');
  tile.disabled = disable.checked;
  square.disabled = disable.checked;
  cluster.disabled = disable.checked;
  maxCluster.disabled = disable.checked;
  newTile.disabled = disable.checked;
  routeTile.disabled = disable.checked;
  grid.disabled = disable.checked;
  activities.disabled = disable.checked;
  badges.disabled = disable.checked;
  squarePlanner.disabled = disable.checked;
}

var save = function () {
  var data = {};

  values.forEach(function (type) {
    var input = document.getElementById(type);
    data[type] = input.value;
  })

  types.forEach(function (type) {
    var tileInput = document.getElementById(type);
    var checked = tileInput.checked;
    data[type] = checked;
  });

  var filterTypes = document.querySelectorAll('.types');
  filterTypes.forEach(function (item) {
    data['types_' + item.name] = item.checked;
  })

  data['dateFrom'] = getDateValue('dateFrom');
  data['dateTo'] = getDateValue('dateTo');

  return browser.storage.sync.set(data);
}

var addClickHandlerResetColor = function () {
  var button = document.getElementById('refresh-color');
  button.addEventListener('click', function () {
    chrome.tabs.query({}, function (tabs) {
      tabs.forEach(tab => {
        chrome.tabs.sendMessage(tab.id, { key: 'refresh', value: 'colors' });
      })
    });
  })
}

var addClickHandlerResizer = function () {
  resizeTypes.forEach(function (type) {
    var button = document.getElementById(type);
    button.addEventListener('click', function () {
      var data = resizeSquare(type);
      if (data !== null && data !== undefined) {
        chrome.tabs.query({}, function (tabs) {
          tabs.forEach(tab => {
            chrome.tabs.sendMessage(tab.id, { key: 'squareCorners', value: data });
          })
        });
      }
    });
  })
}

var addClickHandler = function (type) {
  var button = document.getElementById(type + 'header')
  button.addEventListener('click', function () {
    show(type + 'content')
  });
}

async function changeOwnAccount(action) {
  const input = document.getElementById('hash');
  const status = document.getElementById('api-code-status');
  const saveButton = document.getElementById('save');
  const removeButton = document.getElementById('remove-api-code');
  const code = input.value.trim();
  if (action === 'save' && !code) {
    status.textContent = 'Enter a StatsHunters API code.';
    return;
  }
  saveButton.disabled = removeButton.disabled = input.disabled = true;
  try {
    if (action === 'save') await save();
    const result = await browser.runtime.sendMessage({ownAccount: action, code: action === 'save' ? code : undefined});
    if (result.error) {
      status.textContent = result.error;
      return;
    }
    input.value = '';
    updateTypes(result.configured);
  } catch {
    status.textContent = 'Could not update the API code. Try again.';
  } finally {
    saveButton.disabled = removeButton.disabled = input.disabled = false;
  }
}

var loadData = function () {
  browser.runtime.sendMessage({ownAccount: 'status'}).then(result => updateTypes(result.configured)).catch(() => {
    document.getElementById('api-code-status').textContent = 'Could not load API settings.';
  });
  chrome.storage.sync.get(values, function (result) {
    values.forEach(function (val) {
      var input = document.getElementById(val);
      if (result[val] !== null && result[val] !== undefined) {
        input.value = result[val];
      } else {
        input.value = defaults[val];
      }
    });
    updateOpacityValue(result['opacity'] ? result['opacity'] : defaults['opacity'])
  });

  chrome.storage.sync.get(filters, function (result) {
    updateDateValue('dateFrom', result['dateFrom'] ? result['dateFrom'] : defaults['dateFrom'])
    updateDateValue('dateTo', result['dateTo'] ? result['dateTo'] : defaults['dateTo'])
  });

  chrome.storage.sync.get(types, function (result) {
    types.forEach(function (type) {
      var tileInput = document.getElementById(type);
      if (result[type] !== null && result[type] !== undefined) {
        tileInput.checked = result[type];
      } else {
        tileInput.checked = defaults[type];
      }
    });
    updateCluster(('maxCluster' in result) ? result['maxCluster'] : defaults['maxCluster']);
    disableItems();
  });

  chrome.storage.sync.get('squareCorners', function (result) {
    if (result !== null && result !== undefined) {
      squareCorners = result.squareCorners || {};
      updateSquareCorners(squareCorners)
    }
  });
}

// Listen for storage changes, if we get a new square we want to update
// the UI. This will happen when we change the filtering and the square
// changes.
chrome.storage.onChanged.addListener(function (changes, namespace) {
  if (namespace === 'sync' && changes.squareCorners) {
    squareCorners = changes.squareCorners.newValue || {};
    updateSquareCorners(squareCorners);
  }
});

var updateSquareCorners = function(squareCorners) {
  document.getElementById('newSquare').textContent = '';
  document.getElementById('currentSquare').textContent = '';
  if (squareCorners && squareCorners.hasOwnProperty('new')) {
    x1 = squareCorners.new.x1;
    y1 = squareCorners.new.y1;
    x2 = squareCorners.new.x2;
    y2 = squareCorners.new.y2;
    var newValue = (x2 - x1 + 1) + " x " + (y2 - y1 + 1);
    document.getElementById('newSquare').textContent = newValue;
  }
  if (squareCorners && squareCorners.hasOwnProperty('cur')) {
    x1 = squareCorners.cur.x1;
    y1 = squareCorners.cur.y1;
    x2 = squareCorners.cur.x2;
    y2 = squareCorners.cur.y2;
    var currentValue = (x2 - x1 + 1) + " x " + (y2 - y1 + 1);
    document.getElementById('currentSquare').textContent = currentValue;
  }
}
