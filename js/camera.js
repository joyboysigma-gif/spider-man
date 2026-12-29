import * as THREE from 'three';

export class DynamicSpiderCamera {
  constructor(camera, city) {
    this.camera = camera;
    this.city = city;

    this.yaw = 0;
    this.pitch = -0.15;

    // Brief cooldown only when player actively moves the mouse; otherwise 100% automatic chase camera!
    this.manualMouseTimer = 0;

    this.currentDist = 3.2;
    this.currentShoulder = 0.45;
    this.currentHeight = 1.48;
    this.currentFov = 55;
    this.currentRoll = 0;

    this.shakeTime = 0;
    this.smoothPivot = new THREE.Vector3(0, 1.6, 34);
    this.forwardOut = new THREE.Vector3(0, 0, -1);
  }

  onMouseMove(dx, dy, aiming = false) {
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;
    const sens = aiming ? 0.0014 : 0.0022;
    this.yaw -= dx * sens;
    this.pitch -= dy * sens;
    this.pitch = THREE.MathUtils.clamp(this.pitch, -1.28, 1.18);
    // Pause auto-follow briefly while user actively looks around with mouse, then seamlessly resume!
    this.manualMouseTimer = aiming ? 0.5 : 1.1;
  }

  _lerpAngle(a, b, t) {
    let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * Math.min(1, t);
  }

