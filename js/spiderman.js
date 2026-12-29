import * as THREE from 'three';
import { createDynamicSuitTextureSystem } from './textures.js';

export class SpiderManRig {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.animTime = 0;
    this.attackAnim = { active: false, timer: 0, duration: 0.3, type: 'punch' };
    this.trickAnim = { active: false, timer: 0, style: 0 };
    this.wrinkleTime = 0;

    this.suitTexSys = createDynamicSuitTextureSystem();
    this._buildMaterials();
    this._buildAnatomicalBody();
    this._buildVerletClothSash();
    this._buildDualWebLinesAndWindStreaks();
  }

  _buildMaterials() {
    // High-speed MeshStandardMaterial with micro-fabric normal map & live dirt/scuff maps!
    this.redSuitMat = new THREE.MeshStandardMaterial({
      map: this.suitTexSys.redMap,
      roughnessMap: this.suitTexSys.roughnessMap,
      normalMap: this.suitTexSys.normalMap,
      normalScale: new THREE.Vector2(0.72, 0.72),
      roughness: 0.38,
      metalness: 0.14
    });

    this.navySuitMat = new THREE.MeshStandardMaterial({
      map: this.suitTexSys.navyMap,
      roughnessMap: this.suitTexSys.roughnessMap,
      normalMap: this.suitTexSys.normalMap,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughness: 0.44,
      metalness: 0.2
    });

    this.carbonArmorMat = new THREE.MeshStandardMaterial({
      color: 0x1b2028,
      roughness: 0.24,
      metalness: 0.75
    });

    this.whiteEmblemMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.18,
      metalness: 0.18,
      emissive: 0x1e293b,
      emissiveIntensity: 0.2
    });

    this.lensRimMat = new THREE.MeshStandardMaterial({
      color: 0x07090d,
      roughness: 0.18,
      metalness: 0.82
    });

    this.lensEyeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xe0f2fe,
      emissiveIntensity: 0.42,
      roughness: 0.08,
      metalness: 0.1
    });
  }

  /**
   * Accumulates real-time combat dirt, rooftop dust, and scuff scratches onto Spider-Man's suit!
   */
  addCombatWear(intensity = 1.0) {
    this.suitTexSys.addScuffAndDirt(intensity);
  }

  washSuitInRain() {
    this.suitTexSys.washInRain();
  }

  _buildAnatomicalBody() {
    this.hips = new THREE.Group();
    this.hips.position.y = 0.96;
    this.group.add(this.hips);

    // Sculpted Athletic Pelvis & Glutes
    const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.155, 16, 12), this.navySuitMat);
    pelvis.scale.set(1.06, 0.74, 0.78);
    pelvis.castShadow = true;
    this.hips.add(pelvis);

    // Tactical Crimson Belt & Web-Cartridge Pods
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.158, 0.152, 0.055, 16), this.redSuitMat);
    belt.scale.set(1.05, 1, 0.78);
    belt.position.y = 0.075;
    this.hips.add(belt);

    for (const ang of [-0.6, -0.3, 0.3, 0.6, 2.5, -2.5]) {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.048, 0.022), this.carbonArmorMat);
      pod.position.set(Math.sin(ang) * 0.165, 0.075, -Math.cos(ang) * 0.125);
      pod.rotation.y = -ang;
      this.hips.add(pod);
    }

    // Anatomical V-Taper Torso
    this.torso = new THREE.Group();
    this.torso.position.y = 0.09;
    this.hips.add(this.torso);

    // Core Waist & Ribcage taper
    const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.142, 0.26, 16), this.navySuitMat);
    waist.scale.set(1.04, 1, 0.76);
    waist.position.y = 0.13;
    waist.castShadow = true;
    this.torso.add(waist);

    // Crimson Center Abdominal Panel + Sculpted 6-Pack Muscle Definition!
    const abPanel = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.095, 0.26, 12), this.redSuitMat);
    abPanel.scale.set(0.92, 1, 0.96);
    abPanel.position.set(0, 0.13, -0.022);
    this.torso.add(abPanel);

    for (let row = 0; row < 3; row++) {
      for (const side of [-1, 1]) {
        const abMuscle = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), this.redSuitMat);
        abMuscle.scale.set(1.15, 0.75, 0.55);
        abMuscle.position.set(side * 0.036, 0.06 + row * 0.065, -0.108);
        this.torso.add(abMuscle);
      }
    }

    // Broad Upper Chest & Latissimus Dorsi V-Taper
    const upperChest = new THREE.Mesh(new THREE.SphereGeometry(0.195, 18, 14), this.redSuitMat);
    upperChest.scale.set(1.08, 0.88, 0.72);
    upperChest.position.y = 0.36;
    upperChest.castShadow = true;
    this.torso.add(upperChest);

    // Sculpted Left & Right Pectoral Muscles
    for (const side of [-1, 1]) {
      const pec = new THREE.Mesh(new THREE.SphereGeometry(0.092, 14, 12), this.redSuitMat);
      pec.scale.set(1.12, 0.82, 0.65);
      pec.position.set(side * 0.078, 0.38, -0.095);
      pec.rotation.z = side * -0.12;
      this.torso.add(pec);

      // Latissimus navy side muscle contours
      const lat = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), this.navySuitMat);
      lat.scale.set(0.65, 1.35, 0.88);
      lat.position.set(side * 0.158, 0.31, 0.015);
      lat.rotation.z = side * 0.18;
      this.torso.add(lat);

      // Trapezius shoulder-neck slope
      const trap = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), this.redSuitMat);
      trap.scale.set(1.2, 0.65, 0.85);
      trap.position.set(side * 0.085, 0.50, 0.01);
      trap.rotation.z = side * -0.35;
      this.torso.add(trap);
    }

    // Raised White Tactical Spider Emblems (Front Pectorals & Upper Back)
    this._addSpiderEmblem(-0.146);
    this._addSpiderEmblem(0.138);

    // Sculpted Neck & Masked Head
    this.head = new THREE.Group();
    this.head.position.y = 0.53;
    this.torso.add(this.head);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.078, 0.11, 14), this.redSuitMat);
    neck.position.y = 0.04;
    this.head.add(neck);

    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.128, 20, 18), this.redSuitMat);
    cranium.scale.set(0.90, 1.12, 0.98);
    cranium.position.set(0, 0.16, -0.008);
    cranium.castShadow = true;
    this.head.add(cranium);

    // Sculpted jawline chin contour
    const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.088, 14, 12), this.redSuitMat);
    jaw.scale.set(0.92, 0.95, 1.05);
    jaw.position.set(0, 0.105, -0.032);
    this.head.add(jaw);

    // Expressive Glossy Spider-Man Lenses (facing -Z forward)
    for (const side of [-1, 1]) {
      const rim = new THREE.Mesh(new THREE.SphereGeometry(0.044, 12, 10), this.lensRimMat);
      rim.scale.set(1.15, 0.65, 0.35);
      rim.position.set(side * 0.049, 0.165, -0.114);
      rim.rotation.z = side * -0.30;
      rim.rotation.y = side * 0.28;
      this.head.add(rim);

      const lens = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), this.lensEyeMat);
      lens.scale.set(1.12, 0.56, 0.38);
      lens.position.set(side * 0.049, 0.165, -0.117);
      lens.rotation.copy(rim.rotation);
      this.head.add(lens);
    }

    // Anatomical Muscular Arms & Legs
    this.leftArm = this._createAnatomicalArm(-1);
    this.rightArm = this._createAnatomicalArm(1);
    this.torso.add(this.leftArm.shoulder, this.rightArm.shoulder);

    this.leftLeg = this._createAnatomicalLeg(-1);
    this.rightLeg = this._createAnatomicalLeg(1);
    this.hips.add(this.leftLeg.hip, this.rightLeg.hip);
  }

  _addSpiderEmblem(zOffset) {
    const emblem = new THREE.Group();
    emblem.position.set(0, 0.38, zOffset);

    const thorax = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.055, 6, 8), this.whiteEmblemMat);
    emblem.add(thorax);

    const legAngles = [0.42, 0.82, -0.45, -0.88];
    for (const side of [-1, 1]) {
      for (let i = 0; i < legAngles.length; i++) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.010, 0.009), this.whiteEmblemMat);
        leg.position.set(side * 0.054, (i < 2 ? 0.028 : -0.028), 0);
        leg.rotation.z = side * legAngles[i];
        emblem.add(leg);
      }
    }
    this.torso.add(emblem);
  }

  _createAnatomicalArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.215, 0.44, 0);

    // Rounded Deltoid Muscle Cap
    const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.074, 14, 12), this.redSuitMat);
    deltoid.scale.set(0.95, 1.12, 0.96);
    deltoid.castShadow = true;
    shoulder.add(deltoid);

    // Sculpted Bicep & Tricep Upper Arm
    const upperShaft = new THREE.Mesh(new THREE.CapsuleGeometry(0.050, 0.19, 8, 12), this.navySuitMat);
    upperShaft.position.y = -0.14;
    upperShaft.castShadow = true;
    shoulder.add(upperShaft);

    const bicepBelly = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 10), this.navySuitMat);
    bicepBelly.scale.set(0.88, 1.45, 0.95);
    bicepBelly.position.set(0, -0.13, -0.016);
    shoulder.add(bicepBelly);

    // Red outer shoulder-to-elbow stripe
    const armStripe = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.18, 6, 8), this.redSuitMat);
    armStripe.position.set(side * 0.032, -0.13, 0);
    shoulder.add(armStripe);

    const elbow = new THREE.Group();
    elbow.position.y = -0.27;
    shoulder.add(elbow);

    // Tapered Muscular Forearm
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.036, 0.25, 12), this.redSuitMat);
    forearm.position.y = -0.125;
    forearm.castShadow = true;
    elbow.add(forearm);

    // Mechanical Twin-Nozzle Wrist Web-Shooter
    const shooterCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.041, 0.048, 12), this.carbonArmorMat);
    shooterCuff.position.y = -0.22;
    elbow.add(shooterCuff);

    const nozzle = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.035, 0.024), this.whiteEmblemMat);
    nozzle.position.set(0, -0.23, 0.036); // under-wrist iconic web nozzle
    elbow.add(nozzle);

    // Sculpted Gloved Hand
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 10), this.redSuitMat);
    hand.scale.set(0.85, 1.25, 0.68);
    hand.position.y = -0.275;
    elbow.add(hand);

    const wristAnchor = new THREE.Object3D();
    wristAnchor.position.set(0, -0.26, -0.015);
    elbow.add(wristAnchor);

    return { shoulder, elbow, wristAnchor };
  }

  _createAnatomicalLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.102, -0.03, 0);

    // Sculpted Quadriceps & Hamstring Thigh
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.058, 0.42, 14), this.navySuitMat);
    thigh.position.y = -0.21;
    thigh.castShadow = true;
    hip.add(thigh);

    const quadBelly = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), this.navySuitMat);
    quadBelly.scale.set(0.88, 1.85, 0.96);
    quadBelly.position.set(0, -0.18, -0.018);
    hip.add(quadBelly);

    const knee = new THREE.Group();
    knee.position.y = -0.42;
    hip.add(knee);

    const patella = new THREE.Mesh(new THREE.SphereGeometry(0.054, 10, 10), this.carbonArmorMat);
    patella.scale.set(0.92, 0.95, 0.85);
    patella.position.set(0, 0, -0.014);
    knee.add(patella);

    // Sculpted Gastrocnemius Calf & Shin
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.040, 0.42, 14), this.redSuitMat);
    shin.position.y = -0.21;
    shin.castShadow = true;
    knee.add(shin);

    const calfMuscle = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 10), this.redSuitMat);
    calfMuscle.scale.set(0.90, 1.65, 1.05);
    calfMuscle.position.set(0, -0.14, 0.018);
    knee.add(calfMuscle);

    // Sleek Contoured Spider-Boot
    const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.11, 8, 10), this.redSuitMat);
    boot.rotation.x = Math.PI / 2;
    boot.scale.set(1.02, 1.0, 0.82);
    boot.position.set(0, -0.435, -0.045);
    boot.castShadow = true;
    knee.add(boot);

    return { hip, knee };
  }

  _buildVerletClothSash() {
    this.clothSegments = 8;
    this.clothRestLen = 0.095;
    this.clothNodes = [];
    for (let i = 0; i <= this.clothSegments; i++) {
      this.clothNodes.push({
        pos: new THREE.Vector3(0, 1.0 - i * this.clothRestLen, 0.15),
        prev: new THREE.Vector3(0, 1.0 - i * this.clothRestLen, 0.15)
      });
    }

    const geo = new THREE.PlaneGeometry(0.13, this.clothSegments * this.clothRestLen, 1, this.clothSegments);
    this.clothMesh = new THREE.Mesh(geo, this.redSuitMat);
    this.clothMesh.material.side = THREE.DoubleSide;
    this.clothMesh.frustumCulled = false;
    this.scene.add(this.clothMesh);
  }

  _updateVerletCloth(dt, velocity) {
    const pinWorld = new THREE.Vector3(0.09, 0.07, 0.11);
    this.hips.localToWorld(pinWorld);

    const nodes = this.clothNodes;
    nodes[0].pos.copy(pinWorld);
    nodes[0].prev.copy(pinWorld);

    if (nodes[1].pos.distanceToSquared(pinWorld) > 9) {
      for (let i = 1; i < nodes.length; i++) {
        nodes[i].pos.copy(pinWorld).add(new THREE.Vector3(0, -i * this.clothRestLen, 0.04));
        nodes[i].prev.copy(nodes[i].pos);
      }
    }

    const windTurbulenceX = Math.sin(this.animTime * 10.5) * (0.6 + velocity.length() * 0.2);
    const windTurbulenceZ = Math.cos(this.animTime * 8.4) * (0.6 + velocity.length() * 0.2);
    const dtSq = Math.min(dt, 0.025) ** 2;

    for (let i = 1; i < nodes.length; i++) {
      const n = nodes[i];
      const vx = (n.pos.x - n.prev.x) * 0.92;
      const vy = (n.pos.y - n.prev.y) * 0.92;
      const vz = (n.pos.z - n.prev.z) * 0.92;

      n.prev.copy(n.pos);
      n.pos.x += vx + (-velocity.x * 0.45 + windTurbulenceX) * dtSq * 14;
      n.pos.y += vy + (-16.0 - velocity.y * 0.25) * dtSq;
      n.pos.z += vz + (-velocity.z * 0.45 + windTurbulenceZ) * dtSq * 14;
    }

    for (let iter = 0; iter < 3; iter++) {
      nodes[0].pos.copy(pinWorld);
      for (let i = 0; i < nodes.length - 1; i++) {
        const a = nodes[i].pos;
        const b = nodes[i + 1].pos;
        const diff = new THREE.Vector3().subVectors(b, a);
        const d = diff.length() || 0.0001;
        const err = (d - this.clothRestLen) / d;
        if (i === 0) {
          b.sub(diff.multiplyScalar(err));
        } else {
          a.addScaledVector(diff, err * 0.5);
          b.addScaledVector(diff, -err * 0.5);
        }
      }
    }

    const posAttr = this.clothMesh.geometry.attributes.position;
    const rightVec = new THREE.Vector3(0.06, 0, 0).applyQuaternion(this.group.quaternion);
    for (let i = 0; i < nodes.length; i++) {
      const p = nodes[i].pos;
      const taper = 1.0 - (i / nodes.length) * 0.35;
      posAttr.setXYZ(i * 2, p.x - rightVec.x * taper, p.y, p.z - rightVec.z * taper);
      posAttr.setXYZ(i * 2 + 1, p.x + rightVec.x * taper, p.y, p.z + rightVec.z * taper);
    }
    posAttr.needsUpdate = true;
  }

  _buildDualWebLinesAndWindStreaks() {
    const strandGeo = new THREE.CylinderGeometry(0.017, 0.023, 1, 6);
    strandGeo.translate(0, 0.5, 0);
    strandGeo.rotateX(Math.PI / 2);

    const strandMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xe2e8f0,
      emissiveIntensity: 0.45,
      roughness: 0.18
    });

    // Dedicated Left & Right Web-Shooter Lines for manual L/R or Dual-Web Slingshot swinging!
    this.leftWebMesh = new THREE.Mesh(strandGeo, strandMat);
    this.leftWebMesh.visible = false;
    this.leftWebMesh.frustumCulled = false;

    this.rightWebMesh = new THREE.Mesh(strandGeo, strandMat);
    this.rightWebMesh.visible = false;
    this.rightWebMesh.frustumCulled = false;

    this.actionWebMesh = new THREE.Mesh(strandGeo, strandMat);
    this.actionWebMesh.visible = false;
    this.actionWebMesh.frustumCulled = false;

    this.scene.add(this.leftWebMesh, this.rightWebMesh, this.actionWebMesh);

    this.actionWebTimer = 0;
    this.actionWebHand = 'right';
    this.actionWebTarget = new THREE.Vector3();

    // 3D Wind-Rush Aerodynamic Slipstream Streaks around Spider-Man at high swing/dive speeds!
    this.windStreakCount = 36;
    const windPos = new Float32Array(this.windStreakCount * 6);
    this.windOffsets = [];
    for (let i = 0; i < this.windStreakCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = 0.75 + Math.random() * 2.4;
      this.windOffsets.push({
        x: Math.cos(ang) * rad,
        y: (Math.random() - 0.3) * 2.2,
        z: (Math.random() - 0.5) * 6.0,
        phase: Math.random()
      });
    }
    const windGeo = new THREE.BufferGeometry();
    windGeo.setAttribute('position', new THREE.BufferAttribute(windPos, 3));
    this.windMat = new THREE.LineBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.0,
      depthWrite: false
    });
    this.windLines = new THREE.LineSegments(windGeo, this.windMat);
    this.windLines.frustumCulled = false;
    this.scene.add(this.windLines);
  }

  triggerAttackAnim(type = 'punch_right') {
    this.attackAnim.active = true;
    this.attackAnim.duration = (type === 'counter' || type === 'spin_kick') ? 0.36 : 0.26;
    this.attackAnim.timer = this.attackAnim.duration;
    this.attackAnim.type = type;
  }

  triggerAirTrick() {
    this.trickAnim.active = true;
    this.trickAnim.timer = 0.62;
    this.trickAnim.style = (this.trickAnim.style + 1) % 3;
    return ['CORKSCREW TWIST', 'BROOKLYN BACKFLIP', 'SKYDIVING PIKE'][this.trickAnim.style];
  }

  flashActionWeb(targetPos, duration = 0.2, hand = 'right') {
    this.actionWebTarget.copy(targetPos);
    this.actionWebTimer = duration;
    this.actionWebHand = hand;
  }

  getRightWristWorld(out = new THREE.Vector3()) {
    this.group.updateMatrixWorld(true);
    return this.rightArm.wristAnchor.getWorldPosition(out);
  }

  getLeftWristWorld(out = new THREE.Vector3()) {
    this.group.updateMatrixWorld(true);
    return this.leftArm.wristAnchor.getWorldPosition(out);
  }

  _dampEuler(euler, tx, ty, tz, alpha) {
    euler.x = THREE.MathUtils.lerp(euler.x, tx, alpha);
    euler.y = THREE.MathUtils.lerp(euler.y, ty, alpha);
    euler.z = THREE.MathUtils.lerp(euler.z, tz, alpha);
  }

  update(dt, stateInfo) {
    const {
      position,
      yaw,
      velocity,
      mode,
      leftAnchor,
      rightAnchor,
      wallNormal
    } = stateInfo;

    this.animTime += dt;
    this.group.position.copy(position);

    // Dynamic cloth micro-wrinkling shift proportional to motion & muscle flex!
    const speed = velocity.length();
    this.wrinkleTime += dt * (1.0 + speed * 0.2);
    const flexNormalBoost = 0.72 + Math.min(speed * 0.015, 0.38);
    this.redSuitMat.normalScale.set(flexNormalBoost, flexNormalBoost);
    this.navySuitMat.normalScale.set(flexNormalBoost * 0.9, flexNormalBoost * 0.9);

    // Smooth root orientation
    const targetQuat = new THREE.Quaternion();
    if (mode === 'wallrun' && wallNormal) {
      targetQuat.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(wallNormal.x * 0.75, 0.66, wallNormal.z * 0.75).normalize()
      );
      targetQuat.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw));
    } else {
      targetQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    }
    this.group.quaternion.slerp(targetQuat, 1.0 - Math.exp(-22 * dt));

    // Frame-rate-independent 120fps exponential pose blend factor (zero latency, zero snapping!)
    const blend = 1.0 - Math.exp(-22 * dt);

    // Target joint values
    let hipY = 0.96;
    let hipRx = 0, hipRy = 0, hipRz = 0;
    let torRx = 0, torRy = 0, torRz = 0;
    let headRx = 0, headRy = 0;
    let lSh = [0, 0, -0.08], lEl = 0.22;
    let rSh = [0, 0, 0.08],  rEl = 0.22;
    let lHip = [0, 0, 0], lKn = 0;
    let rHip = [0, 0, 0], rKn = 0;

    const horizSpeed = Math.hypot(velocity.x, velocity.z);

    if (mode === 'driving') {
      // Seated in the driver's seat gripping the steering wheel!
      this.clothMesh.visible = false;
      hipY = 0.62;
      torRx = -0.08;
      lSh = [1.25, 0.22, -0.15];
      lEl = 0.55;
      rSh = [1.25, -0.22, 0.15];
      rEl = 0.55;
      lHip = [1.45, 0, -0.12];
      lKn = -1.35;
      rHip = [1.45, 0, 0.12];
      rKn = -1.35;
    } else if (mode === 'idle') {
      this.clothMesh.visible = true;
      const breath = Math.sin(this.animTime * 2.4) * 0.025;
      hipY = 0.95 + breath * 0.4;
      torRx = breath;
      lSh = [0.04, 0, -0.11];
      rSh = [0.04, 0, 0.11];
    } else if (mode === 'walk') {
      const t = this.animTime * 6.4;
      const swing = Math.sin(t) * 0.44;
      hipY = 0.95 + Math.abs(Math.cos(t)) * 0.035;
      torRx = -0.05;
      torRy = swing * 0.18;

      lHip = [swing, 0, 0];
      lKn = -Math.max(0, -swing) * 0.88;
      rHip = [-swing, 0, 0];
      rKn = -Math.max(0, swing) * 0.88;

      lSh = [-swing * 0.65, 0, -0.09];
      lEl = 0.28;
      rSh = [swing * 0.65, 0, 0.09];
      rEl = 0.28;
    } else if (mode === 'run') {
      const rate = 10.5 + Math.min(horizSpeed * 0.35, 5.5);
      const t = this.animTime * rate;
      const stride = Math.sin(t) * 0.98;
      hipY = 0.92 + Math.abs(Math.cos(t)) * 0.07;
      torRx = -0.28;
      torRy = stride * 0.26;
      headRx = 0.22;

      lHip = [stride, 0, 0];
      lKn = -Math.max(0.18, -stride * 1.18);
      rHip = [-stride, 0, 0];
      rKn = -Math.max(0.18, stride * 1.18);

      lSh = [-stride * 0.98, 0, -0.12];
      lEl = 0.92;
      rSh = [stride * 0.98, 0, 0.12];
      rEl = 0.92;
    } else if (mode === 'carvault') {
      // Smooth parkour Kong-vault / side-flair over NYC taxi/car hood!
      hipY = 1.12;
      hipRx = -0.65;
      hipRz = 0.48;
      torRx = -0.35;
      lSh = [1.45, 0, -0.25];
      rSh = [1.35, 0, 0.25];
      lHip = [1.15, 0, -0.25];
      lKn = -1.25;
      rHip = [0.95, 0, 0.25];
      rKn = -1.05;
    } else if (mode === 'swing') {
      const speedFactor = THREE.MathUtils.clamp(speed / 36, 0.25, 1.25);
      hipRx = -0.38 * speedFactor;
      torRx = -0.22;
      headRx = 0.35;

      lHip = [1.12, 0, -0.08];
      lKn = -1.42;
      rHip = [0.70, 0, 0.08];
      rKn = -1.02;

      const hasL = Boolean(leftAnchor);
      const hasR = Boolean(rightAnchor);
      if (hasL && hasR) {
        // Dual-Web Slingshot / Twin-Building Swing!
        lSh = [2.58, 0, -0.38];
        lEl = 0.12;
        rSh = [2.58, 0, 0.38];
        rEl = 0.12;
      } else if (hasL) {
        lSh = [2.68, 0, -0.22];
        lEl = 0.08;
        rSh = [-0.55, 0, 0.48];
        rEl = 0.72;
      } else {
        rSh = [2.68, 0, 0.22];
        rEl = 0.08;
        lSh = [-0.55, 0, -0.48];
        lEl = 0.72;
      }
    } else if (mode === 'dive') {
      hipRx = -1.28;
      torRx = -0.26;
      headRx = 0.56;
      lSh = [-0.62, 0, -0.32];
      rSh = [-0.62, 0, 0.32];
      lHip = [-0.18, 0, -0.06];
      rHip = [-0.18, 0, 0.06];
    } else if (mode === 'wallrun') {
      const t = this.animTime * 15.5;
      const stride = Math.sin(t) * 0.98;
      torRx = -0.32;
      lHip = [stride, 0, 0];
      lKn = -0.68;
      rHip = [-stride, 0, 0];
      rKn = -0.68;
      lSh = [-stride, 0, -0.1];
      rSh = [stride, 0, 0.1];
    } else if (mode === 'perch') {
      hipY = 0.54;
      torRx = -0.58;
      headRx = 0.52;
      lHip = [1.45, 0, -0.36];
      lKn = -1.86;
      rHip = [1.45, 0, 0.36];
      rKn = -1.86;
      lSh = [0.76, 0, -0.18];
      rSh = [0.76, 0, 0.18];
    } else if (mode === 'dodge') {
      hipRx = -this.animTime * 17;
      lHip = [1.0, 0, 0];
      lKn = -1.2;
      rHip = [1.0, 0, 0];
      rKn = -1.2;
    } else if (mode === 'parry') {
      hipY = 0.86;
      torRx = -0.18;
      lSh = [1.15, 0.45, -0.2];
      lEl = 1.35;
      rSh = [1.15, -0.45, 0.2];
      rEl = 1.35;
    } else if (mode === 'tumble') {
      hipRx = this.animTime * 9.5;
      hipRz = Math.sin(this.animTime * 7) * 0.6;
      lSh = [0.3, 0, -1.1];
      rSh = [0.3, 0, 1.1];
    } else {
      const vy = THREE.MathUtils.clamp(velocity.y * 0.04, -0.45, 0.45);
      torRx = -0.16 + vy * 0.3;
      lHip = [0.68, 0, -0.08];
      lKn = -0.88;
      rHip = [0.32, 0, 0.08];
      rKn = -0.52;
      lSh = [0.38, 0, -0.38];
      rSh = [0.38, 0, 0.38];
    }

    // Overlay Mid-Air Acrobatic Tricks [T]
    if (this.trickAnim.active) {
      this.trickAnim.timer -= dt;
      if (this.trickAnim.timer <= 0 || mode === 'walk' || mode === 'run' || mode === 'idle') {
        this.trickAnim.active = false;
      } else {
        const p = 1.0 - this.trickAnim.timer / 0.62;
        if (this.trickAnim.style === 0) {
          // Corkscrew 360 Twist
          hipRy = p * Math.PI * 2;
          hipRx = -0.55;
          lSh = [2.4, 0, -0.5];
          rSh = [2.4, 0, 0.5];
        } else if (this.trickAnim.style === 1) {
          // Brooklyn Tucked Backflip
          hipRx = p * Math.PI * 2;
          lHip = [1.45, 0, 0];
          lKn = -1.65;
          rHip = [1.45, 0, 0];
          rKn = -1.65;
        } else {
          // Spread-Eagle Skydiving Pike
          hipRx = -0.95;
          lSh = [1.6, 0, -1.25];
          rSh = [1.6, 0, 1.25];
          lHip = [-0.25, 0, -0.55];
          rHip = [-0.25, 0, 0.55];
        }
      }
    }

    // Overlay Heavy Martial-Arts & Acrobatic Combat Strikes (Randomized Punches & Kicks!)
    if (this.attackAnim.active) {
      this.attackAnim.timer -= dt;
      if (this.attackAnim.timer <= 0) {
        this.attackAnim.active = false;
      } else {
        const p = 1.0 - this.attackAnim.timer / this.attackAnim.duration;
        const snap = Math.sin(p * Math.PI);
        const t = this.attackAnim.type;

        if (t === 'kick' || t === 'kick_right' || t === 'counter') {
          // High Right Roundhouse Kick
          hipRy = snap * 1.15;
          hipRz = -0.34 * snap;
          torRy = snap * 0.65;
          torRx = 0.16 * snap;
          rHip = [1.58 * snap, 0, 0.48 * snap];
          rKn = -0.08;
          lHip = [-0.30 * snap, 0, -0.18];
          rSh = [1.15 * snap, 0, 0.58];
          lSh = [-0.65 * snap, 0, -0.58];
        } else if (t === 'kick_left') {
          // Acrobatic Left Crescent / Side Kick
          hipRy = -snap * 1.15;
          hipRz = 0.34 * snap;
          torRy = -snap * 0.65;
          torRx = 0.16 * snap;
          lHip = [1.58 * snap, 0, -0.48 * snap];
          lKn = -0.08;
          rHip = [-0.30 * snap, 0, 0.18];
          lSh = [1.15 * snap, 0, -0.58];
          rSh = [-0.65 * snap, 0, 0.58];
        } else if (t === 'spin_kick') {
          // 360-Degree Jumping Tornado Spin-Kick!
          hipY = 1.12 + snap * 0.22;
          hipRy = p * Math.PI * 2;
          hipRz = -0.38 * snap;
          rHip = [1.54 * snap, 0, 0.54 * snap];
          rKn = -0.05;
          lHip = [0.85 * snap, 0, -0.2];
          lKn = -1.15 * snap;
          lSh = [0.9, 0, -0.75];
          rSh = [0.9, 0, 0.75];
        } else if (t === 'punch_left') {
          // Snappy Left Hook / Jab
          torRy = snap * 0.85;
          torRx = -0.16 * snap;
          lSh = [1.66 * snap, -0.22, -0.12];
          lEl = 0.12;
          rSh = [0.65 * snap, 0.35, 0.22];
          rEl = 1.22;
          lHip = [-0.32 * snap, 0, -0.1];
          rHip = [0.42 * snap, 0, 0.1];
        } else if (t === 'upper_hook') {
          // Explosive Rising Hook
          hipY = 0.96 + snap * 0.12;
          torRx = 0.20 * snap;
          torRy = -snap * 0.78;
          rSh = [2.15 * snap, 0.24, 0.15];
          rEl = 0.52;
          lSh = [0.55, -0.3, -0.24];
          lEl = 1.18;
        } else if (t === 'uppercut') {
          hipY = 1.05 + snap * 0.14;
          torRx = 0.25 * snap;
          torRy = snap * 0.85;
          rSh = [2.45 * snap, 0, 0.15];
          rEl = 0.45;
        } else if (t === 'throw') {
          torRy = -Math.cos(p * Math.PI) * 1.15;
          rSh = [1.65, 0, 0.55 * snap];
          lSh = [1.45, 0, -0.55 * snap];
        } else {
          // Heavy Right Cross Punch ('punch' / 'punch_right')
          torRy = -snap * 0.85;
          torRx = -0.16 * snap;
          rSh = [1.66 * snap, 0.22, 0.12];
          rEl = 0.10;
          lSh = [0.65 * snap, -0.35, -0.22];
          lEl = 1.22;
          rHip = [-0.32 * snap, 0, 0.1];
          lHip = [0.42 * snap, 0, -0.1];
        }
      }
    }

    // Exponentially damp every bone for ultra-fluid 120fps motion!
    const poseBlend = (this.trickAnim.active || mode === 'dodge') ? 0.65 : blend;
    this.hips.position.y = THREE.MathUtils.lerp(this.hips.position.y, hipY, poseBlend);
    this._dampEuler(this.hips.rotation, hipRx, hipRy, hipRz, poseBlend);
    this._dampEuler(this.torso.rotation, torRx, torRy, torRz, poseBlend);
    this._dampEuler(this.head.rotation, headRx, headRy, 0, poseBlend);

    this._dampEuler(this.leftArm.shoulder.rotation, lSh[0], lSh[1], lSh[2], poseBlend);
    this.leftArm.elbow.rotation.x = THREE.MathUtils.lerp(this.leftArm.elbow.rotation.x, lEl, poseBlend);

    this._dampEuler(this.rightArm.shoulder.rotation, rSh[0], rSh[1], rSh[2], poseBlend);
    this.rightArm.elbow.rotation.x = THREE.MathUtils.lerp(this.rightArm.elbow.rotation.x, rEl, poseBlend);

    this._dampEuler(this.leftLeg.hip.rotation, lHip[0], lHip[1], lHip[2], poseBlend);
    this.leftLeg.knee.rotation.x = THREE.MathUtils.lerp(this.leftLeg.knee.rotation.x, lKn, poseBlend);

    this._dampEuler(this.rightLeg.hip.rotation, rHip[0], rHip[1], rHip[2], poseBlend);
    this.rightLeg.knee.rotation.x = THREE.MathUtils.lerp(this.rightLeg.knee.rotation.x, rKn, poseBlend);

    this.group.updateMatrixWorld(true);

    // Update Independent Left & Right 3D Swing Web Lines
    if (leftAnchor) {
      const lw = this.getLeftWristWorld();
      this.leftWebMesh.visible = true;
      this.leftWebMesh.position.copy(lw);
      this.leftWebMesh.lookAt(leftAnchor);
      this.leftWebMesh.scale.set(1, 1, lw.distanceTo(leftAnchor));
    } else {
      this.leftWebMesh.visible = false;
    }

    if (rightAnchor) {
      const rw = this.getRightWristWorld();
      this.rightWebMesh.visible = true;
      this.rightWebMesh.position.copy(rw);
      this.rightWebMesh.lookAt(rightAnchor);
      this.rightWebMesh.scale.set(1, 1, rw.distanceTo(rightAnchor));
    } else {
      this.rightWebMesh.visible = false;
    }

    if (this.actionWebTimer > 0) {
      this.actionWebTimer -= dt;
      const wPos = this.actionWebHand === 'left' ? this.getLeftWristWorld() : this.getRightWristWorld();
      this.actionWebMesh.visible = true;
      this.actionWebMesh.position.copy(wPos);
      this.actionWebMesh.lookAt(this.actionWebTarget);
      this.actionWebMesh.scale.set(1, 1, wPos.distanceTo(this.actionWebTarget));
    } else {
      this.actionWebMesh.visible = false;
    }

    // Update 3D Wind-Rush Speed Streaks
    const windAlpha = THREE.MathUtils.clamp((speed - 19) / 22, 0, 0.55);
    this.windMat.opacity = windAlpha;
    this.windLines.visible = windAlpha > 0.01;
    if (this.windLines.visible && speed > 1) {
      const velDir = velocity.clone().normalize();
      const posArr = this.windLines.geometry.attributes.position.array;
      const streakLen = 1.4 + speed * 0.09;
      for (let i = 0; i < this.windStreakCount; i++) {
        const o = this.windOffsets[i];
        o.phase = (o.phase + dt * 3.8) % 1;
        const along = (0.5 - o.phase) * 7.5;
        const sx = position.x + o.x + velDir.x * along;
        const sy = position.y + 1.0 + o.y + velDir.y * along;
        const sz = position.z + o.z + velDir.z * along;
        const idx = i * 6;
        posArr[idx] = sx;
        posArr[idx + 1] = sy;
        posArr[idx + 2] = sz;
        posArr[idx + 3] = sx - velDir.x * streakLen;
        posArr[idx + 4] = sy - velDir.y * streakLen;
        posArr[idx + 5] = sz - velDir.z * streakLen;
      }
      this.windLines.geometry.attributes.position.needsUpdate = true;
    }

    if (mode !== 'driving') {
      this.clothMesh.visible = true;
      this._updateVerletCloth(dt, velocity);
    }
  }
}
