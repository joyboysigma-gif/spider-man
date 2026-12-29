import * as THREE from 'three';

export class StreetLifeSystem {
  constructor(scene, city, sound) {
    this.scene = scene;
    this.city = city;
    this.sound = sound;

    this.vehicles = [];
    this.ejectedDrivers = []; // Drivers thrown out of cars by Spider-Man!
    this.pedestrians = [];
    this.vendors = [];

    this._initSharedNPCAssets();
    this._initTraffic();
    this._initVendors();
    this._initPedestrians();
  }

  _initSharedNPCAssets() {
    const jacketColors = [0x2b2d42, 0x4a5759, 0x6b705c, 0x8d99ae, 0x5f0f40, 0x3d5a80, 0x7f5539];
    this.jacketMats = jacketColors.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 }));
    this.pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e222b, roughness: 0.88 });
    const skinTones = [0xe0ac69, 0xc68642, 0x8d5524, 0xf1c27d];
    this.skinMats = skinTones.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.58 }));

    this.torsoGeo = new THREE.CapsuleGeometry(0.155, 0.30, 5, 8);
    this.headGeo = new THREE.SphereGeometry(0.12, 8, 8);
    this.legGeo = new THREE.CapsuleGeometry(0.065, 0.56, 4, 7);
    this.armGeo = new THREE.CapsuleGeometry(0.052, 0.42, 4, 7);
  }

  _initTraffic() {
    const carSpecs = [
      { color: 0xf5b700, name: 'NYC Yellow Taxi', isTaxi: true },
      { color: 0xf5b700, name: 'NYC Yellow Taxi', isTaxi: true },
      { color: 0x161b22, name: 'Executive Black Sedan', isTaxi: false },
      { color: 0xd8dee9, name: 'Silver SUV', isTaxi: false },
      { color: 0xb91c1c, name: 'Crimson Sports Coupe', isTaxi: false },
      { color: 0x1d3557, name: 'Metro Police Cruiser', isTaxi: false }
    ];

    const bodyGeo = new THREE.BoxGeometry(2.0, 0.76, 4.4);
    const roofGeo = new THREE.BoxGeometry(1.68, 0.08, 1.95);
    const pillarGeo = new THREE.BoxGeometry(0.08, 0.58, 0.08);
    const doorGeo = new THREE.BoxGeometry(0.09, 0.68, 1.18);
    doorGeo.translate(0, 0, -0.59); // Hinged at front edge so driver door swings open realistically!

    const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.22, 10);
    wheelGeo.rotateZ(Math.PI / 2);
    const headLightGeo = new THREE.BoxGeometry(0.32, 0.16, 0.08);

    // Semi-translucent tinted glass cabin so you see the driver inside (and Spider-Man at the wheel!)
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x101a26,
      roughness: 0.1,
      metalness: 0.85,
      transparent: true,
      opacity: 0.52
    });
    const interiorMat = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.9 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x121417, roughness: 0.85 });
    const headMat = new THREE.MeshBasicMaterial({ color: 0xfff5d6 });
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2222 });
    const taxiSignMat = new THREE.MeshBasicMaterial({ color: 0xffe89e });

    const carMats = carSpecs.map(
      (s) => new THREE.MeshStandardMaterial({
        color: s.color,
        roughness: 0.22,
        metalness: 0.58
      })
    );

    const half = this.city.halfExtent;
    const pitch = this.city.pitch;

    // 3 cars per avenue/street direction for fluid traffic & locked high FPS
    for (let laneIdx = 1; laneIdx < this.city.gridCount; laneIdx++) {
      const roadCoord = -half + laneIdx * pitch;

      for (let k = 0; k < 3; k++) {
        const dirZ = k % 2 === 0 ? 1 : -1;
        const laneOffsetX = dirZ > 0 ? 3.6 : -3.6;
        const zPos = -half + ((k * 167 + laneIdx * 61) % (half * 2));
        const mIdx1 = (laneIdx + k) % carSpecs.length;
        this._spawnVehicle({
          x: roadCoord + laneOffsetX,
          z: zPos,
          axis: 'z',
          dir: dirZ,
          speed: 11 + (k % 3) * 2.5,
          matIdx: mIdx1,
          carName: carSpecs[mIdx1].name,
          isTaxi: carSpecs[mIdx1].isTaxi,
          carMats, bodyGeo, roofGeo, pillarGeo, doorGeo, interiorMat,
          wheelGeo, tireMat, headLightGeo, glassMat, headMat, tailMat, taxiSignMat
        });

        const dirX = k % 2 === 0 ? -1 : 1;
        const laneOffsetZ = dirX > 0 ? 3.6 : -3.6;
        const xPos = -half + ((k * 181 + laneIdx * 83) % (half * 2));
        const mIdx2 = (laneIdx + k + 1) % carSpecs.length;
        this._spawnVehicle({
          x: xPos,
          z: roadCoord + laneOffsetZ,
          axis: 'x',
          dir: dirX,
          speed: 10 + ((k + 1) % 3) * 2.4,
          matIdx: mIdx2,
          carName: carSpecs[mIdx2].name,
          isTaxi: carSpecs[mIdx2].isTaxi,
          carMats, bodyGeo, roofGeo, pillarGeo, doorGeo, interiorMat,
          wheelGeo, tireMat, headLightGeo, glassMat, headMat, tailMat, taxiSignMat
        });
      }
    }
  }

  _spawnVehicle(cfg) {
    const group = new THREE.Group();
    const paintMat = cfg.carMats[cfg.matIdx];

    const body = new THREE.Mesh(cfg.bodyGeo, paintMat);
    body.position.y = 0.60;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // Steering wheel & seat interior block
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.35, 1.5), cfg.interiorMat);
    seat.position.set(0, 0.85, -0.1);
    group.add(seat);

    // Translucent glass greenhouse + solid painted roof cap
    const cabinGlass = new THREE.Mesh(new THREE.BoxGeometry(1.70, 0.56, 2.15), cfg.glassMat);
    cabinGlass.position.set(0, 1.24, -0.15);
    group.add(cabinGlass);

    const roofCap = new THREE.Mesh(cfg.roofGeo, paintMat);
    roofCap.position.set(0, 1.54, -0.15);
    group.add(roofCap);

    // Hinged Driver-Side Door (Left side of car is +X when facing +Z front!)
    const doorPivot = new THREE.Group();
    doorPivot.position.set(1.01, 0.66, 0.58);
    const doorMesh = new THREE.Mesh(cfg.doorGeo, paintMat);
    doorPivot.add(doorMesh);
    group.add(doorPivot);

    // Visible Driver NPC sitting inside the car (hidden once thrown out!)
    const driverSeatNpc = new THREE.Group();
    driverSeatNpc.position.set(0.42, 0.96, 0.05);
    const dTorso = new THREE.Mesh(this.torsoGeo, this.jacketMats[cfg.matIdx % this.jacketMats.length]);
    const dHead = new THREE.Mesh(this.headGeo, this.skinMats[cfg.matIdx % this.skinMats.length]);
    dHead.position.y = 0.34;
    driverSeatNpc.add(dTorso, dHead);
    group.add(driverSeatNpc);

    // 4 Wheels (Front wheels stored so they visibly steer left/right when driving!)
    const frontWheels = [];
    for (const wx of [-0.96, 0.96]) {
      for (const wz of [-1.35, 1.35]) {
        const wPivot = new THREE.Group();
        wPivot.position.set(wx, 0.34, wz);
        const w = new THREE.Mesh(cfg.wheelGeo, cfg.tireMat);
        wPivot.add(w);
        group.add(wPivot);
        if (wz > 0) frontWheels.push(wPivot);
      }
    }

    if (cfg.isTaxi) {
      const medallion = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.18, 0.28), cfg.taxiSignMat);
      medallion.position.set(0, 1.66, -0.15);
      group.add(medallion);
    }

    for (const sx of [-0.66, 0.66]) {
      const hl = new THREE.Mesh(cfg.headLightGeo, cfg.headMat);
      hl.position.set(sx, 0.65, 2.21);
      const tl = new THREE.Mesh(cfg.headLightGeo, cfg.tailMat);
      tl.position.set(sx, 0.67, -2.21);
      group.add(hl, tl);
    }

    group.position.set(cfg.x, 0, cfg.z);
    if (cfg.axis === 'z') {
      group.rotation.y = cfg.dir > 0 ? 0 : Math.PI;
    } else {
      group.rotation.y = cfg.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    }

    this.scene.add(group);
    this.vehicles.push({
      group,
      carName: cfg.carName,
      doorPivot,
      doorAngle: 0,
      targetDoorAngle: 0,
      driverSeatNpc,
      hasNpcDriver: true,
      isPlayerDriven: false,
      abandonedByPlayer: false,
      frontWheels,
      matIdx: cfg.matIdx,
      axis: cfg.axis,
      dir: cfg.dir,
      baseSpeed: cfg.speed,
      curSpeed: cfg.speed
    });
  }

  /**
   * Finds the closest street vehicle Spider-Man can carjack or hop into ([F])!
   */
  findHijackableVehicle(playerPos, maxDist = 4.9) {
    if (playerPos.y > 3.2) return null;
    let best = null;
    let bestDist = maxDist;
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v.isPlayerDriven) continue;
      const d = v.group.position.distanceTo(playerPos);
      if (d < bestDist) {
        bestDist = d;
        best = v;
      }
    }
    return best;
  }

  /**
   * Swings the car door open, rips the NPC driver out of the seat, throws them flying onto the street,
   * and hands full WASD driving control of the vehicle to Spider-Man!
   */
  hijackVehicle(vehicle) {
    vehicle.isPlayerDriven = true;
    vehicle.curSpeed = 0;
    vehicle.targetDoorAngle = 1.18; // swing driver door wide open!

    // Close door automatically after 0.45s once Spider-Man hops into the seat
    setTimeout(() => {
      vehicle.targetDoorAngle = 0;
    }, 450);

    if (vehicle.hasNpcDriver) {
      vehicle.hasNpcDriver = false;
      vehicle.driverSeatNpc.visible = false;
      this._spawnEjectedDriver(vehicle);
      this.sound.playImpact(false);
      return `THREW DRIVER OUT — DRIVING ${vehicle.carName.toUpperCase()}! (WASD TO DRIVE · F TO EXIT)`;
    }

    this.sound.playVendorChime();
    return `DRIVING ${vehicle.carName.toUpperCase()}! (WASD TO DRIVE · F TO EXIT)`;
  }

  releasePlayerVehicle(vehicle) {
    if (!vehicle) return;
    vehicle.isPlayerDriven = false;
    vehicle.abandonedByPlayer = true;
    vehicle.curSpeed = 0;
    vehicle.targetDoorAngle = 0.95;
    setTimeout(() => {
      vehicle.targetDoorAngle = 0;
    }, 550);
  }

  _spawnEjectedDriver(vehicle) {
    const carPos = vehicle.group.position;
    const carRot = vehicle.group.rotation.y;
    // Left (driver-side) outward vector in world space: (+cos(carRot), 0, -sin(carRot))
    const sideX = Math.cos(carRot);
    const sideZ = -Math.sin(carRot);

    const npc = new THREE.Group();
    npc.position.set(carPos.x + sideX * 1.45, 1.15, carPos.z + sideZ * 1.45);

    const bodyPivot = new THREE.Group();
    npc.add(bodyPivot);

    const torso = new THREE.Mesh(this.torsoGeo, this.jacketMats[vehicle.matIdx % this.jacketMats.length]);
    torso.position.y = 1.05;
    const head = new THREE.Mesh(this.headGeo, this.skinMats[vehicle.matIdx % this.skinMats.length]);
    head.position.y = 1.48;

    const legL = new THREE.Mesh(this.legGeo, this.pantsMat);
    legL.position.set(-0.09, 0.38, 0);
    const legR = new THREE.Mesh(this.legGeo, this.pantsMat);
    legR.position.set(0.09, 0.38, 0);

    const armL = new THREE.Mesh(this.armGeo, this.jacketMats[vehicle.matIdx % this.jacketMats.length]);
    armL.position.set(-0.22, 1.08, 0);
    armL.rotation.z = 0.85;
    const armR = new THREE.Mesh(this.armGeo, this.jacketMats[vehicle.matIdx % this.jacketMats.length]);
    armR.position.set(0.22, 1.08, 0);
    armR.rotation.z = -0.85;

    bodyPivot.add(torso, head, legL, legR, armL, armR);
    this.scene.add(npc);

    this.ejectedDrivers.push({
      group: npc,
      bodyPivot,
      legL,
      legR,
      armL,
      armR,
      pos: npc.position,
      // Hurl the driver flying out the door onto the sidewalk/pavement!
      vel: new THREE.Vector3(sideX * 8.8 - Math.sin(carRot) * 2.2, 5.2, sideZ * 8.8 - Math.cos(carRot) * 2.2),
      spin: new THREE.Vector3((Math.random() - 0.5) * 10, 6, -9),
      state: 'flying', // 'flying' -> 'down' -> 'fleeing'
      timer: 0,
      fleeDir: new THREE.Vector3(sideX, 0, sideZ).normalize(),
      life: 9.0
    });
  }

  findVaultableVehicle(playerPos, moveDir) {
    const aheadX = playerPos.x + moveDir.x * 1.35;
    const aheadZ = playerPos.z + moveDir.z * 1.35;
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v.isPlayerDriven) continue;
      const cp = v.group.position;
      const halfX = 1.6;
      const halfZ = 1.6;
      if (Math.abs(aheadX - cp.x) < halfX && Math.abs(aheadZ - cp.z) < halfZ) {
        return v;
      }
    }
    return null;
  }

  _initVendors() {
    const cartMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.28, metalness: 0.85 });
    const canopyBlue = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.65 });
    const canopyYellow = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.65 });
    const menuGlow = new THREE.MeshBasicMaterial({ color: 0xffedd5 });
    const apronMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.8 });

    const spots = this.city.vendorSpots.slice(0, 9);
    const names = [
      "Sal's Midtown Hot Dogs",
      "Queens Pretzel & Espresso Cart",
      "Delancey Street Halal & Dogs",
      "Broadway Roasted Nuts & Coffee"
    ];

    spots.forEach((pt, idx) => {
      const group = new THREE.Group();
      group.position.copy(pt);

      const cart = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.15, 1.05), cartMat);
      cart.position.y = 0.65;
      group.add(cart);

      const sign = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.28, 0.08), menuGlow);
      sign.position.set(0, 1.32, 0.52);
      group.add(sign);

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.5, 6), cartMat);
      pole.position.set(-0.4, 1.4, 0);
      group.add(pole);

      const umbrella = new THREE.Mesh(
        new THREE.ConeGeometry(1.55, 0.55, 8),
        idx % 2 === 0 ? canopyBlue : canopyYellow
      );
      umbrella.position.set(-0.4, 2.75, 0);
      group.add(umbrella);

      const vendorNpc = new THREE.Group();
      vendorNpc.position.set(0.2, 0, -0.82);
      const torso = new THREE.Mesh(this.torsoGeo, apronMat);
      torso.position.y = 1.14;
      const head = new THREE.Mesh(this.headGeo, this.skinMats[idx % this.skinMats.length]);
      head.position.y = 1.60;
      const legs = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.8, 0.2), canopyBlue);
      legs.position.y = 0.4;
      vendorNpc.add(legs, torso, head);
      group.add(vendorNpc);

      this.scene.add(group);
      this.vendors.push({
        group,
        vendorNpc,
        pos: pt.clone(),
        title: names[idx % names.length],
        cooldown: 0
      });
    });
  }

  _initPedestrians() {
    const half = this.city.halfExtent;
    const pitch = this.city.pitch;
    const swOffset = this.city.blockSize / 2 + 1.25;

    let count = 0;
    for (let ix = 1; ix < this.city.gridCount - 1; ix++) {
      for (let iz = 1; iz < this.city.gridCount - 1; iz++) {
        const cx = -half + pitch * (ix + 0.5);
        const cz = -half + pitch * (iz + 0.5);

        for (let p = 0; p < 2; p++) {
          const ped = new THREE.Group();
          const torso = new THREE.Mesh(this.torsoGeo, this.jacketMats[count % this.jacketMats.length]);
          torso.position.y = 1.08;

          const head = new THREE.Mesh(this.headGeo, this.skinMats[count % this.skinMats.length]);
          head.position.y = 1.52;

          const legL = new THREE.Mesh(this.legGeo, this.pantsMat);
          legL.position.set(-0.085, 0.4, 0);
          const legR = new THREE.Mesh(this.legGeo, this.pantsMat);
          legR.position.set(0.085, 0.4, 0);

          ped.add(torso, head, legL, legR);

          const corner = (count + p) % 4;
          const waypoints = [
            new THREE.Vector3(cx - swOffset, 0.24, cz - swOffset),
            new THREE.Vector3(cx + swOffset, 0.24, cz - swOffset),
            new THREE.Vector3(cx + swOffset, 0.24, cz + swOffset),
            new THREE.Vector3(cx - swOffset, 0.24, cz + swOffset)
          ];

          ped.position.copy(waypoints[corner]).lerp(waypoints[(corner + 1) % 4], Math.random());
          this.scene.add(ped);

          this.pedestrians.push({
            group: ped,
            legL,
            legR,
            waypoints,
            nextWp: (corner + 1) % 4,
            speed: 1.35 + (count % 5) * 0.18,
            phase: Math.random() * 6.28,
            waveTimer: 0
          });
          count++;
        }
      }
    }
  }

  getInteractionCandidate(playerPos, isGrounded, isDriving) {
    if (isDriving) return null;

    // 1. Carjacking & Driving Prompt near any street vehicle!
    const car = this.findHijackableVehicle(playerPos, 4.9);
    if (car) {
      return {
        type: 'hijack_car',
        vehicle: car,
        prompt: car.hasNpcDriver
          ? `[F] Throw Driver Out & Drive ${car.carName}`
          : `[F] Jump In & Drive ${car.carName}`
      };
    }

    if (!isGrounded || playerPos.y > 2.5) return null;

    // 2. Street Food Vendors
    for (let i = 0; i < this.vendors.length; i++) {
      const v = this.vendors[i];
      if (v.cooldown <= 0 && v.pos.distanceTo(playerPos) < 3.6) {
        return {
          type: 'vendor',
          vendor: v,
          prompt: `[F] Buy Hot Dog & Coffee (${v.title}) — Restore Integrity`
        };
      }
    }

    // 3. Friendly Pedestrians
    for (let i = 0; i < this.pedestrians.length; i++) {
      const p = this.pedestrians[i];
      if (p.waveTimer <= 0 && p.group.position.distanceTo(playerPos) < 2.6) {
        return {
          type: 'pedestrian',
          pedestrian: p,
          prompt: '[F] Greet New Yorker / High-Five'
        };
      }
    }

    return null;
  }

  executeInteraction(candidate) {
    if (!candidate) return null;
    if (candidate.type === 'vendor') {
      candidate.vendor.cooldown = 12;
      this.sound.playVendorChime();
      return {
        heal: 45,
        focusGain: 50,
        toast: `"Hot dog on the house, Spidey! Keep Manhattan safe!" (+Integrity & Focus)`
      };
    }
    if (candidate.type === 'pedestrian') {
      candidate.pedestrian.waveTimer = 3.5;
      this.sound.playVendorChime();
      const quotes = [
        '"Yo, it\'s really Spider-Man!"',
        '"Careful up there—street syndicate crews are on every roof!"',
        '"Wait till the Daily Bugle sees Spider-Man driving down Broadway!"',
        '"Thanks for watching out for the neighborhood, Spidey!"'
      ];
      return {
        heal: 0,
        focusGain: 15,
        toast: quotes[Math.floor(Math.random() * quotes.length)]
      };
    }
    return null;
  }

  update(dt, playerPos, drivenVehicle = null) {
    const half = this.city.halfExtent + 20;

    // 1. Update Traffic & Hinged Car Doors
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      const pos = v.group.position;

      // Smoothly animate driver-side door swing
      v.doorAngle = THREE.MathUtils.lerp(v.doorAngle, v.targetDoorAngle, Math.min(1, dt * 14));
      v.doorPivot.rotation.y = v.doorAngle;

      if (v.isPlayerDriven) {
        v.group.visible = true;
        continue;
      }

      // Distance culling beyond 125m for silky-smooth FPS!
      const distSq = pos.distanceToSquared(playerPos);
      v.group.visible = distSq < 15625;
      if (!v.group.visible) continue;

      if (v.abandonedByPlayer) {
        // Parked where Spider-Man hopped out! Bump gently if hit by another car
        continue;
      }

      // If player's driven car bumps into an AI car, nudge AI car aside!
      if (drivenVehicle) {
        const dCar = pos.distanceTo(drivenVehicle.group.position);
        if (dCar < 3.6 && dCar > 0.01) {
          const push = new THREE.Vector3().subVectors(pos, drivenVehicle.group.position).setY(0).normalize();
          pos.addScaledVector(push, (3.6 - dCar) * 0.85);
        }
      }

      let targetSpeed = v.baseSpeed;
      if (playerPos.y < 2.6 && distSq < 110) {
        // Slow down when Spider-Man approaches so it's effortless to carjack or cross!
        const dx = playerPos.x - pos.x;
        const dz = playerPos.z - pos.z;
        const ahead = v.axis === 'z' ? dz * v.dir : dx * v.dir;
        const lateral = v.axis === 'z' ? Math.abs(dx) : Math.abs(dz);
        if ((ahead > -1.5 && ahead < 10.0 && lateral < 3.4) || distSq < 28) {
          targetSpeed = 0;
        }
      }

      v.curSpeed = THREE.MathUtils.lerp(v.curSpeed, targetSpeed, dt * 6.5);
      if (v.axis === 'z') {
        pos.z += v.dir * v.curSpeed * dt;
        if (pos.z > half) pos.z = -half;
        if (pos.z < -half) pos.z = half;
      } else {
        pos.x += v.dir * v.curSpeed * dt;
        if (pos.x > half) pos.x = -half;
        if (pos.x < -half) pos.x = half;
      }
    }

    // 2. Update Ejected Car Drivers (ragdoll tumble onto pavement -> get up -> scramble away!)
    for (let i = this.ejectedDrivers.length - 1; i >= 0; i--) {
      const d = this.ejectedDrivers[i];
      d.life -= dt;
      if (d.life <= 0) {
        this.scene.remove(d.group);
        this.ejectedDrivers.splice(i, 1);
        continue;
      }

      if (d.state === 'flying') {
        d.vel.y -= 24 * dt;
        d.pos.addScaledVector(d.vel, dt);
        d.bodyPivot.rotation.x += d.spin.x * dt;
        d.bodyPivot.rotation.y += d.spin.y * dt;
        d.bodyPivot.rotation.z += d.spin.z * dt;

        if (d.pos.y <= 0.24) {
          d.pos.y = 0.24;
          if (Math.abs(d.vel.y) > 2.2) {
            d.vel.y = -d.vel.y * 0.32; // bounce on asphalt!
            d.vel.x *= 0.55;
            d.vel.z *= 0.55;
          } else {
            d.state = 'down';
            d.timer = 0.9;
            d.bodyPivot.rotation.set(-Math.PI / 2, 0, 0.2);
            d.bodyPivot.position.y = -0.5;
          }
        }
      } else if (d.state === 'down') {
        d.timer -= dt;
        if (d.timer <= 0) {
          d.state = 'fleeing';
          d.bodyPivot.rotation.set(0, 0, 0);
          d.bodyPivot.position.y = 0;
        }
      } else {
        // Scramble away down the street waving arms!
        d.pos.addScaledVector(d.fleeDir, 4.8 * dt);
        d.group.rotation.y = Math.atan2(d.fleeDir.x, d.fleeDir.z);
        const t = d.life * 16;
        d.legL.rotation.x = Math.sin(t) * 0.7;
        d.legR.rotation.x = -Math.sin(t) * 0.7;
        d.armL.rotation.x = Math.cos(t) * 0.6;
        d.armR.rotation.x = -Math.cos(t) * 0.6;
      }
    }

    // 3. Update Vendors
    for (let i = 0; i < this.vendors.length; i++) {
      const v = this.vendors[i];
      v.group.visible = v.pos.distanceToSquared(playerPos) < 15625;
      if (v.cooldown > 0) v.cooldown -= dt;
    }

    // 4. Update Pedestrians (cull visibility > 95m for smooth FPS)
    for (let i = 0; i < this.pedestrians.length; i++) {
      const p = this.pedestrians[i];
      const pos = p.group.position;
      const distSq = pos.distanceToSquared(playerPos);
      p.group.visible = distSq < 9025;
      if (!p.group.visible) continue;

      // Step aside quickly if Spider-Man drives close by!
      if (drivenVehicle && distSq < 36) {
        const away = new THREE.Vector3().subVectors(pos, playerPos).setY(0).normalize();
        pos.addScaledVector(away, 5.5 * dt);
        continue;
      }

      if (p.waveTimer > 0) {
        p.waveTimer -= dt;
        p.group.lookAt(playerPos.x, pos.y, playerPos.z);
        p.legL.rotation.x = 0;
        p.legR.rotation.x = 0;
        continue;
      }

      const target = p.waypoints[p.nextWp];
      const toWp = new THREE.Vector3().subVectors(target, pos);
      toWp.y = 0;
      const d = toWp.length();
      if (d < 0.45) {
        p.nextWp = (p.nextWp + 1) % p.waypoints.length;
      } else {
        toWp.divideScalar(d);
        pos.addScaledVector(toWp, p.speed * dt);
        p.group.rotation.y = Math.atan2(toWp.x, toWp.z);

        p.phase += dt * p.speed * 4.5;
        const swing = Math.sin(p.phase) * 0.45;
        p.legL.rotation.x = swing;
        p.legR.rotation.x = -swing;
      }
    }
  }
}
