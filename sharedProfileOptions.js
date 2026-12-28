const sharedForm = document.getElementById('shared-profile');
const sharedName = document.getElementById('shared-name');
const sharedLink = document.getElementById('shared-link');
const sharedStatus = document.getElementById('shared-status');
const sharedList = document.getElementById('shared-list');
const friendsContent = document.getElementById('friends-content');
const addFriend = document.getElementById('add-friend');
const addFriendToggle = document.getElementById('add-friend-toggle');
const mapMode = document.getElementById('map-mode');
const sharedViewToggle = document.getElementById('shared-view-toggle');
const sharedViewControls = document.getElementById('shared-view-controls');
const ownProfileRow = document.getElementById('own-profile-row');
const colorPresets = [
  ['Blue', '#1558D6'], ['Green', '#00835A'], ['Purple', '#8A3EB4'],
  ['Orange', '#C94B0A'], ['Teal', '#00798A'], ['Pink', '#B92C74'],
];
let currentMode = 'individual';
let currentView = {enabled: false, ownEnabled: true, ownColor: '#C94B0A'};
let profiles = [];
let ownStats;
let ownStatsRequest = 0;

function profileLabel(id, name, enabled, change, updatedAt) {
  const label = document.createElement('label');
  label.className = 'profile-label';
  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.id = id;
  checkbox.checked = enabled;
  checkbox.addEventListener('change', () => change(checkbox.checked));
  if (Number.isFinite(updatedAt)) {
    const updated = new Date(updatedAt).toLocaleString('pl-PL', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    });
    label.dataset.refreshed = `Last refreshed: ${updated}`;
    checkbox.setAttribute('aria-description', label.dataset.refreshed);
  }
  const text = document.createElement('span');
  text.className = 'profile-name';
  text.textContent = name;
  text.addEventListener('pointerenter', () => {
    text.toggleAttribute('data-expanded', text.scrollWidth > text.clientWidth);
  });
  text.addEventListener('pointerleave', () => text.removeAttribute('data-expanded'));
  label.append(checkbox, text);
  return label;
}

function renderProfileStats(stats, {count, maxSquare} = {}) {
  const square = maxSquare == null ? '—' : `${maxSquare}x${maxSquare}`;
  stats.textContent = `Tiles: ${count ?? '—'}, ${square}`;
}

async function loadOwnStats(force = false) {
  const request = ++ownStatsRequest;
  ownStats = undefined;
  ownProfileRow.querySelector('.profile-stats')?.replaceChildren('Loading tiles…');
  try {
    const stats = await browser.runtime.sendMessage({ownAccount: 'tile-stats', force});
    if (request === ownStatsRequest) ownStats = stats;
  } catch {
    if (request === ownStatsRequest) ownStats = null;
  }
  if (request === ownStatsRequest) {
    const stats = ownProfileRow.querySelector('.profile-stats');
    if (stats) renderProfileStats(stats, ownStats ?? undefined);
  }
}

function renderSharedView() {
  sharedViewToggle.checked = currentView.enabled;
  sharedViewControls.hidden = !currentView.enabled;
  const label = profileLabel('own-profile-enabled', 'You', currentView.ownEnabled,
    enabled => updateSharedView('own-visibility', {enabled}));
  renderColorRow(ownProfileRow, label, ownStats, 'own-color', 'your tiles', currentView.ownColor,
    color => updateSharedView('own-color', {color}));
  if (ownStats === undefined) ownProfileRow.querySelector('.profile-stats').textContent = 'Loading tiles…';
}

function renderMapMode() {
  for (const option of mapMode.elements) option.checked = option.value === currentMode;
}

function showSharedStatus(message, isError = false) {
  sharedStatus.hidden = !message;
  sharedStatus.textContent = message;
  sharedStatus.toggleAttribute('data-error', isError);
}

function hexToHsv(hex, fallbackHue) {
  const [red, green, blue] = hex.match(/../g).map(channel => parseInt(channel, 16) / 255);
  const value = Math.max(red, green, blue);
  const delta = value - Math.min(red, green, blue);
  let hue = fallbackHue;
  if (delta) {
    if (value === red) hue = (green - blue) / delta;
    else if (value === green) hue = (blue - red) / delta + 2;
    else hue = (red - green) / delta + 4;
    hue = (hue * 60 + 360) % 360;
  }
  return {hue, saturation: value ? delta / value : 0, value};
}

