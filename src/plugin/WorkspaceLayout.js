function checkFields(value, allowed) {
  if (!value || typeof value !== 'object' || Array.isArray(value)
      || Object.keys(value).some((key) => !allowed.includes(key))) {
    throw new TypeError('Invalid workspace layout fields');
  }
}

// Build a new snapshot before publishing anything, including nested dock changes.
export default function mergeWorkspaceLayout(current, patch) {
  checkFields(patch, ['telemetry', 'trafficSignal', 'bottomDock']);
  const { telemetry, trafficSignal } = { ...current, ...patch };
  const dock = Object.prototype.hasOwnProperty.call(patch, 'bottomDock') ? patch.bottomDock : {};
  checkFields(dock, ['mode', 'miniHeight']);
  const { mode, miniHeight } = { ...current.bottomDock, ...dock };
  if (!['full', 'compact'].includes(telemetry) || typeof trafficSignal !== 'boolean'
      || !['expanded', 'mini'].includes(mode) || !Number.isFinite(miniHeight)) {
    throw new TypeError('Invalid workspace layout values');
  }
  const height = Math.max(40, Math.min(96, Math.round(miniHeight)));
  if (current.bottomDock && current.telemetry === telemetry
      && current.trafficSignal === trafficSignal
      && current.bottomDock.mode === mode && current.bottomDock.miniHeight === height) {
    return current;
  }
  return Object.freeze({
    telemetry,
    trafficSignal,
    bottomDock: Object.freeze({ mode, miniHeight: height }),
  });
}