  update(dt, traversal, combat, inCombat, aiming, input = null) {
    dt = Math.min(dt, 0.04);
    this.shakeTime += dt;
    if (this.manualMouseTimer > 0) {
      this.manualMouseTimer -= dt;
    }

    const speed = traversal.velocity.length();
    const horizSpeed = Math.hypot(traversal.velocity.x, traversal.velocity.z);

    // =========================================================================
    // AUTOMATIC SMART FOLLOW CAMERA (No mouse movement required!)
    // =========================================================================
    if (traversal.isDrivingCar && this.manualMouseTimer <= 0) {
      // Smooth GTA-style automatic driving chase camera behind the vehicle!
      const yawAlpha = 1.0 - Math.exp(-5.8 * dt);
      this.yaw = this._lerpAngle(this.yaw, traversal.yaw, yawAlpha);
      const pitchAlpha = 1.0 - Math.exp(-5.0 * dt);
      this.pitch = THREE.MathUtils.lerp(this.pitch, -0.18, pitchAlpha);
    } else if (!aiming && this.manualMouseTimer <= 0) {
      const holdingPureBackward = input && input.backward && !input.forward && !input.left && !input.right;

      // 1. Automatic Horizontal Yaw Follow
      let desiredYaw = this.yaw;
      let yawFollowRate = 0;

      if (traversal.isWallRunning && traversal.wallNormal.lengthSq() > 0.1) {
        // Behind Spider-Man looking up/along the skyscraper wall
        desiredYaw = traversal.yaw;
        yawFollowRate = 5.5;
      } else if (traversal.isSwinging || (!traversal.grounded && horizSpeed > 1.8)) {
        // Smoothly align camera directly behind Spider-Man's 3D flight / swing trajectory!
        desiredYaw = Math.atan2(-traversal.velocity.x, -traversal.velocity.z);
        yawFollowRate = traversal.isSwinging ? 4.2 : 3.4;
      } else if (inCombat) {
        // Frame nearest rooftop/street enemy ahead of Spider-Man automatically
        const nearestFoe = combat.findNearestEnemy(traversal.position, 14);
        if (nearestFoe && !holdingPureBackward) {
          const dx = nearestFoe.pos.x - traversal.position.x;
          const dz = nearestFoe.pos.z - traversal.position.z;
          if (dx * dx + dz * dz > 0.4) {
            desiredYaw = Math.atan2(-dx, -dz);
            yawFollowRate = 3.8;
          }
        } else if (!holdingPureBackward) {
          desiredYaw = traversal.yaw;
          yawFollowRate = 3.2;
        }
      } else if (!holdingPureBackward) {
        // Grounded walking / sprinting / turning corners with A & D
        const isSteering = input && (input.left || input.right);
        if (horizSpeed > 0.35 || isSteering) {
          desiredYaw = traversal.yaw;
          yawFollowRate = isSteering ? 3.2 : 4.5;
        } else if (traversal.perched) {
          desiredYaw = traversal.yaw;
          yawFollowRate = 2.5;
        }
      }

      if (yawFollowRate > 0) {
        const yawAlpha = 1.0 - Math.exp(-yawFollowRate * dt);
        this.yaw = this._lerpAngle(this.yaw, desiredYaw, yawAlpha);
      }

      // 2. Automatic Vertical Pitch Framing (dives, upswings, wall-runs, rooftop combat, street stroll)
      let desiredPitch = -0.15;
      let pitchFollowRate = 3.6;

      if (traversal.isDiving) {
        // Look down into the dramatic vertical nose-dive toward the street!
        desiredPitch = -0.62;
        pitchFollowRate = 4.8;
      } else if (traversal.isWallRunning) {
        // Tilt upward toward the skyscraper roof cornice while sprinting up glass!
        desiredPitch = 0.22;
        pitchFollowRate = 4.5;
      } else if (traversal.isSwinging || !traversal.grounded) {
        // Dynamically follow upward swing arcs and downward drops
        const vyPitch = THREE.MathUtils.clamp(traversal.velocity.y * 0.014, -0.38, 0.16);
        desiredPitch = -0.12 + vyPitch;
        pitchFollowRate = 3.8;
      } else if (inCombat) {
        // Slightly elevated tactical angle so surrounding rooftop thugs & ledges are crystal clear
        desiredPitch = -0.24;
        pitchFollowRate = 4.0;
      } else if (traversal.perched) {
        desiredPitch = -0.22;
      } else {
        desiredPitch = -0.13;
      }

      const pitchAlpha = 1.0 - Math.exp(-pitchFollowRate * dt);
      this.pitch = THREE.MathUtils.lerp(this.pitch, desiredPitch, pitchAlpha);
    }

    // =========================================================================
    // DYNAMIC DISTANCE, SHOULDER OFFSET, FOV & ROLL CHOREOGRAPHY
    // =========================================================================
    let targetDist = 4.1;
    let targetShoulder = 0.30;
    let targetHeight = 1.52;
    let targetFov = 59;
    let targetRoll = 0;

    if (traversal.isDrivingCar) {
      const speedRatio = THREE.MathUtils.clamp(Math.abs(traversal.carSpeed) / 32, 0, 1);
      targetDist = 6.2 + speedRatio * 1.6;
      targetShoulder = 0.0;
      targetHeight = 1.78;
      targetFov = 61 + speedRatio * 10;
      targetRoll = -traversal.carSteer * speedRatio * 0.035;
    } else if (aiming) {
      targetDist = 1.72;
      targetShoulder = 0.62;
      targetHeight = 1.48;
      targetFov = 42;
      traversal.yaw = this.yaw;
    } else if (combat.counterCamTimer > 0) {
      targetDist = 2.85;
      targetShoulder = 0.68;
      targetHeight = 1.18;
      targetFov = 50;
      targetRoll = 0.06;
    } else if (traversal.isSwinging || traversal.isDiving || !traversal.grounded) {
      const speedRatio = THREE.MathUtils.clamp(speed / 40, 0, 1);
      const isDual = Boolean(traversal.leftAnchor && traversal.rightAnchor);
      targetDist = 5.0 + speedRatio * 3.3 + (isDual ? 0.6 : 0);
      targetShoulder = 0.10;
      targetHeight = traversal.isDiving ? 1.08 : 1.55;
      targetFov = 62 + speedRatio * 18;

      const activeAnc = traversal.activeSwingAnchor;
      if (traversal.isSwinging && activeAnc && !isDual) {
        const rightX = Math.cos(this.yaw);
        const rightZ = -Math.sin(this.yaw);
        const toAncX = activeAnc.x - traversal.position.x;
        const toAncZ = activeAnc.z - traversal.position.z;
        const lat = (toAncX * rightX + toAncZ * rightZ) * 0.012;
        targetRoll = THREE.MathUtils.clamp(-lat * speedRatio, -0.12, 0.12);
      }
    } else if (inCombat) {
      targetDist = 5.25;
      targetShoulder = 0.22;
      targetHeight = 1.76;
      targetFov = 62;
    } else if (traversal.streetWalkMode || speed < 4.5) {
      targetDist = 2.45;
      targetShoulder = 0.46;
      targetHeight = 1.50;
      targetFov = 52;
    } else {
      targetDist = 3.8;
      targetShoulder = 0.30;
      targetHeight = 1.55;
      targetFov = 58;
    }

    const camSmooth = 1.0 - Math.exp(-8.5 * dt);
    const pivotSmooth = 1.0 - Math.exp(-24.0 * dt);

    this.currentDist = THREE.MathUtils.lerp(this.currentDist, targetDist, camSmooth);
    this.currentShoulder = THREE.MathUtils.lerp(this.currentShoulder, targetShoulder, camSmooth);
    this.currentHeight = THREE.MathUtils.lerp(this.currentHeight, targetHeight, camSmooth);
    this.currentFov = THREE.MathUtils.lerp(this.currentFov, targetFov, camSmooth);
    this.currentRoll = THREE.MathUtils.lerp(this.currentRoll, targetRoll, camSmooth);

    if (Math.abs(this.camera.fov - this.currentFov) > 0.04) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    const basePos = (traversal.isDrivingCar && traversal.drivenVehicle)
      ? traversal.drivenVehicle.group.position
      : traversal.position;
    const desiredPivot = new THREE.Vector3(
      basePos.x,
      basePos.y + this.currentHeight,
      basePos.z
    );
    this.smoothPivot.lerp(desiredPivot, pivotSmooth);

    const cosP = Math.cos(this.pitch);
    const sinP = Math.sin(this.pitch);
    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);

