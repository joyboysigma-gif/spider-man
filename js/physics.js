import * as THREE from 'three';

export class TraversalController {
  constructor(city, rig, sound) {
    this.city = city;
    this.rig = rig;
    this.sound = sound;
    this.streetLife = null;

    this.position = new THREE.Vector3(0, 0.24, 34);
    this.velocity = new THREE.Vector3(0, 0, 0);
    this.yaw = 0;

    this.grounded = true;
    this.onRoof = false;
    this.nearLedge = false;
    this.streetWalkMode = false;
    this.perched = false;
    this.perchLandingWindow = 0;

    // Carjacking & Full WASD Vehicle Driving State!
    this.drivenVehicle = null;
    this.carSpeed = 0;      // + forward (W), - reverse/backward (S)
    this.carSteer = 0;      // + left (A), - right (D)
    this.carRotY = 0;       // Vehicle world heading (+Z local front)

    // Independent Left & Right Pendulum Web-Shooters + Smart Swing
    this.isSwinging = false;
    this.leftAnchor = null;
    this.rightAnchor = null;
    this.leftRopeLen = 0;
    this.rightRopeLen = 0;
    this.swingSource = 'none';
    this.swingTime = 0;
    this.swingCooldown = 0;

    // Candidate targets for diegetic HUD reticles
    this.candidateAnchor = null;
    this.candidateLeftAnchor = null;
    this.candidateRightAnchor = null;
    this.candidatePerch = null;

    // Effortless Fire-Escape / Antenna / Ledge Web-Zip
    this.isZipping = false;
    this.zipTarget = new THREE.Vector3();
    this.zipThrough = false;
    this.zipTimer = 0;

    this.carVaultTimer = 0;

    this.isWallRunning = false;
    this.wallNormal = new THREE.Vector3();
    this.wallCollider = null;
    this.isDiving = false;

    this.dodgeTimer = 0;
    this.dodgeDir = new THREE.Vector3();
    this.parryTimer = 0;
    this.isTumblingOffLedge = false;
    this.lastSafeRoofPoint = new THREE.Vector3(0, 0.24, 34);

    this.stepAccum = 0;
  }

  get isDrivingCar() {
    return this.drivenVehicle !== null;
  }

  bindStreetLife(streetLife) {
    this.streetLife = streetLife;
  }

  /**
   * Jumps Spider-Man into the driver's seat of a hijacked car!
   */
  enterVehicle(vehicle) {
    this.detachWeb();
    this.isZipping = false;
    this.isWallRunning = false;
    this.isDiving = false;
    this.perched = false;
    this.isTumblingOffLedge = false;

    this.drivenVehicle = vehicle;
    this.carRotY = vehicle.group.rotation.y;
    this.carSpeed = 0;
    this.carSteer = 0;
    this.grounded = true;

    this._syncPlayerToDriverSeat();
  }

  /**
   * Exits or leaps out of the driven car back onto the street (or high into the air on Space)!
   */
  exitVehicle(acrobaticLeap = false) {
    if (!this.drivenVehicle) return;
    const v = this.drivenVehicle;
    const carPos = v.group.position;
    const sideX = Math.cos(this.carRotY);
    const sideZ = -Math.sin(this.carRotY);

    if (this.streetLife) {
      this.streetLife.releasePlayerVehicle(v);
    }
    this.drivenVehicle = null;

    if (acrobaticLeap) {
      // Launch Spider-Man upward out of the car so he can immediately web-swing!
      this.position.set(carPos.x, carPos.y + 1.9, carPos.z);
      this.velocity.set(
        Math.sin(this.carRotY) * this.carSpeed * 0.85,
        15.0,
        Math.cos(this.carRotY) * this.carSpeed * 0.85
      );
      this.grounded = false;
      this.sound.playThwip(1.2);
    } else {
      // Hop out cleanly beside the driver's door
      this.position.set(carPos.x + sideX * 1.75, 0.24, carPos.z + sideZ * 1.75);
      this.velocity.set(0, 0, 0);
      this.grounded = true;
    }
    this.carSpeed = 0;
    this.carSteer = 0;
  }

