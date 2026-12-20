const {createHash} = require('node:crypto');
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
  action: {...action, default_icon: sharedManifest.icons},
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
// Give Chrome a new icon URL whenever the artwork changes.
for (const [size, file] of Object.entries(manifest.icons)) {
  const source = path.join(output, file);
  const hash = createHash('sha256').update(fs.readFileSync(source)).digest('hex').slice(0, 12);
  const target = `assets/icons/icon-${size}-${hash}.png`;
  fs.renameSync(source, path.join(output, target));
  manifest.icons[size] = target;
}
fs.writeFileSync(path.join(output, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
const imports = background.scripts.map(file => JSON.stringify(file)).join(', ');
fs.writeFileSync(path.join(output, serviceWorker), `importScripts(${imports});\n`);
console.log(`Load the unpacked extension from ${output}`);
