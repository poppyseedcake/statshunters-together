const sharedForm = document.getElementById('shared-profile');
const sharedLink = document.getElementById('shared-link');
const sharedStatus = document.getElementById('shared-status');
const sharedSave = document.getElementById('shared-save');
const sharedRefresh = document.getElementById('shared-refresh');
const sharedRemove = document.getElementById('shared-remove');

function showSharedStatus(message, isError = false) {
  sharedStatus.hidden = !message;
  sharedStatus.textContent = message;
  sharedStatus.toggleAttribute('data-error', isError);
}

async function runSharedAction(action) {
  const controls = [sharedLink, sharedSave, sharedRefresh, sharedRemove];
  controls.forEach(control => { control.disabled = true; });
  if (action === 'save' || action === 'refresh') showSharedStatus('Loading shared tiles…');
  try {
    const result = await browser.runtime.sendMessage({sharedProfile: action, link: sharedLink.value.trim()});
    if (result.error) {
      showSharedStatus(result.error, true);
      return;
    }
    if (action === 'save') sharedLink.value = '';
    sharedRefresh.hidden = !result.configured;
    sharedRemove.hidden = !result.configured;
    sharedSave.value = result.configured ? 'Replace link' : 'Load blue tiles';
    if (result.configured) {
      const count = result.count === 1 ? '1 tile' : `${result.count.toLocaleString()} tiles`;
      showSharedStatus(`${count} · Updated ${new Date(result.updatedAt).toLocaleString()}`);
    } else {
      showSharedStatus('');
    }
  } catch {
    showSharedStatus('Could not access the shared profile. Try again.', true);
  } finally {
    controls.forEach(control => { control.disabled = false; });
  }
}

sharedForm.addEventListener('submit', event => {
  event.preventDefault();
  runSharedAction('save');
});
sharedRefresh.addEventListener('click', () => runSharedAction('refresh'));
sharedRemove.addEventListener('click', () => runSharedAction('remove'));
runSharedAction('status');