  _syncPlayerToDriverSeat() {
    if (!this.drivenVehicle) return;
    const carPos = this.drivenVehicle.group.position;
    // Offset slightly left (+0.38 local X) into driver's seat behind the wheel
    const seatWorldX = carPos.x + Math.cos(this.carRotY) * 0.38;
    const seatWorldZ = carPos.z - Math.sin(this.carRotY) * 0.38;
    this.position.set(seatWorldX, carPos.y + 0.34, seatWorldZ);
    // Spider-Man faces -Z at yaw=0 while car faces +Z at rotY=0 -> add Math.PI!
    this.yaw = this.carRotY + Math.PI;
  }

  get activeSwingAnchor() {
    if (this.leftAnchor && this.rightAnchor) {
      return new THREE.Vector3().addVectors(this.leftAnchor, this.rightAnchor).multiplyScalar(0.5);
    }
    return this.leftAnchor || this.rightAnchor || null;
  }

  get activeRopeLength() {
    if (this.leftAnchor && this.rightAnchor) return (this.leftRopeLen + this.rightRopeLen) * 0.5;
    return this.leftAnchor ? this.leftRopeLen : this.rightRopeLen;
  }

  triggerLedgeKnockoff(impulseDir) {
    if (this.isDrivingCar) return;
    this.detachWeb();
    this.isZipping = false;
    this.isWallRunning = false;
    this.grounded = false;
    this.perched = false;
    this.isTumblingOffLedge = true;
    this.velocity.set(impulseDir.x * 13, 6.5, impulseDir.z * 13);
  }

  detachWeb(side = 'both') {
    let released = false;
    if ((side === 'both' || side === 'left') && this.leftAnchor) {
      this.leftAnchor = null;
      released = true;
    }
    if ((side === 'both' || side === 'right') && this.rightAnchor) {
      this.rightAnchor = null;
      released = true;
    }
    if (!this.leftAnchor && !this.rightAnchor) {
      if (this.isSwinging) released = true;
      this.isSwinging = false;
      this.swingSource = 'none';
      if (released) this.swingCooldown = 0.11;
    }
  }

  startPointZip(targetPt, passThrough = false, isRecovery = false) {
    this.detachWeb();
    this.isTumblingOffLedge = false;
    this.isWallRunning = false;
    this.isDiving = false;
    this.isZipping = true;
    this.zipTarget.copy(targetPt);
    this.zipThrough = passThrough && !isRecovery;
    this.zipTimer = 0.38;

    const toTarget = new THREE.Vector3().subVectors(targetPt, this.position);
    const dist = Math.max(toTarget.length(), 1);
    const speed = Math.min(Math.max(dist * 3.1, 32), 58);
    this.velocity.copy(toTarget.divideScalar(dist).multiplyScalar(speed));
    this.yaw = Math.atan2(-this.velocity.x, -this.velocity.z);

    this.rig.flashActionWeb(targetPt, 0.34, 'right');
    this.sound.playThwip(isRecovery ? 1.28 : 1.15);
  }

  startDirectionalDodge(moveDir) {
    if (this.dodgeTimer > 0 || this.isDrivingCar) return false;
    this.detachWeb();
    this.isZipping = false;
    this.perched = false;
    this.dodgeTimer = 0.32;
    if (moveDir.lengthSq() > 0.01) {
      this.dodgeDir.copy(moveDir).normalize();
    } else {
      this.dodgeDir.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    }
    this.velocity.x = this.dodgeDir.x * 18.5;
    this.velocity.z = this.dodgeDir.z * 18.5;
    if (this.grounded) this.velocity.y = 3.4;
    this.rig.addCombatWear(0.25);
    return true;
  }

