import React from 'react';
import { observer } from 'mobx-react';

import AutoMeter from 'components/StatusBar/AutoMeter';
import Electricity from 'components/StatusBar/Electricity';
import Gears from 'components/StatusBar/Gears';
import Notification from 'components/StatusBar/Notification';
import TrafficLightIndicator from 'components/StatusBar/TrafficLightIndicator';
import DrivingMode from 'components/StatusBar/DrivingMode';
import Wheel from 'components/StatusBar/Wheel';
import Rss from 'components/StatusBar/Rss';

@observer
export default class StatusBar extends React.Component {
  render() {
    const {
      meters, trafficSignal, showNotification,
      showPlanningRSSInfo, monitor, cameraAngle, layout,
    } = this.props;
    const compact = layout && layout.telemetry === 'compact';
    const speed = compact && meters.telemetryFresh ? Math.round(meters.speed * 3.6) : '—';
    const cameraClass = `camera-${String(cameraAngle || 'Default').toLowerCase()}`;

    return (
            <div className="status-bar">
                {showNotification
                    && (
                        <Notification
                            monitor={monitor}
                            showPlanningRSSInfo={showPlanningRSSInfo}
                        />
                    )}
                {showPlanningRSSInfo && <Rss monitor={monitor} />}
                <div
                    key={cameraClass}
                    className={compact ? 'compact-telemetry' : `driving-telemetry ${cameraClass}`}
                    aria-label="Driving telemetry"
                >
                    <div className="telemetry-cluster telemetry-primary">
                        {compact ? (
                          <strong>{`${speed} km/h`}</strong>
                        ) : (
                          <AutoMeter
                            throttlePercent={meters.throttlePercent}
                            brakePercent={meters.brakePercent}
                            speed={meters.speed}
                          />
                        )}
                    </div>
                    <div className="telemetry-cluster telemetry-secondary">
                        {!compact && (
                          <Wheel
                            steeringPercentage={meters.steeringPercentage}
                            steeringAngle={meters.steeringAngle}
                            turnSignal={meters.turnSignal}
                          />
                        )}
                        <div className={compact ? undefined : 'telemetry-cell driving-mode-cell'}>
                            {!compact && <span className="telemetry-label">Driving mode</span>}
                            <DrivingMode
                              compact={compact}
                              fresh={compact && meters.telemetryFresh}
                              drivingMode={meters.drivingMode}
                              isAutoMode={meters.isAutoMode}
                            />
                        </div>
                        {!compact && (
                          <div className="telemetry-cell power-gear-cell">
                            <span className="telemetry-label">Power / Gear</span>
                            <div className="power-gear-value">
                              <Electricity electricityPercentage={meters.batteryPercentage} />
                              <Gears currentGear={meters.gearLocation} />
                            </div>
                          </div>
                        )}
                    </div>
                </div>
                {(!layout || layout.trafficSignal) && (
                  <div className="scene-signal-status">
                      <TrafficLightIndicator colorName={trafficSignal.color} />
                  </div>
                )}
            </div>
    );
  }
}
