// Run from the frontend root with node tests/navigation.cjs.
const assert = require('node:assert/strict');
const load = require('./load_source.cjs');
const navigation = load('store/navigation.js');
const { parseNavigation, loadNavigation, BUILTIN_SURFACES } = navigation;
const Options = load('store/options.js', { 'store/config/MenuData': [] }).default;
const Registry = load('plugin/PluginRegistryStore.js', {
  './WorkspaceLayout': load('plugin/WorkspaceLayout.js'), './url': {},
}).default;

global.OFFLINE_PLAYBACK = false;
global.localStorage = { getItem() { return null; } };
global.PARAMETERS = { options: Object.fromEntries(Object.values(BUILTIN_SURFACES)
  .map((key) => [key, { default: key === 'showTasks' }])) };
const navigate = (_, __, path) => { window.location = new URL(path, 'https://example.org/'); };
global.window = { history: { replaceState: navigate, pushState: navigate } };
const config = {
  builtin: { tasks: 'HIDDEN', route: 'DISABLED', modules: 'VISIBLE', recorder: 'DISABLED' },
  plugin: [{
    id: 'example.tools',
    app: [{ id: 'manage', visibility: 'DISABLED' }, { id: 'help', visibility: 'HIDDEN' }],
    workspace: [{ id: 'manage' }, { id: 'edit', visibility: 'HIDDEN' }],
    panel: [{ id: 'log', visibility: 'DISABLED' }, { id: 'status', visibility: 'HIDDEN' }],
  }],
};

async function run() {
  const policy = parseNavigation(config);
  assert(Object.isFrozen(policy));
  assert.equal(policy['example.tools/workspaces/manage'], 'visible');
  for (const malformed of [null, [], 'bad', { builtin: { layers: 'TYPO' } }, { plugin: {} }]) {
    assert.throws(() => parseNavigation(malformed));
  }
  global.fetch = async () => ({ status: 404 });
  assert.deepEqual(Object.keys(await loadNavigation()), []);
  global.fetch = async () => ({ status: 500 });
  await assert.rejects(loadNavigation(), /500/);
  global.fetch = async (url) => {
    assert.equal(url, '/api/navigation');
    return { status: 200, ok: true, json: async () => config };
  };
  assert.deepEqual(await loadNavigation(), policy);

  const options = new Options();
  assert.equal(options.showTasks, true);
  options.configureNavigation(policy);
  assert.equal(options.showTasks, false);
  options.toggle('showTasks');
  assert.equal(options.showTasks, true);
  options.toggle('showRouteEditingBar');
  assert.equal(options.showRouteEditingBar, false);
  assert.equal(options.showTasks, true);
  options.resetOptions();
  assert.equal(options.showTasks, false);
  assert(options.isPageVisible('showModuleController') && options.isPageVisible('showPOI'));

  const store = {
    options,
    dimension: { update() {}, enableMonitor() {}, disableMonitor() {} },
    closeBuiltinSurfaces() {},
    setOptionStatus(name, value) { if (options[name] !== value) options.toggle(name); },
  };
  const registry = new Registry(store);
  store.pluginRegistry = registry;
  const id = 'example.tools';
  registry.plugins = [{ id, state: 'READY', contributions: {
    apps: [{ id: 'manage', route: '/apps/manage' }, { id: 'help', route: '/apps/help' }],
    workspaces: [{ id: 'manage', route: '/workspace/manage' }, { id: 'edit', route: '/workspace/edit' }],
    panels: [{ id: 'log' }, { id: 'status' }],
  } }, { id: 'example.down', state: 'STARTING', contributions: {
    apps: [{ id: 'app', requiresBackend: true, availabilityPolicy: 'disable-when-unavailable' }],
  } }];
  const { getPluginHostContext } = load('plugin/HostSdkFactory.js', {
    store, 'store/navigation': navigation, 'store/websocket': {}, './PluginGateway': {},
    './InteractionManager': {}, './SceneFacade': class {}, './url': {},
  });
  const host = getPluginHostContext({ id });
  assert.deepEqual(registry.navigationItems.map((item) => item.key),
    ['example.tools/workspaces/manage', 'example.down/apps/app']);
  assert.equal(registry.navigationItems[1].disabled, true);
  navigate(null, null, '/apps/manage');
  registry.restoreRoute();
  assert.equal(window.location.pathname, '/');
  assert.equal(registry.activeSurface, null);
  navigate(null, null, '/workspace/edit?draft=1');
  registry.restoreRoute();
  const active = registry.activeSurface;
  assert.equal(active.id, 'edit');
  let leaveCalls = 0;
  registry.setActiveExtension({ canLeave() { leaveCalls += 1; return true; } }, []);
  assert.equal(await host.navigation.openBuiltin('route'), false);
  assert.equal(await host.navigation.openApp(id, 'manage'), false);
  assert.equal(await host.navigation.openApp('example.down', 'app'), false);
  assert.equal(host.panels.open('status'), true);
  assert.equal(host.panels.open('log'), false);
  assert.equal(registry.activePanel.id, 'status');
  navigate(null, null, '/apps/manage');
  registry.restoreRoute();
  assert.equal(window.location.search, '?draft=1');
  assert.equal(registry.activeSurface, active);
  assert.equal(leaveCalls, 0);
  assert.equal(await host.navigation.openApp(id, 'help'), true);
  assert.equal(leaveCalls, 1);
  assert.equal(await host.navigation.openWorkspace(id, 'edit'), true);
  assert.equal(await host.navigation.openBuiltin('tasks'), true);
  assert.equal(options.showTasks, true);
  assert.equal(registry.activeSurface, null);
  console.log('PASS: navigation configuration, defaults, URL restoration, availability and SDK guards');
}
run().catch((error) => { console.error(error); process.exitCode = 1; });
