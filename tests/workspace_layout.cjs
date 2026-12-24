// Run from the frontend root with node tests/workspace_layout.cjs.
const assert = require('node:assert/strict');
const load = require('./load_source.cjs');

global.OFFLINE_PLAYBACK = false;
global.window = { innerWidth: 1920, innerHeight: 1064, location: { href: '/' } };
const { default: Dimension, MAP_SIZE } = load('store/dimension.js', {
  'styles/main.scss': {
    HEADER_HEIGHT_SMALL: 56, HEADER_HEIGHT_LARGE: 64,
    SIDE_BAR_WIDTH_SMALL: 68, SIDE_BAR_WIDTH_LARGE: 78, MIN_MAIN_VIEW_WIDTH: 600,
  },
  'styles/playback-controls.scss': {},
  'store/options': { MONITOR_MENU: {} },
});
const Registry = load('plugin/PluginRegistryStore.js', {
  './WorkspaceLayout': load('plugin/WorkspaceLayout.js'), './url': {},
}).default;
const options = {
  get showTools() { return this.pluginWorkspaceActive; },
  isPageDisabled() { return false; },
};
const hmi = {};
const camera = { imageAspectRatio: null };
const dimension = new Dimension(hmi, options, camera);
const registry = new Registry({ dimension, options, closeBuiltinSurfaces() {} });
const workspace = { key: 'a/workspaces/test', pluginId: 'a', kind: 'workspaces' };
const history = { fromHistory: true };
const initial = {
  telemetry: 'compact', trafficSignal: false,
  bottomDock: { mode: 'expanded', miniHeight: 48 },
};
const acquire = (value = initial) => registry.acquireLayout('a', workspace.key, registry.activation, value);
const mini = { bottomDock: { mode: 'mini' } };
assert.throws(() => acquire());
registry.openSurface(workspace, history);
assert.throws(() => registry.acquireLayout('b', workspace.key, registry.activation, initial));
assert.throws(() => acquire({ telemetry: 'full' }), TypeError);
const lease = acquire();
assert.throws(() => acquire());
lease.update(mini);
assert.equal(dimension.scene.height, 620, 'loading always uses the expanded dock');
registry.setActiveExtension({}, []);
assert.equal(dimension.scene.height, 952);
assert.equal(dimension.mapHeightScale, 952 / 620);
const snapshot = lease.update({ telemetry: 'full', trafficSignal: true });
assert.equal(snapshot.bottomDock.miniHeight, 48);
assert(Object.isFrozen(snapshot) && Object.isFrozen(snapshot.bottomDock));
for (const patch of [{ rss: false }, { trafficSignal: 1 }, { telemetry: 'hidden' },
  { bottomDock: { extra: true } }, { bottomDock: null }, { bottomDock: { mode: 'closed' } },
  { trafficSignal: false, bottomDock: { miniHeight: NaN } }]) {
  assert.throws(() => lease.update(patch), TypeError);
  assert.equal(lease.update({}), snapshot, 'invalid patch is atomic');
}
for (const [requested, expected] of [[0, 40], [125, 96], [47.8, 48]]) {
  assert.equal(lease.update({ bottomDock: { miniHeight: requested } }).bottomDock.miniHeight, expected);
}
for (let i = 0; i < 20; i += 1) {
  lease.update({ bottomDock: { mode: 'expanded' } });
  assert.equal(dimension.scene.height, 620);
  assert.equal(dimension.mapHeightScale, 1);
  assert.equal(lease.update(mini).telemetry, 'full');
  assert.equal(dimension.scene.height, 952);
}
window.innerWidth = 1280;
window.innerHeight = 720;
dimension.updateMonitorWidth(420);
assert.equal(dimension.scene.height, 616);
assert.equal(dimension.scene.width, 792);
hmi.inTeleopMode = true;
dimension.toggleNavigationSize();
assert.equal(dimension.navigation.size, MAP_SIZE.FULL);
assert.equal(dimension.navigation.width, 396);
assert.equal(dimension.scene.width, 396);
assert.equal(dimension.navigation.height, 616);
options.showCameraView = true;
dimension.update();
assert.equal(dimension.scene.height, 616);
camera.imageAspectRatio = 2;
dimension.update();
assert.equal(dimension.scene.height, 396);
assert.equal(dimension.mapHeightScale, 1);
options.showCameraView = false;
const previous = registry.activation;
registry.openSurface(workspace, history);
const next = acquire();
registry.setActiveExtension({}, []);
next.update(mini);
assert.throws(() => registry.acquireLayout('a', workspace.key, previous, initial));
assert.throws(() => lease.update({}));
lease.release();
registry.setExtensionError(previous, new Error('late failure'));
assert.equal(dimension.scene.height, 616);
registry.setExtensionError(registry.activation, new Error('render failure'));
assert.equal(dimension.workspaceLayout, null);
assert.throws(() => next.update({}));
assert.throws(() => acquire());
registry.openSurface(workspace, history);
registry.setActiveExtension({}, []);
const finalLease = acquire();
finalLease.release();
finalLease.release();
assert.equal(dimension.workspaceLayout, null);
assert.throws(() => finalLease.update({}));
acquire().update(mini);
registry.closeSurface(history);
assert.equal(dimension.workspaceLayout, null);
assert.equal(dimension.scene.height, 664);
console.log('PASS: workspace layout ownership, validation, sizing and recovery');