  startParry() {
    if (this.parryTimer > 0 || this.isSwinging || this.isDrivingCar) return false;
    this.parryTimer = 0.42;
    return true;
  }

  /**
   * Full Responsive Car Driving Physics:
   * W = Drive Forward, S = Brake & Drive Backward (Reverse), A = Turn Left, D = Turn Right!
   */
  _simulateCarDriving(dt, input) {
    const v = this.drivenVehicle;
    if (!v) return;

    // Spacebar launches Spider-Man acrobatically out of the car roof!
    if (input.consumeJustPressed('Space')) {
      this.exitVehicle(true);
      return;
    }

    const maxForwardSpeed = 32.0; // ~115 km/h
    const maxReverseSpeed = -13.5; // ~48 km/h backward

    // Throttle (W) & Brake / Reverse (S)
    if (input.forward) {
      const accel = this.carSpeed < 0 ? 42.0 : 22.0;
      this.carSpeed = Math.min(maxForwardSpeed, this.carSpeed + accel * dt);
    } else if (input.backward) {
      const decel = this.carSpeed > 0.4 ? 44.0 : 18.0;
      this.carSpeed = Math.max(maxReverseSpeed, this.carSpeed - decel * dt);
    } else {
      // Smooth rolling friction coast
      const drag = 1.0 - Math.min(1, 3.2 * dt);
      this.carSpeed *= drag;
      if (Math.abs(this.carSpeed) < 0.12) this.carSpeed = 0;
    }

    // Left (A) & Right (D) Steering
    let steerTarget = 0;
    if (input.left) steerTarget += 1;
    if (input.right) steerTarget -= 1;
    this.carSteer = THREE.MathUtils.lerp(this.carSteer, steerTarget, Math.min(1, dt * 11));

    // Visibly turn the car's front wheels left & right!
    for (let i = 0; i < v.frontWheels.length; i++) {
      v.frontWheels[i].rotation.y = this.carSteer * 0.44;
    }

    // Apply realistic ackermann-like yaw rate (reverses turn sign smoothly when backing up in Reverse!)
    if (Math.abs(this.carSpeed) > 0.25) {
      const speedFactor = THREE.MathUtils.clamp(Math.abs(this.carSpeed) / 11.0, 0.28, 1.0);
      const dirSign = this.carSpeed >= 0 ? 1 : -1;
      const turnRate = 2.35;
      this.carRotY += this.carSteer * turnRate * speedFactor * dirSign * dt;
    }

    const fwdX = Math.sin(this.carRotY);
    const fwdZ = Math.cos(this.carRotY);

    this.velocity.set(fwdX * this.carSpeed, 0, fwdZ * this.carSpeed);

    const carPos = v.group.position;
    carPos.x += this.velocity.x * dt;
    carPos.z += this.velocity.z * dt;
    carPos.y = 0;

    // Resolve building collisions so the car bounces/slides off skyscraper walls instead of clipping!
    const colProbe = new THREE.Vector3(carPos.x, 0.4, carPos.z);
    const col = this.city.resolveCharacter(colProbe, this.velocity, 1.45, 1.5);
    carPos.x = colProbe.x;
    carPos.z = colProbe.z;

    if (col.hitWall) {
      // Scrape / bounce speed reduction on wall hit
      const vn = this.velocity.x * col.wallNormal.x + this.velocity.z * col.wallNormal.z;
      if (vn < 0) {
        this.carSpeed *= 0.45;
      }
    }

    v.group.rotation.y = this.carRotY;
    // Subtle chassis body roll into high-speed corners!
    v.group.rotation.z = THREE.MathUtils.lerp(
      v.group.rotation.z,
      -this.carSteer * THREE.MathUtils.clamp(this.carSpeed / 28, -0.8, 1) * 0.055,
      Math.min(1, dt * 10)
    );

    this.candidateAnchor = null;
    this.candidatePerch = null;

    this._syncPlayerToDriverSeat();
    this._syncRig(dt, 'driving');
  }

