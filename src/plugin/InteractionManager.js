import STORE from 'store';
import RENDERER from 'renderer';

class InteractionManager {
  constructor() {
    this.active = null;
    this.listeners = [];
    this.sequence = 0;
  }

  // A deep link can open the workspace before Scene mounts or the asynchronous
  // vehicle mesh is available. Reserve ownership, but leave the camera alone.
  waitForScene() {
    return new Promise((resolve, reject) => {
      let frame = null;
      const finish = (error) => {
        clearTimeout(timer);
        window.cancelAnimationFrame(frame);
        this.cancelWait = null;
        if (error) {
          reject(error);
        } else {
          resolve();
        }
      };
      const timer = setTimeout(() => finish(new Error('Map initialization timed out')), 30000);
      this.cancelWait = () => finish(new Error('Scene interaction cancelled'));
      const check = () => {
        const canvas = document.getElementById('canvas');
        if (canvas && RENDERER.initialized && RENDERER.adc.mesh
            && RENDERER.renderer.domElement.parentNode === canvas) {
          finish();
        } else {
          frame = window.requestAnimationFrame(check);
        }
      };
      check();
    });
  }

  async acquire(pluginId, provider) {
    if (!provider || !provider.id) {
      throw new Error('An interaction provider must declare an id');
    }
    if (this.active && this.active.pluginId !== pluginId) {
      throw new Error(
        `Scene interaction is already owned by ${this.active.pluginId}`,
      );
    }
    this.releaseActive();
    this.sequence += 1;
    const token = this.sequence;
    const owner = { pluginId, provider, token };
    this.active = owner;
    try {
      await this.waitForScene();
      if (this.active !== owner) {
        throw new Error('Scene interaction cancelled');
      }
      owner.previousRouteEditing = Boolean(STORE.options.showRouteEditingBar);
      owner.previousCameraAngle = STORE.options.cameraAngle;
      owner.engaged = true;
      if (owner.previousRouteEditing) {
        STORE.setOptionStatus('showRouteEditingBar', false);
      }
      STORE.options.selectCamera('Map');
      if (owner.previousCameraAngle === 'CameraView') {
        STORE.dimension.update();
      }
      RENDERER.setPluginInteractionLease(true);
      this.attach();
      if (provider.activate) {
        await provider.activate({ pluginId });
      }
    } catch (error) {
      if (this.active && this.active.token === token) {
        this.releaseActive();
      }
      throw error;
    }
    return {
      updateCursor: (cursor) => {
        const canvas = document.getElementById('canvas');
        if (this.active && this.active.token === token && canvas) {
          canvas.style.cursor = cursor || '';
        }
      },
      release: () => {
        if (this.active && this.active.token === token) {
          this.releaseActive();
        }
      },
    };
  }

  attach() {
    const canvas = document.getElementById('canvas');
    if (!canvas) {
      return;
    }
    const bindings = [
      ['mousemove', 'onPointerMove'],
      ['mousedown', 'onPointerDown'],
      ['mouseup', 'onPointerUp'],
      ['click', 'onClick'],
      ['dblclick', 'onDoubleClick'],
      ['contextmenu', 'onContextMenu'],
    ];
    bindings.forEach(([eventName, method]) => {
      const listener = (event) => this.dispatchPointer(method, event);
      canvas.addEventListener(eventName, listener, true);
      this.listeners.push(() => canvas.removeEventListener(eventName, listener, true));
    });
    const keyDown = (event) => this.dispatchKeyboard('onKeyDown', event);
    const keyUp = (event) => this.dispatchKeyboard('onKeyUp', event);
    window.addEventListener('keydown', keyDown, true);
    window.addEventListener('keyup', keyUp, true);
    this.listeners.push(() => window.removeEventListener('keydown', keyDown, true));
    this.listeners.push(() => window.removeEventListener('keyup', keyUp, true));
  }

  dispatchPointer(method, event) {
    const provider = this.active && this.active.provider;
    const rect = event.currentTarget.getBoundingClientRect();
    if (method === 'onPointerDown') {
      this.active.skipGesture = RENDERER.resizingMap
        || Math.abs(rect.width - RENDERER.dimension.width) > 1
        || Math.abs(rect.height - RENDERER.dimension.height) > 1;
    }
    if (this.active.skipGesture && method !== 'onPointerMove') {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (!provider || typeof provider[method] !== 'function') {
      return;
    }
    const sceneEvent = {
      screenX: event.clientX - rect.left,
      screenY: event.clientY - rect.top,
      worldPoint: RENDERER.getGeolocation(event),
      pickedEntity: RENDERER.pickPluginEntity(event),
      button: event.button,
      shiftKey: event.shiftKey,
      ctrlKey: event.ctrlKey,
      altKey: event.altKey,
      originalEvent: event,
    };
    let handled = false;
    try {
      handled = provider[method](sceneEvent) === true;
    } catch (error) {
      console.error(`Plugin interaction ${provider.id} failed`, error);
      this.releaseActive();
      handled = true;
    }
    if (handled || method === 'onContextMenu') {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  dispatchKeyboard(method, event) {
    const provider = this.active && this.active.provider;
    if (!provider || typeof provider[method] !== 'function') {
      return;
    }
    try {
      if (provider[method](event) === true) {
        event.preventDefault();
        event.stopPropagation();
      }
    } catch (error) {
      console.error(`Plugin interaction ${provider.id} failed`, error);
      this.releaseActive();
    }
  }

  releasePlugin(pluginId) {
    if (this.active && this.active.pluginId === pluginId) {
      this.releaseActive();
    }
  }

  releaseActive() {
    if (!this.active) {
      return;
    }
    const { active } = this;
    this.active = null;
    if (!active.engaged) {
      if (this.cancelWait) {
        this.cancelWait();
      }
      return;
    }
    this.listeners.splice(0).forEach((remove) => remove());
    const canvas = document.getElementById('canvas');
    if (canvas) {
      canvas.style.cursor = '';
    }
    RENDERER.setPluginInteractionLease(false);
    if (active.previousCameraAngle) {
      STORE.options.selectCamera(active.previousCameraAngle);
      if (active.previousCameraAngle === 'CameraView') {
        STORE.dimension.update();
      }
    }
    if (active.previousRouteEditing) {
      STORE.setOptionStatus('showRouteEditingBar', true);
    }
    if (active.provider.deactivate) {
      Promise.resolve(active.provider.deactivate()).catch((error) => {
        console.error(`Failed to deactivate interaction ${active.provider.id}`, error);
      });
    }
  }
}

const PLUGIN_INTERACTIONS = new InteractionManager();

export default PLUGIN_INTERACTIONS;
