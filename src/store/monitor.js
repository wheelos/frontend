import { observable, action } from 'mobx';

const SUPPRESSED_MESSAGES = [
  'triggers safe mode',
  'you have not select vehicle yet',
  "you haven't selected a vehicle yet",
];

const READY_STATES = new Set(['READY', 'DEGRADED']);

function isSuppressedMessage(item) {
  if (!item || !item.msg) {
    return true;
  }
  const msg = item.msg.toLowerCase();
  return SUPPRESSED_MESSAGES.some((text) => msg.includes(text));
}

// Local notifications (plugin toasts, operator feedback) live in their OWN
// channel with their own lifecycle; the world stream maintains a separate
// one. Neither source can evict the other — the original single-list
// design let every world tick wipe locally inserted notifications within
// a second, which is why plugin feedback "vanished too fast".
const LOCAL_TTL_MS = 15000;
const DUPLICATE_WINDOW_MS = 60000;

export default class Monitor {
  @observable hasActiveNotification = false;

  // merged view for the Console panel and the toast: local entries first,
  // then world entries; recomputed when either channel changes
  @observable items = [];

  @observable rssInfo = [];

  @observable isSirenOn = false;

  lastUpdateTimestamp = 0;

  refreshTimer = null;

  // the two sources
  localItems = [];

  worldItems = [];


  @action setHasActiveNotification(value) {
    this.hasActiveNotification = value;
  }

  update(world) {
    this.updateMonitorItems(world);
    this.updateEmergencyItem(world);
  }

  @action updateEmergencyItem(world) {
    this.isSirenOn = world.isSirenOn;
  }

  @action updateMonitorItems(world) {
    if (!world.monitor && !world.notification) {
      return;
    }

    let incoming = [];
    if (world.notification) {
      // NOTE: entries carry only the stable backend timestamp. The world
      // stream RESENDS the same notification array every tick; adding any
      // per-tick field here would break the hasNewNotification equality
      // check and rebuild the list every second (console flicker).
      incoming = world.notification
        .reverse()
        .map((notification) => Object.assign(notification.item || {}, {
          timestampMs: notification.timestampSec * 1000,
        }))
        .filter((item) => !isSuppressedMessage(item));
      // duplicate suppression: a repeated error (one per request) must
      // not pile up in the console history. Compare quiescence on the
      // raw head first so identical resends stay a no-op.
      if (!this.hasNewNotification(this.worldItems, incoming)) {
        return;
      }
      const now = Date.now();
      incoming = incoming.filter(
        (item) => !this.isDuplicateMessage(item.msg, now));
      if (incoming.length === 0) {
        return;
      }
    } else if (world.monitor) {
      // deprecated: no timestamp for each item
      incoming = world.monitor.item.filter((item) => !isSuppressedMessage(item));
      if (!this.hasNewNotification(this.worldItems, incoming)) {
        return;
      }
    }

    this.worldItems = incoming;
    this.lastUpdateTimestamp = Date.now();
    this.setHasActiveNotification(true);
    this.rebuildView();
  }

  /**
   * Inserts a LOCAL message (plugin notification, operator feedback).
   * It is not sent to the backend and it is NOT subject to the world
   * stream: it lives in its own channel for LOCAL_TTL_MS, then expires.
   * @param level {'FATAL' | 'WARN' | 'ERROR' | 'INFO'}
   * @param message {string}
   * @param timestamp {number}
   */
  @action insert(level, message, timestamp) {
    if (this.isDuplicateMessage(message, timestamp)) {
      return;
    }
    this.localItems = [{
      msg: message,
      logLevel: level,
      timestampMs: timestamp,
      isLocal: true,
    }].concat(this.localItems.filter(
      (item) => timestamp - item.timestampMs < LOCAL_TTL_MS)).slice(0, 30);
    this.lastUpdateTimestamp = timestamp;
    this.setHasActiveNotification(true);
    this.rebuildView();
    this.startRefresh();
  }

  @action rebuildView() {
    // items is the CONSOLE HISTORY: all local entries (including expired
    // ones — they scroll out by the 30-entry window, not by TTL) plus all
    // world entries. The toast decides separately what to SHOW from this
    // list (Notification component filters by TTL/level).
    const merged = this.localItems.concat(this.worldItems).slice(0, 30);
    this.rssInfo = merged.filter(
      (item) => item.msg && item.msg.startsWith('RSS')).slice(0, 10);
    this.items = merged.filter(
      (item) => !item.msg || !item.msg.startsWith('RSS'));
  }

  isDuplicateMessage(msg, now) {
    return this.items.some((item) => item.msg === msg
      && now - (item.timestampMs || 0) < DUPLICATE_WINDOW_MS);
  }

  hasNewNotification(items, newItems) {
    if (items.length === 0 && newItems.length === 0) {
      return false;
    }
    if (items.length === 0 || newItems.length === 0) {
      return true;
    }
    return JSON.stringify(items[0]) !== JSON.stringify(newItems[0]);
  }

  startRefresh() {
    this.clearRefreshTimer();
    this.refreshTimer = setInterval(() => {
      const now = Date.now();
      // local entries expire for the TOAST only; the console history
      // keeps them until they scroll out of the 30-entry window. The
      // rebuild triggers a re-render so the toast's TTL filter runs.
      if (this.localItems.length > 0
          && this.localItems.some(
            (item) => now - item.timestampMs >= LOCAL_TTL_MS)) {
        this.rebuildView();
      }
      // Alerts stay visible while present: the fade applies only when
      // nothing displayable remains (errors must persist).
      const hasAlert = this.items.some(
        (item) => ['ERROR', 'WARN', 'FATAL', 'FAIL'].includes(item.logLevel));
      if (Date.now() - this.lastUpdateTimestamp > 6000 && !hasAlert) {
        this.setHasActiveNotification(false);
        this.clearRefreshTimer();
      }
    }, 500);
  }

  clearRefreshTimer() {
    if (this.refreshTimer !== null) {
      clearInterval(this.refreshTimer);
      this.refreshTimer = null;
    }
  }

  // keep the public shape stable for existing consumers
  get messages() {
    return this.items;
  }

  @action updateMonitorMessages(newItems, newTimestamp) {
    // legacy entry point retained for compatibility (offline store path)
    this.worldItems = newItems;
    this.lastUpdateTimestamp = newTimestamp;
    this.setHasActiveNotification(true);
    this.rebuildView();
  }
}