function hsvToHex({hue, saturation, value}) {
  const chroma = value * saturation;
  const channel = offset => {
    const k = (offset + hue / 60) % 6;
    const level = value - chroma * Math.max(0, Math.min(k, 4 - k, 1));
    return Math.round(level * 255).toString(16).padStart(2, '0');
  };
  return `#${channel(5)}${channel(3)}${channel(1)}`;
}

function createColorPicker(input, preview) {
  let color = hexToHsv(input.value.slice(1), 0);
  const plane = document.createElement('button');
  plane.type = 'button';
  plane.className = 'color-plane';
  plane.setAttribute('aria-label', 'Saturation and brightness');
  plane.setAttribute('aria-description', 'Use left and right for saturation, up and down for brightness.');
  const point = document.createElement('span');
  point.className = 'color-point';
  plane.append(point);
  const hueLabel = document.createElement('label');
  hueLabel.className = 'color-hue';
  const hue = document.createElement('input');
  hue.type = 'range';
  hue.min = '0';
  hue.max = '360';
  hueLabel.append('Hue', hue);

  function drawPicker() {
    hue.value = Math.round(color.hue);
    plane.style.setProperty('--picker-hue', `hsl(${color.hue}, 100%, 50%)`);
    point.style.left = `${color.saturation * 100}%`;
    point.style.top = `${(1 - color.value) * 100}%`;
    preview.style.backgroundColor = hsvToHex(color);
  }
  function selectColor() {
    input.value = hsvToHex(color);
    drawPicker();
  }
  const clamp = number => Math.max(0, Math.min(1, number));
  function selectPoint(event) {
    const box = plane.getBoundingClientRect();
    color.saturation = clamp((event.clientX - box.left) / box.width);
    color.value = 1 - clamp((event.clientY - box.top) / box.height);
    selectColor();
  }
  plane.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    plane.setPointerCapture(event.pointerId);
    selectPoint(event);
  });
  plane.addEventListener('pointermove', event => {
    if (plane.hasPointerCapture(event.pointerId)) selectPoint(event);
  });
  const arrows = {
    ArrowLeft: ['saturation', -1], ArrowRight: ['saturation', 1],
    ArrowDown: ['value', -1], ArrowUp: ['value', 1],
  };
  plane.addEventListener('keydown', event => {
    const adjustment = arrows[event.key];
    if (!adjustment) return;
    event.preventDefault();
    const [channel, direction] = adjustment;
    color[channel] = clamp(color[channel] + direction * (event.shiftKey ? 0.1 : 0.01));
    selectColor();
  });
  hue.addEventListener('input', () => {
    color.hue = Number(hue.value);
    selectColor();
  });
  input.addEventListener('input', () => {
    if (!input.validity.valid) return;
    color = hexToHsv(input.value.replace(/^#/, ''), color.hue);
    drawPicker();
  });
  drawPicker();
  return [plane, hueLabel];
}

function renderColorRow(row, label, stats, id, name, value, applyColor) {
  const heading = document.createElement('div');
  heading.className = 'profile-row';
  const opener = document.createElement('button');
  opener.type = 'button';
  opener.id = id;
  opener.className = 'profile-color';
  opener.style.backgroundColor = value;
  opener.setAttribute('aria-label', `Change color for ${name}`);
  opener.title = `Change color for ${name}`;
  opener.setAttribute('aria-expanded', 'false');
  opener.setAttribute('aria-controls', `${id}-editor`);
  const metrics = document.createElement('div');
  metrics.className = 'profile-stats';
  renderProfileStats(metrics, stats ?? undefined);
  heading.append(label, metrics, opener);

  const editor = document.createElement('form');
  editor.id = `${id}-editor`;
  editor.className = 'profile-color-editor';
  editor.hidden = true;
  const presets = document.createElement('div');
  presets.className = 'color-presets';
  const custom = document.createElement('label');
  custom.className = 'color-custom';
  custom.append('Hex');
  const input = document.createElement('input');
  input.type = 'text';
  input.required = true;
  input.maxLength = 7;
  input.pattern = '#?[0-9a-fA-F]{6}';
  input.title = 'Enter a six-digit hex color';
  input.value = value;
  input.spellcheck = false;
  const apply = document.createElement('input');
  apply.type = 'submit';
  apply.value = 'Apply';
  custom.append(input);
  const customRow = document.createElement('div');
  customRow.className = 'color-custom color-custom-row';
  const preview = document.createElement('span');
  preview.className = 'color-preview';
  preview.setAttribute('aria-hidden', 'true');
  customRow.append(preview, custom, apply);

  function setOpen(open) {
    editor.hidden = !open;
    opener.setAttribute('aria-expanded', String(open));
  }
  function commit(color) {
    setOpen(false);
    opener.focus();
    applyColor(color);
  }
  for (const [label, color] of colorPresets) {
    const swatch = document.createElement('button');
    swatch.type = 'button';
    swatch.className = 'profile-color';
    swatch.style.backgroundColor = color;
    swatch.setAttribute('aria-label', label);
    swatch.title = label;
    swatch.addEventListener('click', () => commit(color));
    presets.append(swatch);
  }
  opener.addEventListener('click', () => setOpen(editor.hidden));
  editor.addEventListener('submit', event => {
    event.preventDefault();
    commit(`#${input.value.replace(/^#/, '')}`);
  });
  editor.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      setOpen(false);
      opener.focus();
    }
  });
  editor.append(presets, ...createColorPicker(input, preview), customRow);
  row.replaceChildren(heading, editor);
}

