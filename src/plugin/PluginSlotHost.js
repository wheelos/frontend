import React from 'react';
import { inject, observer } from 'mobx-react';

import PluginErrorBoundary from './PluginErrorBoundary';

// Invoke plugin code underneath the boundary, including function-style slots.
const SlotContent = observer(({ slot, slotProps: props }) => {
  if (slot.render) {
    return slot.render(props);
  }
  if (slot.component) {
    return React.createElement(slot.component, props);
  }
  return null;
});

@inject('store') @observer
export default class PluginSlotHost extends React.Component {
  constructor(props) {
    super(props);
    this.state = { measured: null };
  }

  observeDock = (node) => {
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    if (node && typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(([entry]) => {
        const { width, height } = entry.contentRect;
        const { store } = this.props;
        const { pane, main } = store.dimension;
        this.setState({ measured: { width, height }, targetHeight: pane.height - main.height });
      });
      this.resizeObserver.observe(node);
    }
  };

  render() {
    const { pluginRegistry, dimension, options } = this.props.store;
    const { activeSurface: active, activation } = pluginRegistry;
    if (!active || active.kind !== 'workspaces') {
      return null;
    }
    const className = `plugin-slot plugin-slot-${this.props.slot}`;
    const showsLifecycleState = this.props.slot === 'bottomDock';
    if (pluginRegistry.extensionLoading) {
      if (!showsLifecycleState) {
        return null;
      }
      return (
        <div className={className} data-dv-plugin={active.pluginId}>
          <div className="plugin-loading-state" role="status">
            <span className="plugin-loading-indicator" aria-hidden="true" />
            <strong>Loading {active.title}</strong>
            <span>Connecting the workspace to its plugin service…</span>
          </div>
        </div>
      );
    }
    if (pluginRegistry.extensionError) {
      if (!showsLifecycleState) {
        return null;
      }
      return (
        <div className={className} data-dv-plugin={active.pluginId}>
          <div className="plugin-error-state" role="alert">
            <strong>{active.title} could not be opened</strong>
            <span>{pluginRegistry.extensionError}</span>
            <div>
              <button type="button" onClick={() => window.location.reload()}>
                Reload Dreamview
              </button>
              <button type="button" onClick={() => pluginRegistry.requestCloseSurface()}>
                Close
              </button>
            </div>
          </div>
        </div>
      );
    }
    if (!pluginRegistry.activeExtension) {
      return null;
    }
    const slots = pluginRegistry.activeSlots.filter((slot) => slot.slot === this.props.slot);
    if (!slots.length) {
      return null;
    }
    const { measured, targetHeight } = this.state;
    const measureDock = showsLifecycleState && dimension.workspaceLayout;
    const dockHeight = dimension.pane.height - dimension.main.height;
    const slotProps = {
      width: showsLifecycleState ? dimension.main.width : dimension.scene.width,
      height: showsLifecycleState ? dockHeight : dimension.scene.height,
      ...(measureDock && targetHeight === dockHeight && measured),
      visible: true,
      theme: options.themeMode,
      contribution: active,
    };
    return (
      <div
        className={className}
        ref={measureDock ? this.observeDock : null}
        data-dv-plugin={active.pluginId}
      >
        {slots.map((slot, index) => (
          <PluginErrorBoundary
            key={`${activation}-${this.props.slot}-${index}`}
            pluginId={active.pluginId}
            onError={(error) => pluginRegistry.setExtensionError(activation, error)}
            onClose={() => pluginRegistry.closeSurface()}
          >
            <SlotContent slot={slot} slotProps={slotProps} />
          </PluginErrorBoundary>
        ))}
      </div>
    );
  }
}
