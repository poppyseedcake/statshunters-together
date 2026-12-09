const sharedForm = document.getElementById('shared-profile');
const sharedName = document.getElementById('shared-name');
const sharedLink = document.getElementById('shared-link');
const sharedStatus = document.getElementById('shared-status');
const sharedList = document.getElementById('shared-list');
let profiles = [];

function showSharedStatus(message, isError = false) {
  sharedStatus.hidden = !message;
  sharedStatus.textContent = message;
  sharedStatus.toggleAttribute('data-error', isError);
}

function renderSharedProfiles() {
  sharedList.replaceChildren(...profiles.map(profile => {
    const row = document.createElement('li');
    const label = document.createElement('label');
    label.className = 'profile-label';
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = profile.enabled;
    checkbox.id = `profile-${profile.id}`;
    checkbox.addEventListener('change', () => runSharedAction('toggle', {id: profile.id, enabled: checkbox.checked}));
    const color = document.createElement('span');
    color.className = 'profile-color';
    color.style.backgroundColor = profile.color;
    label.append(checkbox, color, profile.name);

    const details = document.createElement('p');
    details.className = 'profile-details';
    const count = profile.count === 1 ? '1 tile' : `${profile.count.toLocaleString()} tiles`;
    details.textContent = `${count} · Updated ${new Date(profile.updatedAt).toLocaleString()}`;
    row.append(label, details);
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
  const names = new Map(profiles.filter(profile => profile.enabled).map(profile => [profile.id, profile.name]));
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
  const controls = [...sharedForm.querySelectorAll('input')];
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
    if (action === 'add') sharedName.value = sharedLink.value = '';
    profiles = result.profiles;
    renderSharedProfiles();
    showSharedStatus('');
  } catch {
    showSharedStatus('Could not access the shared profiles. Try again.', true);
  } finally {
    controls.forEach(control => { control.disabled = false; });
    if (focused && action !== 'status') (document.getElementById(focused) || sharedLink).focus();
    loadRouteSummary();
  }
}

sharedForm.addEventListener('submit', event => {
  event.preventDefault();
  runSharedAction('add', {name: sharedName.value, link: sharedLink.value.trim()});
});
runSharedAction('status');