function renderSharedProfiles() {
  sharedList.replaceChildren(ownProfileRow, ...profiles.map(profile => {
    const row = document.createElement('li');
    const label = profileLabel(`profile-${profile.id}`, profile.name, profile.enabled,
      enabled => runSharedAction('toggle', {id: profile.id, enabled}), profile.updatedAt);
    renderColorRow(row, label, profile, `color-${profile.id}`, profile.name, profile.color,
      color => runSharedAction('color', {id: profile.id, color}));

    const actions = document.createElement('div');
    actions.className = 'profile-actions';
    const icons = {
      Refresh: 'M20 5v5h-5 M20 10a8 8 0 1 0 .1 4',
      Remove: 'M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13 M10 10v7 M14 10v7',
    };
    for (const [title, path] of Object.entries(icons)) {
      const action = title.toLowerCase();
      const button = document.createElement('button');
      button.type = 'button';
      button.id = `${action}-${profile.id}`;
      button.setAttribute('aria-label', `${title} ${profile.name}`);
      button.title = button.getAttribute('aria-label');
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('aria-hidden', 'true');
      const line = document.createElementNS(svg.namespaceURI, 'path');
      line.setAttribute('d', path);
      line.setAttribute('fill', 'none');
      line.setAttribute('stroke', 'currentColor');
      line.setAttribute('stroke-width', '2');
      line.setAttribute('stroke-linecap', 'round');
      line.setAttribute('stroke-linejoin', 'round');
      svg.append(line);
      button.append(svg);
      button.addEventListener('click', () => runSharedAction(action, {id: profile.id}));
      actions.append(button);
    }
    row.querySelector('.profile-color').before(actions);
    return row;
  }));
}

function renderRouteSummary(summary) {
  const section = document.getElementById('route-summary');
  section.hidden = !summary;
  if (!summary) return;
  document.getElementById('route-total').textContent = `${summary.total.toLocaleString()} tiles crossed`;
  const visibleProfiles = currentView.enabled ? profiles.filter(profile => profile.enabled) : [];
  const names = new Map(visibleProfiles.map(profile => [profile.id, profile.name]));
  const results = summary.profiles.filter(item => names.has(item.id)).map(item => ({
    name: names.get(item.id), count: item.count,
  }));
  if (!currentView.enabled || currentView.ownEnabled) results.unshift({name: 'You', count: summary.own});
  document.getElementById('route-counts').replaceChildren(...results.map(({name, count}) => {
    const row = document.createElement('li');
    const value = document.createElement('strong');
    value.textContent = count == null ? 'No data' : count.toLocaleString();
    row.append(name, value);
    return row;
  }));
}

