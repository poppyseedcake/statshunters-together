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
const ownColor = document.getElementById('own-color');
const modeHints = {
  individual: 'Inset colors show where profiles overlap.',
  'missing-all': 'Amber: no selected profile has visited these tiles.',
  'missing-any': 'Pink: at least one selected profile is missing these tiles.',
  'visited-all': 'Green: every selected profile has visited these tiles.',
};
let currentMode = 'individual';
let currentView = {enabled: false, ownColor: ownColor.value};
let profiles = [];

function renderSharedView() {
  sharedViewToggle.checked = currentView.enabled;
  sharedViewControls.hidden = !currentView.enabled;
  ownColor.value = currentView.ownColor;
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
    const color = document.createElement('input');
    color.type = 'color';
    color.className = 'profile-color';
    color.id = `color-${profile.id}`;
    color.value = profile.color;
    color.setAttribute('aria-label', `Map color for ${profile.name}`);
    color.title = `Map color for ${profile.name}`;
    color.addEventListener('change', () => runSharedAction('color', {id: profile.id, color: color.value}));
    const heading = document.createElement('div');
    heading.className = 'profile-row';
    heading.append(label, color);

    const details = document.createElement('p');
    details.className = 'profile-details';
    const count = profile.count === 1 ? '1 tile' : `${profile.count.toLocaleString()} tiles`;
    const updated = new Date(profile.updatedAt).toLocaleString(undefined, {dateStyle: 'short', timeStyle: 'short'});
    details.textContent = `${count} · Updated ${updated}`;
    row.append(heading, details);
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
  const controls = [...friendsContent.querySelectorAll('input:not([name="map-mode"], #shared-view-toggle, #own-color)')];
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
  sharedViewToggle.disabled = ownColor.disabled = true;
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
    sharedViewToggle.disabled = ownColor.disabled = false;
    if (action === 'visibility') sharedViewToggle.focus();
    loadRouteSummary();
  }
}

sharedViewToggle.addEventListener('change', () => updateSharedView('visibility', {enabled: sharedViewToggle.checked}));
ownColor.addEventListener('change', () => updateSharedView('own-color', {color: ownColor.value}));
runSharedAction('status');
