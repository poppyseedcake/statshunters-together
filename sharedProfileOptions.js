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
const modeHints = {
  individual: 'Inset colors show where profiles overlap.',
  'missing-all': 'Amber: no selected profile has visited these tiles.',
  'missing-any': 'Pink: at least one selected profile is missing these tiles.',
  'visited-all': 'Green: every selected profile has visited these tiles.',
};
let currentMode = 'individual';
let currentView = {enabled: false, ownColor: '#C94B0A'};
let profiles = [];

function renderSharedView() {
  sharedViewToggle.checked = currentView.enabled;
  sharedViewControls.hidden = !currentView.enabled;
  const label = document.createElement('span');
  label.className = 'profile-label';
  label.textContent = 'You';
  renderColorRow(ownProfileRow, label, 'own-color', 'your tiles', currentView.ownColor,
    color => updateSharedView('own-color', {color}));
}

function renderMapMode() {
  for (const option of mapMode.elements) option.checked = option.value === currentMode;
  document.getElementById('map-mode-hint').textContent = modeHints[currentMode] +
    (currentMode.startsWith('missing-') ? ' Zoom in to compare the visible map.' : '');
}

function showSharedStatus(message, isError = false) {
  sharedStatus.hidden = !message;
  sharedStatus.textContent = message;
  sharedStatus.toggleAttribute('data-error', isError);
}

function renderColorRow(row, label, id, name, value, applyColor) {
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
  heading.append(label, opener);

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
  customRow.className = 'color-custom';
  customRow.append(custom, apply);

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
  editor.append(presets, customRow);
  row.replaceChildren(heading, editor);
}

function renderSharedProfiles() {
  sharedList.replaceChildren(ownProfileRow, ...profiles.map(profile => {
    const row = document.createElement('li');
    const label = document.createElement('label');
    label.className = 'profile-label';
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = profile.enabled;
    checkbox.id = `profile-${profile.id}`;
    checkbox.addEventListener('change', () => runSharedAction('toggle', {id: profile.id, enabled: checkbox.checked}));
    label.append(checkbox, profile.name);
    renderColorRow(row, label, `color-${profile.id}`, profile.name, profile.color,
      color => runSharedAction('color', {id: profile.id, color}));

    const details = document.createElement('p');
    details.className = 'profile-details';
    const count = profile.count === 1 ? '1 tile' : `${profile.count.toLocaleString()} tiles`;
    const updated = new Date(profile.updatedAt).toLocaleString(undefined, {dateStyle: 'short', timeStyle: 'short'});
    details.textContent = `${count} · Updated ${updated}`;
    row.append(details);
    for (const [action, title] of [['refresh', 'Refresh'], ['remove', 'Remove']]) {
      const button = document.createElement('input');
      button.type = 'button';
      button.id = `${action}-${profile.id}`;
      button.value = title;
      button.setAttribute('aria-label', `${title} ${profile.name}`);
      button.addEventListener('click', () => runSharedAction(action, {id: profile.id}));
      row.append(button, ' ');
    }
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
  const results = [{name: 'You', count: summary.own}, ...summary.profiles.filter(item => names.has(item.id)).map(item => ({
    name: names.get(item.id), count: item.count,
  }))];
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
    }
    renderSharedProfiles();
    showSharedStatus('');
  } catch {
    showSharedStatus('Could not access the shared profiles. Try again.', true);
  } finally {
    controls.forEach(control => { control.disabled = false; });
    if (action === 'status') mapMode.disabled = sharedViewToggle.disabled = false;
    if (focused && action !== 'status') {
      const target = action === 'add' && !addFriend.open ? addFriendToggle : document.getElementById(focused);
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
  const focusedColor = action === 'own-color';
  sharedViewToggle.disabled = true;
  ownProfileRow.querySelectorAll('button, input').forEach(control => { control.disabled = true; });
  try {
    const result = await browser.runtime.sendMessage({sharedProfile: action, ...details});
    if (result.error) {
      showSharedStatus(result.error, true);
    } else {
      currentView = result.view;
      showSharedStatus('');
    }
  } catch {
    showSharedStatus('Could not update the shared view. Try again.', true);
  } finally {
    renderSharedView();
    sharedViewToggle.disabled = false;
    if (focusedColor) document.getElementById('own-color').focus();
    if (action === 'visibility') sharedViewToggle.focus();
    loadRouteSummary();
  }
}

sharedViewToggle.addEventListener('change', () => updateSharedView('visibility', {enabled: sharedViewToggle.checked}));
runSharedAction('status');