async function loadRouteSummary() {
  try {
    const [tab] = await browser.tabs.query({active: true, currentWindow: true});
    renderRouteSummary(tab ? await browser.tabs.sendMessage(tab.id, {key: 'routeSummary'}) : null);
  } catch {
    renderRouteSummary(null);
  }
}

async function runSharedAction(action, details = {}) {
  const controls = [...friendsContent.querySelectorAll('input:not([name="map-mode"], #shared-view-toggle), button')].filter(control => !ownProfileRow.contains(control));
  const focused = document.activeElement?.id;
  controls.forEach(control => { control.disabled = true; });
  if (action === 'add' || action === 'refresh') showSharedStatus('Loading shared tiles…');
  try {
    const result = await browser.runtime.sendMessage({sharedProfile: action, ...details});
    if (result.error) {
      renderSharedProfiles();
      showSharedStatus(result.error, true);
      return;
    }
    if (action === 'add') {
      sharedName.value = sharedLink.value = '';
      addFriend.open = false;
    }
    profiles = result.profiles;
    if (action === 'status') {
      currentMode = result.mode;
      currentView = result.view;
      renderMapMode();
      renderSharedView();
      if (currentView.enabled) loadOwnStats();
    }
    renderSharedProfiles();
    showSharedStatus('');
  } catch {
    showSharedStatus('Could not access the shared profiles. Try again.', true);
  } finally {
    controls.forEach(control => { control.disabled = false; });
    if (action === 'status') mapMode.disabled = sharedViewToggle.disabled = false;
    if (focused && action !== 'status') {
      const targetId = action === 'refresh' ? `profile-${details.id}` : focused;
      const target = action === 'add' && !addFriend.open ? addFriendToggle : document.getElementById(targetId);
      (target || addFriendToggle).focus();
    }
    loadRouteSummary();
  }
}

sharedForm.addEventListener('submit', event => {
  event.preventDefault();
  runSharedAction('add', {name: sharedName.value, link: sharedLink.value.trim()});
});
mapMode.addEventListener('change', async event => {
  const option = event.target;
  mapMode.disabled = true;
  try {
    const result = await browser.runtime.sendMessage({sharedProfile: 'mode', mode: option.value});
    if (result.error) {
      showSharedStatus(result.error, true);
    } else {
      currentMode = result.mode;
    }
  } catch {
    showSharedStatus('Could not update the map mode. Try again.', true);
  } finally {
    renderMapMode();
    mapMode.disabled = false;
    mapMode.querySelector(':checked')?.focus();
  }
});

async function updateSharedView(action, details) {
  const focused = document.activeElement?.id;
  sharedViewToggle.disabled = true;
  ownProfileRow.querySelectorAll('button, input').forEach(control => { control.disabled = true; });
  try {
    const result = await browser.runtime.sendMessage({sharedProfile: action, ...details});
    if (result.error) {
      showSharedStatus(result.error, true);
    } else {
      currentView = result.view;
      if (action === 'visibility' && currentView.enabled) loadOwnStats();
      showSharedStatus('');
    }
  } catch {
    showSharedStatus('Could not update the shared view. Try again.', true);
  } finally {
    renderSharedView();
    sharedViewToggle.disabled = false;
    if (focused) document.getElementById(focused)?.focus();
    loadRouteSummary();
  }
}

sharedViewToggle.addEventListener('change', () => updateSharedView('visibility', {enabled: sharedViewToggle.checked}));
document.getElementById('reload-cache').addEventListener('click', () => loadOwnStats(true));
browser.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.ownAccount && currentView.enabled) loadOwnStats();
});
runSharedAction('status');

for (const id of ['about-section', 'friends-section', 'route-summary']) {
  const section = document.getElementById(id);
  const key = `popup-open-${id}`;
  const open = localStorage.getItem(key);
  if (open !== null) section.open = open === 'true';
  const remember = state => localStorage.setItem(key, String(state));
  // The native toggle event can still be queued when the popup closes.
  section.querySelector('summary').addEventListener('click', () => remember(!section.open));
  section.addEventListener('toggle', () => remember(section.open));
}