  update(dt, input, cameraPos, cameraForward, onTrickCallback = null) {
    dt = Math.min(dt, 0.035);

    // Handle active Car Driving Mode!
    if (this.isDrivingCar) {
      this._simulateCarDriving(dt, input);
      return;
    }

    if (this.swingCooldown > 0) this.swingCooldown -= dt;
    if (this.perchLandingWindow > 0) this.perchLandingWindow -= dt;
    if (this.parryTimer > 0) this.parryTimer -= dt;
    if (this.carVaultTimer > 0) this.carVaultTimer -= dt;

    const camFwdHoriz = new THREE.Vector3(cameraForward.x, 0, cameraForward.z);
    if (camFwdHoriz.lengthSq() < 1e-4) camFwdHoriz.set(0, 0, -1);
    camFwdHoriz.normalize();
    const camRightHoriz = new THREE.Vector3(-camFwdHoriz.z, 0, camFwdHoriz.x);

    const moveInput = new THREE.Vector3();
    if (input.forward) moveInput.add(camFwdHoriz);
    if (input.backward) moveInput.sub(camFwdHoriz);
    if (input.right) moveInput.add(camRightHoriz);
    if (input.left) moveInput.sub(camRightHoriz);
    const hasMove = moveInput.lengthSq() > 0.01;
    if (hasMove) moveInput.normalize();

    const travelDir = this.velocity.lengthSq() > 9
      ? new THREE.Vector3(this.velocity.x, 0, this.velocity.z).normalize()
      : (hasMove ? moveInput : camFwdHoriz);

    this.candidateAnchor = this.city.findWebAnchor(this.position, travelDir, 90, 'any', camRightHoriz);
    this.candidateLeftAnchor = this.city.findWebAnchor(this.position, travelDir, 90, 'left', camRightHoriz);
    this.candidateRightAnchor = this.city.findWebAnchor(this.position, travelDir, 90, 'right', camRightHoriz);
    this.candidatePerch = this.city.findPerchTarget(this.position, cameraPos, cameraForward, 84);

    if (input.consumeJustPressed('ControlLeft') && this.grounded) {
      this.streetWalkMode = !this.streetWalkMode;
      this.perched = false;
    }

    if (input.consumeJustPressed('KeyT') && !this.grounded && !this.isSwinging && !this.isWallRunning) {
      const trickName = this.rig.triggerAirTrick();
      if (onTrickCallback) onTrickCallback(trickName);
    }

    if (this.isTumblingOffLedge) {
      if (input.consumeJustPressed('Space') || input.consumeJustPressed('KeyX')) {
        const recoverPt = this.candidatePerch ? this.candidatePerch.point : this.lastSafeRoofPoint;
        this.startPointZip(recoverPt, false, true);
      }
    }

    if (!this.isTumblingOffLedge && input.consumeJustPressed('KeyX') && this.candidatePerch) {
      const isNarrowPassThrough =
        input.forward &&
        (this.candidatePerch.label === 'FIRE ESCAPE' || this.candidatePerch.label === 'ANTENNA');
      this.startPointZip(this.candidatePerch.point, isNarrowPassThrough, false);
    }

    if (this.dodgeTimer > 0) {
      this.dodgeTimer -= dt;
      this.velocity.y -= 24 * dt;
      this.position.addScaledVector(this.velocity, dt);
      const col = this.city.resolveCharacter(this.position, this.velocity);
      this.grounded = col.grounded;
      this.onRoof = col.onRoof;
      this._syncRig(dt, 'dodge');
      return;
    }

    if (this.isZipping) {
      this.zipTimer -= dt;
      const dist = this.position.distanceTo(this.zipTarget);
      if (dist < 1.55 || this.zipTimer <= 0) {
        this.isZipping = false;
        if (this.zipThrough) {
          this.position.copy(this.zipTarget).add(new THREE.Vector3(0, 0.5, 0));
          this.grounded = false;
          this.perched = false;
          const boostDir = new THREE.Vector3(this.velocity.x, 0, this.velocity.z).normalize();
          this.velocity.set(boostDir.x * 27, 9.5, boostDir.z * 27);
        } else {
          this.position.copy(this.zipTarget);
          this.velocity.set(0, 0, 0);
          this.grounded = true;
          this.perched = true;
          this.perchLandingWindow = 0.45;
        }
      } else {
        this.position.addScaledVector(this.velocity, dt);
      }
      this._syncRig(dt, 'air');
      return;
    }

    // Independent Left [Q] & Right [E] Manual Web-Shooters + Smart Pendulum Web-Swing [Shift]
    if (!this.isWallRunning && !this.isTumblingOffLedge && !input.aiming) {
      if (input.leftWeb && !this.leftAnchor && this.swingCooldown <= 0) {
        const anc = this.candidateLeftAnchor || this.candidateAnchor;
        if (anc && (!this.grounded || this.velocity.lengthSq() > 16)) {
          this._liftOffIfGrounded();
          this.leftAnchor = anc.point.clone();
          this.leftRopeLen = Math.max(this.position.distanceTo(this.leftAnchor) * 0.96, 8.0);
          this.isSwinging = true;
          this.swingSource = 'manual';
          this.swingTime = 0;
          this.sound.playThwip(0.96);
        }
      }
      if (!input.leftWeb && this.swingSource === 'manual' && this.leftAnchor) {
        this._releaseSwingWithMomentum(false, 'left');
      }

      if (input.rightWeb && !this.rightAnchor && !this.grounded && this.swingCooldown <= 0) {
        const anc = this.candidateRightAnchor || this.candidateAnchor;
        if (anc) {
          this.rightAnchor = anc.point.clone();
          this.rightRopeLen = Math.max(this.position.distanceTo(this.rightAnchor) * 0.96, 8.0);
          this.isSwinging = true;
          this.swingSource = 'manual';
          this.swingTime = 0;
          this.sound.playThwip(1.06);
        }
      }
      if (!input.rightWeb && this.swingSource === 'manual' && this.rightAnchor) {
        this._releaseSwingWithMomentum(false, 'right');
      }

      if (input.swing && !this.isSwinging && this.swingCooldown <= 0 && this.candidateAnchor) {
        this._liftOffIfGrounded();
        const pt = this.candidateAnchor.point.clone();
        const toAnc = new THREE.Vector3().subVectors(pt, this.position);
        const sideDot = toAnc.x * camRightHoriz.x + toAnc.z * camRightHoriz.z;
        const len = Math.max(this.position.distanceTo(pt) * 0.96, 8.0);
        if (sideDot < 0) {
          this.leftAnchor = pt;
          this.leftRopeLen = len;
        } else {
          this.rightAnchor = pt;
          this.rightRopeLen = len;
        }
        this.isSwinging = true;
        this.swingSource = 'smart';
        this.swingTime = 0;
        this.sound.playThwip(0.98 + Math.random() * 0.12);
      }

      if (!input.swing && this.swingSource === 'smart' && this.isSwinging) {
        this._releaseSwingWithMomentum(false, 'both');
      }
    }

    // Jump / Car Vault / Release Kick / Wall-Kick / Point-Launch [Space]
    if (input.consumeJustPressed('Space')) {
      if (this.isSwinging) {
        this._releaseSwingWithMomentum(true, 'both');
      } else if (this.isWallRunning) {
        this.isWallRunning = false;
        this.velocity.addScaledVector(this.wallNormal, 15.0);
        this.velocity.y = 15.0;
        this.swingCooldown = 0.06;
      } else if (this.grounded) {
        this.grounded = false;
        // Parkour car-vault if jumping over a car, otherwise superhuman leap!
        const hitCar = (hasMove && this.streetLife) ? this.streetLife.findVaultableVehicle(this.position, moveInput) : null;
        if (hitCar) {
          this.carVaultTimer = 0.42;
          this.position.y += 0.85;
          this.velocity.set(moveInput.x * 16.5, 8.2, moveInput.z * 16.5);
        } else if (this.perched || this.perchLandingWindow > 0) {
          this.perched = false;
          this.velocity.copy(camFwdHoriz).multiplyScalar(30.5);
          this.velocity.y = 16.0;
          this.sound.playThwip(1.3);
        } else {
          this.velocity.y = 14.5;
          if (hasMove) {
            this.velocity.x += moveInput.x * 5.0;
            this.velocity.z += moveInput.z * 5.0;
          }
          this.streetWalkMode = false;
        }
      }
    }

    // 2x Sub-Stepped Physics Integration (smooth & CPU-light!)
    const substeps = this.isSwinging ? 3 : 2;
    const subDt = dt / substeps;

    for (let step = 0; step < substeps; step++) {
      if (this.isSwinging && (this.leftAnchor || this.rightAnchor)) {
        this._simulatePendulumSwing(subDt, input, moveInput, camFwdHoriz);
      } else if (this.isWallRunning) {
        this._simulateWallRun(subDt, input, camFwdHoriz);
      } else if (this.grounded) {
        this._simulateGroundMovement(subDt, moveInput, hasMove, input.aiming);
      } else {
        this._simulateFreeAir(subDt, input, moveInput, hasMove);
      }

      const col = this.city.resolveCharacter(this.position, this.velocity);
      this.grounded = col.grounded;
      this.onRoof = col.onRoof;
      this.nearLedge = col.nearLedge;

      if (this.onRoof && !this.nearLedge) {
        this.lastSafeRoofPoint.copy(this.position);
      }

      if (this.grounded) {
        this.velocity.y = 0;
        this.leftAnchor = null;
        this.rightAnchor = null;
        this.isSwinging = false;
        this.isDiving = false;
        this.isWallRunning = false;
        this.isTumblingOffLedge = false;
      } else if (col.hitWall && col.wallCollider && col.wallCollider.isBuilding && !this.isTumblingOffLedge) {
        if ((input.forward || input.swing) && this.position.y < col.wallCollider.maxY - 0.6) {
          this.detachWeb();
          this.isDiving = false;
          this.isWallRunning = true;
          this.wallNormal.copy(col.wallNormal);
          this.wallCollider = col.wallCollider;
        } else {
          const vn = this.velocity.dot(col.wallNormal);
          if (vn < 0) {
            this.velocity.addScaledVector(col.wallNormal, -vn);
          }
        }
      }
    }

    let mode = 'idle';
    if (this.isTumblingOffLedge) mode = 'tumble';
    else if (this.parryTimer > 0) mode = 'parry';
    else if (this.carVaultTimer > 0) mode = 'carvault';
    else if (this.isSwinging) mode = 'swing';
    else if (this.isWallRunning) mode = 'wallrun';
    else if (this.isDiving) mode = 'dive';
    else if (!this.grounded) mode = 'air';
    else if (this.perched) mode = 'perch';
    else {
      const hSpeed = Math.hypot(this.velocity.x, this.velocity.z);
      if (hSpeed > 0.35) {
        mode = this.streetWalkMode || hSpeed < 5.2 ? 'walk' : 'run';
      }
    }

    this._syncRig(dt, mode);
  }

