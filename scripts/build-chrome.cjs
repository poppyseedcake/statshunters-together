const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const output = path.join(root, 'web-ext-artifacts', 'chrome-unpacked');
const {
  background,
  browser_action: action,
  browser_specific_settings: _firefoxSettings,
  content_scripts: loaders,
  permissions,
  web_accessible_resources: _firefoxPageResources,
  ...sharedManifest
} = require('../manifest.json');

const serviceWorker = 'serviceWorker.js';
const routeOverlay = 'statshuntersRouteOverlay.js';
const manifest = {
  ...sharedManifest,
  manifest_version: 3,
  minimum_chrome_version: '148',
  action,
  background: {service_worker: serviceWorker},
  permissions: [...permissions.filter(permission => !permission.includes('://')), 'unlimitedStorage'],
  host_permissions: permissions.filter(permission => permission.includes('://')),
  content_scripts: loaders.flatMap(loader => [
    {...loader, js: [routeOverlay], world: 'MAIN'},
    loader,
  ]),
};

const files = [
  'LICENSE', 'assets', 'options.html', 'options.js', 'sharedProfileOptions.js',
  ...background.scripts, ...loaders.flatMap(loader => loader.js), routeOverlay,
];
fs.rmSync(output, {recursive: true, force: true});
fs.mkdirSync(output, {recursive: true});
for (const file of files) fs.cpSync(path.join(root, file), path.join(output, file), {recursive: true});
fs.writeFileSync(path.join(output, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
const imports = background.scripts.map(file => JSON.stringify(file)).join(', ');
fs.writeFileSync(path.join(output, serviceWorker), `importScripts(${imports});\n`);
console.log(`Load the unpacked extension from ${output}`);
