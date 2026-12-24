export const BUILTIN_SURFACES = Object.freeze({
  tasks: 'showTasks',
  modules: 'showModuleController',
  layers: 'showMenu',
  route: 'showRouteEditingBar',
  recorder: 'showDataRecorder',
  poi: 'showPOI',
});

function mode(value = 'VISIBLE') {
  if (!['VISIBLE', 'HIDDEN', 'DISABLED'].includes(value)) {
    throw new Error(`Unknown navigation visibility: ${value}`);
  }
  return value.toLowerCase();
}

// The server validates NavigationConfig. Translate its ProtoJSON field names
// into native option names and the registry's existing contribution keys.
export function parseNavigation(config) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    throw new Error('Invalid navigation response');
  }
  const policy = Object.create(null);
  Object.entries(config.builtin || {}).forEach(([id, value]) => {
    if (Object.prototype.hasOwnProperty.call(BUILTIN_SURFACES, id)) {
      policy[BUILTIN_SURFACES[id]] = mode(value);
    }
  });
  (config.plugin || []).forEach((plugin) => {
    ['app', 'workspace', 'panel'].forEach((kind) => {
      (plugin[kind] || []).forEach((page) => {
        policy[`${plugin.id}/${kind}s/${page.id}`] = mode(page.visibility);
      });
    });
  });
  return Object.freeze(policy);
}

export async function loadNavigation() {
  const response = await fetch('/api/navigation', { cache: 'no-store' });
  // Hosts predating the navigation endpoint retain their original defaults.
  if (response.status === 404) return parseNavigation({});
  if (!response.ok) throw new Error(`Navigation endpoint returned HTTP ${response.status}`);
  return parseNavigation(await response.json());
}
