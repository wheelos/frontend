import React from 'react';
import { observer } from 'mobx-react';
import classNames from 'classnames';

import warnIcon from 'assets/images/icons/warning.png';
import errorIcon from 'assets/images/icons/error.png';

@observer
export default class Notification extends React.Component {
  render() {
    const { monitor, showPlanningRSSInfo } = this.props;

    if (!monitor.hasActiveNotification) {
      return null;
    }

    if (monitor.items.length === 0) {
      return null;
    }

    // The toast picks what to SHOW from the console history:
    //   - local entries (plugin/operator feedback): visible for 15 s, then
    //     they stay in console history but leave the toast
    //   - ERROR/WARN/FATAL world events: stay visible (errors must persist)
    //   - INFO world events: console history only, never the toast
    //   - malformed entries (no msg): skipped
    const LOCAL_TTL_MS = 15000;
    const now = Date.now();
    const item = monitor.items.find((entry) => {
      if (!entry || !entry.msg) return false;
      if (entry.isLocal) return now - entry.timestampMs < LOCAL_TTL_MS;
      if (entry.logLevel === 'INFO') return false;
      return true;
    });
    if (!item) return null;

    const levelClass = (item.logLevel === 'ERROR'
                            || item.logLevel === 'FATAL')
      ? 'alert' : 'warn';
    const icon = levelClass === 'alert' ? errorIcon : warnIcon;

    return (
            <div
                className={`notification-${levelClass}`}
                style={{ right: showPlanningRSSInfo ? '500px' : '260px' }}
            >
                <img src={icon} className="icon" />
                <span className={classNames('text', levelClass)}>
                    {item.msg}
                </span>
            </div>
    );
  }
}