  _liftOffIfGrounded() {
    if (this.grounded) {
      this.position.y += 0.65;
      this.velocity.y = Math.max(this.velocity.y, 8.0);
      this.grounded = false;
      this.perched = false;
    }
    this.isDiving = false;
  }

  _simulatePendulumSwing(dt, input, moveInput, camFwdHoriz) {
    this.swingTime += dt;
    const isDualSlingshot = Boolean(this.leftAnchor && this.rightAnchor);

    if (input.forward) {
      if (this.leftAnchor) this.leftRopeLen = Math.max(7.2, this.leftRopeLen - 14.5 * dt);
      if (this.rightAnchor) this.rightRopeLen = Math.max(7.2, this.rightRopeLen - 14.5 * dt);
    } else if (input.backward) {
      if (this.leftAnchor) {
        this.leftRopeLen = Math.min(Math.max(8.5, this.leftAnchor.y - 1.7), this.leftRopeLen + 15.5 * dt);
      }
      if (this.rightAnchor) {
        this.rightRopeLen = Math.min(Math.max(8.5, this.rightAnchor.y - 1.7), this.rightRopeLen + 15.5 * dt);
      }
    }

    this.velocity.y -= 26.5 * dt;

    const steerDir = moveInput.lengthSq() > 0.01 ? moveInput : camFwdHoriz;
    const pumpForce = isDualSlingshot ? 21.0 : 14.2;
    this.velocity.addScaledVector(steerDir, pumpForce * dt);
    this.velocity.multiplyScalar(1.0 - 0.085 * dt);

    this.position.addScaledVector(this.velocity, dt);

    const solveConstraint = (anchor, ropeLen) => {
      const toPlayer = new THREE.Vector3().subVectors(this.position, anchor);
      const dist = toPlayer.length();
      if (dist > ropeLen && dist > 0.01) {
        const radial = toPlayer.divideScalar(dist);
        this.position.copy(anchor).addScaledVector(radial, ropeLen);
        const outward = this.velocity.dot(radial);
        if (outward > 0) {
          this.velocity.addScaledVector(radial, -outward);
          const hSpeed = Math.hypot(this.velocity.x, this.velocity.z);
          if (hSpeed > 6 && hSpeed < 42) {
            this.velocity.multiplyScalar(1.0 + 0.15 * dt);
          }
        }
      }
    };

    if (this.leftAnchor) solveConstraint(this.leftAnchor, this.leftRopeLen);
    if (this.rightAnchor) solveConstraint(this.rightAnchor, this.rightRopeLen);

    if (this.velocity.x * this.velocity.x + this.velocity.z * this.velocity.z > 1.0) {
      const targetYaw = Math.atan2(-this.velocity.x, -this.velocity.z);
      this.yaw = this._lerpAngle(this.yaw, targetYaw, dt * 10.5);
    }

    const activeAnc = this.activeSwingAnchor;
    if (activeAnc && this.position.y > activeAnc.y + 3.2 && this.swingTime > 0.35) {
      this._releaseSwingWithMomentum(false, 'both');
    }
  }

