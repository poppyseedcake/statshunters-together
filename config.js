var devMode = false;
var statshuntersHost = 'https://www.statshunters.com';

function isDevMode() {
  return devMode;
}

if (isDevMode()) {
  console.log('StatsHunters plugin is running in dev mode!');
  statshuntersHost = 'http://localhost:8000';
}