    this.forwardOut.set(-sinY * cosP, sinP, -cosY * cosP).normalize();
    const rightVec = new THREE.Vector3(cosY, 0, -sinY);

    const shoulderPivot = this.smoothPivot.clone().addScaledVector(rightVec, this.currentShoulder);
    const backDir = this.forwardOut.clone().negate();

    let safeDist = this.currentDist;
    const hit = this.city.raycastGeometry(shoulderPivot, backDir, this.currentDist + 0.45);
    if (hit && hit.dist < this.currentDist + 0.4) {
      safeDist = Math.max(0.75, hit.dist - 0.42);
    }

    const camPos = shoulderPivot.clone().addScaledVector(backDir, safeDist);

    // High-Speed Wind Shake + Heavy Martial-Arts Impact Camera Punch
    const speedShake = THREE.MathUtils.clamp((speed - 21) / 24, 0, 1) * 0.048;
    const impactShake = combat.cameraImpactPunch * 0.16;
    const totalShake = speedShake + impactShake;

    if (totalShake > 0.001) {
      camPos.x += (Math.sin(this.shakeTime * 43.0) + Math.cos(this.shakeTime * 29.0) * 0.5) * totalShake;
      camPos.y += (Math.cos(this.shakeTime * 37.0) + Math.sin(this.shakeTime * 53.0) * 0.5) * totalShake;
    }

    if (camPos.y < 0.46) camPos.y = 0.46;

    this.camera.position.copy(camPos);
    const lookTarget = shoulderPivot.clone().addScaledVector(this.forwardOut, 24);
    this.camera.lookAt(lookTarget);
    if (Math.abs(this.currentRoll) > 0.001) {
      this.camera.rotateZ(this.currentRoll);
    }

    return this.forwardOut;
  }
}
