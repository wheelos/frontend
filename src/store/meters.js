import {
  observable, computed, action, runInAction,
} from 'mobx';

const TELEMETRY_TTL_MS = 2000;

function roundToOneDecimal(percent) {
  return Math.round(percent * 10) / 10;
}

function toDrivingMode(disengageType) {
  switch (disengageType) {
    case 'DISENGAGE_MANUAL':
      return 'MANUAL';
    case 'DISENGAGE_NONE':
      return 'AUTO';
    case 'DISENGAGE_EMERGENCY':
      return 'DISENGAGED';
    case 'DISENGAGE_AUTO_STEER_ONLY':
      return 'AUTO STEER';
    case 'DISENGAGE_AUTO_SPEED_ONLY':
      return 'AUTO SPEED';
    case 'DISENGAGE_CHASSIS_ERROR':
      return 'CHASSIS ERROR';
    default:
      return 'UNKNOWN';
  }
}

function isAutoMode(disengageType) {
  return disengageType === 'DISENGAGE_NONE'
           || disengageType === 'DISENGAGE_AUTO_STEER_ONLY'
           || disengageType === 'DISENGAGE_AUTO_SPEED_ONLY';
}

function meterPerSecondToKmPerHour(speed) {
  return Math.round(speed * 3600 / 1000.0);
}

export default class Meters {
    @observable throttlePercent = 0;

    @observable brakePercent = 0;

    @observable speed = 0;

    @observable steeringAngle = 0;

    @observable steeringPercentage = 0;

    @observable batteryPercentage = null;

    @observable gearLocation = '';

    @observable drivingMode = 'UNKNOWN';

    @observable isAutoMode = false;

    @observable turnSignal = '';

    @observable telemetryFresh = false;

    @action expireTelemetry() {
      clearTimeout(this.expiryTimer);
      this.telemetryFresh = false;
      this.lastFrame = null;
    }

    updateFreshness(world) {
      const car = world.autoDrivingCar;
      const delay = world.delay && world.delay.chassis;
      if (!car || !Number.isFinite(car.speed) || car.disengageType === undefined
          || !Number.isFinite(delay) || delay < 0 || delay >= TELEMETRY_TTL_MS) {
        this.expireTelemetry();
        return;
      }
      // Duplicate snapshots cannot extend the lifetime of a stopped stream.
      const frame = world.sequenceNum === undefined ? world.timestamp : world.sequenceNum;
      if (frame === this.lastFrame) {
        return;
      }
      this.lastFrame = frame;
      this.telemetryFresh = true;
      clearTimeout(this.expiryTimer);
      this.expiryTimer = setTimeout(() => {
        runInAction(() => { this.telemetryFresh = false; });
      }, TELEMETRY_TTL_MS - delay);
    }

    @action update(world) {
      this.updateFreshness(world);
      if (world.autoDrivingCar) {
        if (world.autoDrivingCar.throttlePercentage !== undefined) {
          this.throttlePercent = roundToOneDecimal(world.autoDrivingCar.throttlePercentage);
        }
        if (world.autoDrivingCar.brakePercentage !== undefined) {
          this.brakePercent = roundToOneDecimal(world.autoDrivingCar.brakePercentage);
        }

        if (world.autoDrivingCar.speed !== undefined) {
          // Convert the unit from m/s to mph.
          this.speed = world.autoDrivingCar.speed;
        }

        if (world.autoDrivingCar.batteryPercentage !== undefined
                && world.autoDrivingCar.batteryPercentage >= 0
                && world.autoDrivingCar.batteryPercentage <= 100) {
          this.batteryPercentage = world.autoDrivingCar.batteryPercentage;
        }

        if (world.autoDrivingCar.gearLocation !== undefined) {
          this.gearLocation = world.autoDrivingCar.gearLocation;
        }

        if (world.autoDrivingCar.steeringPercentage !== undefined
                && !isNaN(world.autoDrivingCar.steeringPercentage)) {
          this.steeringPercentage = Math.round(world.autoDrivingCar.steeringPercentage);
        }

        if (world.autoDrivingCar.steeringAngle !== undefined
                && !isNaN(world.autoDrivingCar.steeringAngle)) {
          this.steeringAngle = Math.round(
            world.autoDrivingCar.steeringAngle * 180.0 / Math.PI,
          );
        }

        if (world.autoDrivingCar.disengageType !== undefined) {
          this.drivingMode = toDrivingMode(world.autoDrivingCar.disengageType);
          this.isAutoMode = isAutoMode(world.autoDrivingCar.disengageType);
        }

        if (world.autoDrivingCar.currentSignal !== undefined) {
          this.turnSignal = world.autoDrivingCar.currentSignal;
        }
      }
    }
}
