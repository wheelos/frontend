import React from 'react';
import { inject } from 'mobx-react';
import { reaction } from 'mobx';

import FRONTEND_PLUGIN_RUNTIME from './FrontendPluginRuntime';

@inject('store')
export default class PluginLifecycleHost extends React.Component {
  constructor(props) {
    super(props);
    this.loadSequence = 0;
    this.disposeSurfaceReaction = null;
  }

  componentDidMount() {
    // This component renders no DOM, so use an explicit reaction instead of
    // relying on an observer render to drive the extension lifecycle.
    this.disposeSurfaceReaction = reaction(
      () => {
        const registry = this.props.store.pluginRegistry;
        return registry.activeSurface && !registry.extensionError ? registry.activation : null;
      },
      () => this.syncSurface(),
      { fireImmediately: true },
    );
  }

  componentWillUnmount() {
    if (this.disposeSurfaceReaction) {
      this.disposeSurfaceReaction();
      this.disposeSurfaceReaction = null;
    }
    this.loadSequence += 1;
    FRONTEND_PLUGIN_RUNTIME.dispose();
  }

  async syncSurface() {
    const { pluginRegistry } = this.props.store;
    const { activeSurface: contribution, activation } = pluginRegistry;
    const sequence = ++this.loadSequence;
    const isCurrent = () => sequence === this.loadSequence
      && activation === pluginRegistry.activation && !pluginRegistry.extensionError;
    if (!contribution || pluginRegistry.extensionError) {
      await FRONTEND_PLUGIN_RUNTIME.leave();
      return;
    }
    try {
      const extension = await FRONTEND_PLUGIN_RUNTIME.enter(contribution, activation, isCurrent);
      if (!isCurrent()) {
        return;
      }
      const slots = extension && extension.getSlots
        ? await extension.getSlots() : [];
      if (isCurrent()) {
        pluginRegistry.setActiveExtension(extension, slots);
      }
    } catch (error) {
      if (isCurrent()) {
        pluginRegistry.setExtensionError(activation, error);
      }
    }
  }

  render() {
    return null;
  }
}