  _releaseSwingWithMomentum(isJumpKick, side = 'both') {
    if (!this.isSwinging) return;
    const isDual = Boolean(this.leftAnchor && this.rightAnchor);
    if (isJumpKick || (side === 'both')) {
      const speed = this.velocity.length();
      if (isJumpKick) {
        const hDir = new THREE.Vector3(this.velocity.x, 0, this.velocity.z);
        if (hDir.lengthSq() > 0.1) hDir.normalize();
        const apexFactor = THREE.MathUtils.clamp((this.velocity.y + 6) / 18, 0.4, 1.3);
        const dualBonus = isDual ? 1.35 : 1.0;
        this.velocity.addScaledVector(hDir, 6.2 * apexFactor * dualBonus);
        this.velocity.y = Math.max(this.velocity.y + 7.0 * apexFactor, 12.2);
      } else if (speed > 14 && this.velocity.y > 0) {
        this.velocity.y += 2.4;
      }
    }
    this.detachWeb(side);
  }

  _simulateWallRun(dt, input, camFwdHoriz) {
    if (!this.wallCollider || (!input.forward && !input.swing)) {
      this.isWallRunning = false;
      return;
    }

    const alongWall = camFwdHoriz.clone().addScaledVector(this.wallNormal, -camFwdHoriz.dot(this.wallNormal));
    const lateralSpeed = alongWall.length() > 0.25 ? 11.2 : 0;
    if (lateralSpeed > 0) alongWall.normalize();

    this.velocity.set(
      alongWall.x * lateralSpeed - this.wallNormal.x * 2.0,
      16.2,
      alongWall.z * lateralSpeed - this.wallNormal.z * 2.0
    );

    this.position.addScaledVector(this.velocity, dt);

    const faceX = lateralSpeed > 0 ? alongWall.x : -this.wallNormal.x;
    const faceZ = lateralSpeed > 0 ? alongWall.z : -this.wallNormal.z;
    this.yaw = this._lerpAngle(this.yaw, Math.atan2(-faceX, -faceZ), dt * 14);

    if (this.position.y >= this.wallCollider.maxY - 0.55) {
      this.isWallRunning = false;
      this.position.y = this.wallCollider.maxY + 0.85;
      this.velocity.set(-this.wallNormal.x * 11.5, 6.5, -this.wallNormal.z * 11.5);
    } else {
      const margin = 0.85;
      const b = this.wallCollider;
      if (
        this.position.x < b.minX - margin ||
        this.position.x > b.maxX + margin ||
        this.position.z < b.minZ - margin ||
        this.position.z > b.maxZ + margin
      ) {
        this.isWallRunning = false;
      }
    }
  }

  _simulateGroundMovement(dt, moveInput, hasMove, aiming) {
    if (hasMove) this.perched = false;

    const targetSpeed = this.streetWalkMode ? 3.5 : 12.6;
    const desiredVx = hasMove ? moveInput.x * targetSpeed : 0;
    const desiredVz = hasMove ? moveInput.z * targetSpeed : 0;

    const alpha = 1.0 - Math.exp(-18.0 * dt);
    this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, desiredVx, alpha);
    this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, desiredVz, alpha);

    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;

    const hSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (!aiming && hSpeed > 0.35) {
      const targetYaw = Math.atan2(-this.velocity.x, -this.velocity.z);
      this.yaw = this._lerpAngle(this.yaw, targetYaw, dt * 14);
    }
  }

  _simulateFreeAir(dt, input, moveInput, hasMove) {
    this.isDiving = input.dive && !this.isTumblingOffLedge && this.position.y > 6;

    if (this.isDiving) {
      this.velocity.y -= 46.0 * dt;
      this.velocity.y = Math.max(this.velocity.y, -58);
      if (hasMove) {
        this.velocity.x += moveInput.x * 12 * dt;
        this.velocity.z += moveInput.z * 12 * dt;
      }
    } else {
      this.velocity.y -= 25.0 * dt;
      this.velocity.y = Math.max(this.velocity.y, -44);
      if (hasMove && !this.isTumblingOffLedge) {
        this.velocity.x += moveInput.x * 14.5 * dt;
        this.velocity.z += moveInput.z * 14.5 * dt;
      }
      this.velocity.x *= 1.0 - 0.13 * dt;
      this.velocity.z *= 1.0 - 0.13 * dt;
    }

    this.position.addScaledVector(this.velocity, dt);

    const hSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (hSpeed > 1.0 && !this.isTumblingOffLedge) {
      const targetYaw = Math.atan2(-this.velocity.x, -this.velocity.z);
      this.yaw = this._lerpAngle(this.yaw, targetYaw, dt * 8.0);
    }
  }

  _syncRig(dt, mode) {
    this.rig.update(dt, {
      position: this.position,
      yaw: this.yaw,
      velocity: this.velocity,
      mode,
      leftAnchor: this.leftAnchor,
      rightAnchor: this.rightAnchor,
      wallNormal: this.wallNormal
    });
  }

  _lerpAngle(a, b, t) {
    let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * Math.min(1, t);
  }
}
