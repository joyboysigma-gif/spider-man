import * as THREE from 'three';
import { createTattooSkinTexture } from './textures.js';

export class CombatSystem {
  constructor(scene, city, traversal, rig, sound) {
    this.scene = scene;
    this.city = city;
    this.traversal = traversal;
    this.rig = rig;
    this.sound = sound;

    this.health = 100;
    this.maxHealth = 100;
    this.focus = 65;
    this.maxFocus = 100;

    this.combo = 0;
    this.comboResetTimer = 0;
    this.spiderSenseIntensity = 0;

    // Cinematic Combat Feedback Hooks (read by main.js & camera.js)
    this.slowMoTimer = 0;        // Bullet-time slow-motion on Spider-Sense Counterattack!
    this.hitStopTimer = 0;       // Heavy martial-arts impact frame freeze (0.045s)
    this.cameraImpactPunch = 0;  // Heavy punch/explosion camera kick
    this.counterCamTarget = null;
    this.counterCamTimer = 0;

    // Randomized Punch & Kick Auto-Flurry State (Left-Click unleashes random punches & kicks at enemies!)
    this.lastStrikeMove = '';
    this.flurryQueue = 0;
    this.flurryCooldown = 0;

    this.enemies = [];
    this.projectiles = [];
    this.droppedWeapons = [];
    this.sparks = [];
    this.crimeBeacons = [];

    this._buildStreetThugMaterials();
    this._spawnInitialEncounters();
  }

  _buildStreetThugMaterials() {
    const tattooTex = createTattooSkinTexture();
    this.tattooSkinMat = new THREE.MeshStandardMaterial({
      map: tattooTex,
      roughness: 0.58
    });

    this.skinMats = [0xdba378, 0xb87b52, 0x8a5636].map(
      (c) => new THREE.MeshStandardMaterial({
        color: c,
        roughness: 0.58
      })
    );

    this.hoodieMats = [
      new THREE.MeshStandardMaterial({ color: 0x2c3038, roughness: 0.90 }),
      new THREE.MeshStandardMaterial({ color: 0x384234, roughness: 0.88 }),
      new THREE.MeshStandardMaterial({ color: 0x4f1d24, roughness: 0.88 })
    ];

    this.leatherJacketMat = new THREE.MeshStandardMaterial({
      color: 0x171413,
      roughness: 0.34,
      metalness: 0.18
    });

    this.kevlarVestMat = new THREE.MeshStandardMaterial({
      color: 0x1f2421,
      roughness: 0.65,
      metalness: 0.25
    });

    this.skiMaskMat = new THREE.MeshStandardMaterial({
      color: 0x121316,
      roughness: 0.92
    });

    this.denimMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.86
    });

    this.cargoMat = new THREE.MeshStandardMaterial({
      color: 0x33312b,
      roughness: 0.85
    });

    this.sneakerWhiteMat = new THREE.MeshStandardMaterial({
      color: 0xd6d3cd, // scuffed off-white worn sneakers
      roughness: 0.72
    });

    this.sneakerSoleMat = new THREE.MeshStandardMaterial({
      color: 0xb91c1c,
      roughness: 0.8
    });

    // Realistic Street Weapons: Crowbars, Wooden Baseball Bats, Pistols, SMGs
    this.crowbarRedMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.42, metalness: 0.75 });
    this.steelWeaponMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.3, metalness: 0.88 });
    this.woodBatMat = new THREE.MeshStandardMaterial({ color: 0x9c6b3c, roughness: 0.42 });
    this.gunMetalMat = new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.28, metalness: 0.88 });

    this.webWrapMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xcbd5e1,
      emissiveIntensity: 0.22,
      roughness: 0.32
    });

    this.sparkGeo = new THREE.BoxGeometry(0.11, 0.11, 0.11);
    this.sparkMat = new THREE.MeshBasicMaterial({ color: 0xffb703 });
    this.blueSparkMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

    // Shared high-efficiency character & weapon geometries so spawning crews on EVERY rooftop runs at locked 120fps!
    this.sharedGeos = {
      torso: new THREE.CapsuleGeometry(0.195, 0.34, 6, 10),
      vest: new THREE.BoxGeometry(0.41, 0.38, 0.28),
      pouch: new THREE.BoxGeometry(0.075, 0.12, 0.05),
      head: new THREE.SphereGeometry(0.132, 10, 10),
      eyeBand: new THREE.BoxGeometry(0.16, 0.042, 0.06),
      hood: new THREE.SphereGeometry(0.152, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.72),
      upperArm: new THREE.CapsuleGeometry(0.056, 0.18, 5, 8),
      foreArm: new THREE.CapsuleGeometry(0.048, 0.18, 5, 8),
      leg: new THREE.CapsuleGeometry(0.075, 0.56, 5, 8),
      shoeUpper: new THREE.BoxGeometry(0.11, 0.08, 0.23),
      shoeSole: new THREE.BoxGeometry(0.116, 0.028, 0.24),
      webCocoon: new THREE.SphereGeometry(0.42, 10, 8),
      crowbarShaft: new THREE.CylinderGeometry(0.018, 0.018, 0.72, 7),
      crowbarHook: new THREE.TorusGeometry(0.065, 0.018, 5, 8, Math.PI),
      bat: new THREE.CylinderGeometry(0.038, 0.018, 0.82, 8),
      pistolSlide: new THREE.BoxGeometry(0.042, 0.055, 0.22),
      pistolGrip: new THREE.BoxGeometry(0.038, 0.11, 0.055),
      smgReceiver: new THREE.BoxGeometry(0.055, 0.085, 0.42),
      smgMag: new THREE.BoxGeometry(0.035, 0.18, 0.045),
      smgBarrel: new THREE.CylinderGeometry(0.016, 0.016, 0.16, 7)
    };
  }

  _spawnInitialEncounters() {
    // 1. Spawn a Crime Syndicate / Street-Thug Crew on EVERY SINGLE ROOFTOP in Manhattan!
    const archetypes = ['hoodie_crowbar', 'hoodie_bat', 'leather_pistol', 'vest_smg'];
    const roofs = this.city.buildings;

    roofs.forEach((roof, idx) => {
      const minSpan = Math.min(roof.w, roof.d);
      const count = minSpan >= 28 ? 4 : 3;

      // Match this building's rooftop HVAC unit so gunners take realistic cover behind it!
      const coverHvac = this.city.hvacUnits.find((u) => u.buildingId === roof.id) || null;

      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + idx * 0.7;
        const rad = Math.max(2.4, minSpan * 0.25);
        const ex = roof.cx + Math.cos(angle) * rad;
        const ez = roof.cz + Math.sin(angle) * rad;
        const ey = roof.topY + 0.35;
        const role = archetypes[(i + idx) % archetypes.length];
        this._spawnStreetThug(role, new THREE.Vector3(ex, ey, ez), roof, coverHvac, -1, i % 2 === 0 ? 1 : -1);
      }
    });

    // 2. Gritty Street-Level Alleyway Muggings & Arms Deals
    const alleys = this.city.alleyCenters.slice(0, 6);
    alleys.forEach((alleyPos, idx) => {
      const light = new THREE.PointLight(idx % 2 === 0 ? 0xff2a2a : 0x2563eb, 4.5, 22);
      light.position.set(alleyPos.x, 3.2, alleyPos.z);
      this.scene.add(light);
      this.crimeBeacons.push({ light, pos: alleyPos.clone(), phase: idx * 1.4, cleared: false });

      const roles = ['hoodie_crowbar', 'leather_pistol', 'hoodie_bat'];
      for (let i = 0; i < 3; i++) {
        const pos = new THREE.Vector3(
          alleyPos.x + (i - 1) * 1.6,
          0.24,
          alleyPos.z + (i % 2 === 0 ? -1.3 : 1.3)
        );
        this._spawnStreetThug(roles[i], pos, null, null, idx, i % 2 === 0 ? 1 : -1);
      }
    });
  }

  /**
   * Builds an authentic, detailed urban street thug with hoodies/leather jackets/tactical vests,
   * ski masks, tattooed arms, worn sneakers, and realistic street weapons!
   */
  _spawnStreetThug(role, pos, roof, coverHvac, crimeIdx = -1, flankSign = 1) {
    const group = new THREE.Group();
    group.position.copy(pos);

    const bodyPivot = new THREE.Group();
    group.add(bodyPivot);

    const skinMat = this.skinMats[Math.floor(Math.random() * this.skinMats.length)];
    const isHoodie = role === 'hoodie_crowbar' || role === 'hoodie_bat';
    const isLeather = role === 'leather_pistol';
    const isVestSmg = role === 'vest_smg';

    const jacketMat = isLeather
      ? this.leatherJacketMat
      : this.hoodieMats[Math.floor(Math.random() * this.hoodieMats.length)];

    const g = this.sharedGeos;

    // Upper Torso Jacket / Hoodie
    const torso = new THREE.Mesh(g.torso, jacketMat);
    torso.position.y = 1.16;
    torso.castShadow = true;
    bodyPivot.add(torso);

    // Layered Kevlar Tactical Vest with magazine pouches for Syndicate SMG Enforcers!
    if (isVestSmg) {
      const vest = new THREE.Mesh(g.vest, this.kevlarVestMat);
      vest.position.y = 1.20;
      bodyPivot.add(vest);
      for (const px of [-0.11, 0, 0.11]) {
        const pouch = new THREE.Mesh(g.pouch, this.kevlarVestMat);
        pouch.position.set(px, 1.12, 0.155);
        bodyPivot.add(pouch);
      }
    }

    // Head: Knit Ski-Mask Balaclava (with skin eye-slit) OR Hooded Street Brawler
    const wearSkiMask = isVestSmg || Math.random() < 0.65;
    const headMesh = new THREE.Mesh(g.head, wearSkiMask ? this.skiMaskMat : skinMat);
    headMesh.scale.set(0.92, 1.08, 0.96);
    headMesh.position.y = 1.64;
    bodyPivot.add(headMesh);

    if (wearSkiMask) {
      const eyeBand = new THREE.Mesh(g.eyeBand, skinMat);
      eyeBand.position.set(0, 1.65, 0.105);
      bodyPivot.add(eyeBand);
    }

    if (isHoodie) {
      const hood = new THREE.Mesh(g.hood, jacketMat);
      hood.position.set(0, 1.64, -0.02);
      hood.rotation.x = -0.35;
      bodyPivot.add(hood);
    }

    // Arms: Rolled-up sleeves with Tattooed Forearms on leather/brawler thugs!
    const armL = new THREE.Group();
    armL.position.set(-0.24, 1.38, 0);

    const uL = new THREE.Mesh(g.upperArm, jacketMat);
    uL.position.y = -0.11;
    const fL = new THREE.Mesh(g.foreArm, isLeather || !isVestSmg ? this.tattooSkinMat : jacketMat);
    fL.position.set(0, -0.28, 0.05);
    fL.rotation.x = -0.4;
    armL.add(uL, fL);

    const armR = new THREE.Group();
    armR.position.set(0.24, 1.38, 0);
    const uR = new THREE.Mesh(g.upperArm, jacketMat);
    uR.position.y = -0.11;
    const fR = new THREE.Mesh(g.foreArm, isLeather || !isVestSmg ? this.tattooSkinMat : jacketMat);
    fR.position.set(0, -0.26, 0.12);
    fR.rotation.x = -0.85;
    armR.add(uR, fR);
    bodyPivot.add(armL, armR);

    // Legs (Denim Jeans / Tactical Cargo Pants) + Worn High-Top Sneakers!
    const pantsMat = isLeather || isVestSmg ? this.cargoMat : this.denimMat;

    const legL = new THREE.Group();
    legL.position.set(-0.11, 0.82, 0);
    const lMesh = new THREE.Mesh(g.leg, pantsMat);
    lMesh.position.y = -0.36;
    const shoeL = this._createWornSneaker();
    shoeL.position.set(0, -0.76, 0.04);
    legL.add(lMesh, shoeL);

    const legR = new THREE.Group();
    legR.position.set(0.11, 0.82, 0);
    const rMesh = new THREE.Mesh(g.leg, pantsMat);
    rMesh.position.y = -0.36;
    const shoeR = this._createWornSneaker();
    shoeR.position.set(0, -0.76, 0.04);
    legR.add(rMesh, shoeR);

    bodyPivot.add(legL, legR);

    // Authentic Street Weapon Mesh (Crowbar, Baseball Bat, Pistol, or SMG)
    const weaponMesh = this._createStreetWeapon(role);
    weaponMesh.position.set(0.02, -0.32, 0.24);
    armR.add(weaponMesh);

    // Web Cocoon Overlay
    const webCocoon = new THREE.Mesh(g.webCocoon, this.webWrapMat);
    webCocoon.scale.set(0.88, 1.35, 0.78);
    webCocoon.position.y = 1.12;
    webCocoon.visible = false;
    bodyPivot.add(webCocoon);

    // Gun sight telegraph line (warm amber/red muzzle aim telegraph for Spider-Sense!)
    const laserGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, 1)
    ]);
    const laserLine = new THREE.Line(
      laserGeo,
      new THREE.LineBasicMaterial({ color: 0xff453a, transparent: true, opacity: 0.55 })
    );
    laserLine.visible = false;
    this.scene.add(laserLine);

    this.scene.add(group);

    const isGunner = role === 'leather_pistol' || role === 'vest_smg';

    this.enemies.push({
      role,
      isGunner,
      weaponType: role.split('_')[1], // 'crowbar' | 'bat' | 'pistol' | 'smg'
      group,
      bodyPivot,
      armL,
      armR,
      legL,
      legR,
      weaponMesh,
      webCocoon,
      laserLine,
      pos: group.position,
      vel: new THREE.Vector3(),
      ragdollSpin: new THREE.Vector3(),
      floorY: pos.y,
      roof,
      coverHvac,
      inCover: false,
      flankSign,
      crimeIdx,
      hp: isVestSmg ? 90 : (isLeather ? 72 : 68),
      hasWeapon: true,
      webHits: 0,
      webbedTimer: 0,
      pinned: false,
      ko: false,
      fearTimer: 0,      // Flinches & stumbles backward in panic when squadmates get wrecked!
      staggerTimer: 0,
      windupTimer: 0,
      attackCooldown: 1.2 + Math.random() * 1.4,
      animPhase: Math.random() * 6.28
    });
  }

  _createWornSneaker() {
    const g = this.sharedGeos;
    const shoe = new THREE.Group();
    const upper = new THREE.Mesh(g.shoeUpper, this.sneakerWhiteMat);
    upper.position.y = 0.02;
    const sole = new THREE.Mesh(g.shoeSole, this.sneakerSoleMat);
    sole.position.y = -0.025;
    shoe.add(upper, sole);
    return shoe;
  }

  _createStreetWeapon(role) {
    const g = this.sharedGeos;
    const w = new THREE.Group();
    if (role === 'hoodie_crowbar') {
      const shaft = new THREE.Mesh(g.crowbarShaft, this.crowbarRedMat);
      shaft.rotation.x = Math.PI / 3;
      const hook = new THREE.Mesh(g.crowbarHook, this.steelWeaponMat);
      hook.position.set(0, 0.28, 0.18);
      hook.rotation.y = Math.PI / 2;
      w.add(shaft, hook);
    } else if (role === 'hoodie_bat') {
      const bat = new THREE.Mesh(g.bat, this.woodBatMat);
      bat.rotation.x = Math.PI / 3;
      bat.position.set(0, 0.14, 0.12);
      w.add(bat);
    } else if (role === 'leather_pistol') {
      const slide = new THREE.Mesh(g.pistolSlide, this.gunMetalMat);
      const grip = new THREE.Mesh(g.pistolGrip, this.gunMetalMat);
      grip.position.set(0, -0.06, -0.06);
      grip.rotation.x = 0.25;
      w.add(slide, grip);
    } else {
      const receiver = new THREE.Mesh(g.smgReceiver, this.gunMetalMat);
      const mag = new THREE.Mesh(g.smgMag, this.gunMetalMat);
      mag.position.set(0, -0.11, 0.04);
      const barrel = new THREE.Mesh(g.smgBarrel, this.steelWeaponMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.z = 0.26;
      w.add(receiver, mag, barrel);
    }
    return w;
  }

  _triggerFearInNearbyThugs(epicenter, radius = 14) {
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.ko || e.pinned) continue;
      if (e.pos.distanceTo(epicenter) < radius) {
        e.fearTimer = 1.4 + Math.random() * 0.7;
        e.windupTimer = 0;
        e.laserLine.visible = false;
      }
    }
  }

  _registerHit(points = 1, heavy = false) {
    this.combo += points;
    this.comboResetTimer = 4.0;
    this.focus = Math.min(this.maxFocus, this.focus + (heavy ? 14 : 9));
    this.hitStopTimer = heavy ? 0.052 : 0.028;
    this.cameraImpactPunch = heavy ? 0.35 : 0.16;
  }

  _emitSparks(pos, count = 14, blue = false) {
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.sparkGeo, blue ? this.blueSparkMat : this.sparkMat);
      m.position.copy(pos);
      this.scene.add(m);
      this.sparks.push({
        mesh: m,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 12,
          2 + Math.random() * 8.5,
          (Math.random() - 0.5) * 12
        ),
        life: 0.45 + Math.random() * 0.35
      });
    }
  }

  findNearestEnemy(origin, maxDist = 14, filterFn = null) {
    let best = null;
    let bestD = maxDist;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.ko || e.pinned) continue;
      if (filterFn && !filterFn(e)) continue;
      const d = e.pos.distanceTo(origin);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  /**
   * Starts or extends a randomized Punch & Kick combo flurry when Left-Clicking!
   */
  triggerRandomMeleeFlurry() {
    const hasEnemyNearby = this.findNearestEnemy(this.traversal.position, 10.5) !== null;
    if (this.flurryCooldown <= 0) {
      this.performMeleeStrike();
      // Single left-click near enemies chains into a 3-hit random punch/kick burst automatically!
      this.flurryQueue = hasEnemyNearby ? 2 : 0;
    } else {
      this.flurryQueue = Math.min(3, Math.max(this.flurryQueue, 2));
    }
  }

  cancelMeleeFlurry() {
    this.flurryQueue = 0;
  }

  _pickRandomStrikeMove() {
    const moves = [
      'punch_right',
      'kick_left',
      'punch_left',
      'kick_right',
      'upper_hook',
      'spin_kick'
    ];
    let choice = moves[Math.floor(Math.random() * moves.length)];
    if (choice === this.lastStrikeMove) {
      choice = moves[(moves.indexOf(choice) + 1 + Math.floor(Math.random() * (moves.length - 1))) % moves.length];
    }
    this.lastStrikeMove = choice;
    return choice;
  }

  /**
   * Fast, Randomized Martial-Arts & Acrobatic Punch/Kick Strike at Enemies
   */
  performMeleeStrike() {
    const pPos = this.traversal.position;

    // Pick a random punch or kick move (never repeating the exact same move back-to-back!)
    const moveType = this._pickRandomStrikeMove();
    const isKickMove = moveType.includes('kick');
    this.rig.triggerAttackAnim(moveType);
    this.flurryCooldown = moveType === 'spin_kick' ? 0.29 : 0.23;

    // Gather nearby live enemies within 10.5m and dynamically target closest / surrounding thugs
    const candidates = [];
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.ko || e.pinned) continue;
      const d = e.pos.distanceTo(pPos);
      if (d < 10.5 && Math.abs(e.pos.y - pPos.y) < 6.5) {
        candidates.push({ enemy: e, dist: d });
      }
    }

    if (candidates.length === 0) {
      this.flurryQueue = 0;
      this.sound.playWebRelease();
      return;
    }

    candidates.sort((a, b) => a.dist - b.dist);
    // Primarily hit closest enemy, occasionally whipping a random kick/punch to a 2nd close flanker!
    const pickIdx = (candidates.length > 1 && candidates[1].dist < 4.2 && Math.random() < 0.35) ? 1 : 0;
    const target = candidates[pickIdx].enemy;

    const toEnemy = new THREE.Vector3().subVectors(target.pos, pPos);
    const dist = toEnemy.length();
    if (dist > 1.18) {
      pPos.add(toEnemy.clone().normalize().multiplyScalar(dist - 1.08));
    }
    this.traversal.yaw = Math.atan2(-(target.pos.x - pPos.x), -(target.pos.z - pPos.z));

    const isAirCombo = !this.traversal.grounded || target.pos.y > target.floorY + 0.6;
    const dmg = moveType === 'spin_kick' ? 30 : (isKickMove ? 25 : (isAirCombo ? 23 : 20));
    target.hp -= dmg;
    target.staggerTimer = 0.75;
    target.windupTimer = 0;
    target.inCover = false;

    const pushDir = toEnemy.lengthSq() > 0.01 ? toEnemy.normalize() : new THREE.Vector3(0, 0, -1);
    if (isAirCombo) {
      this.traversal.velocity.y = Math.max(this.traversal.velocity.y, 6.2);
      target.vel.set(pushDir.x * 3.8, 6.5, pushDir.z * 3.8);
    } else {
      const knock = isKickMove ? 9.8 : 5.8;
      target.vel.set(pushDir.x * knock, isKickMove ? 3.8 : 1.8, pushDir.z * knock);
    }

    this.rig.addCombatWear(0.32);
    this._registerHit(1, isKickMove);
    this._emitSparks(new THREE.Vector3(target.pos.x, target.pos.y + 1.25, target.pos.z), isKickMove ? 11 : 6, false);
    this.sound.playImpact(isKickMove);

    if (target.hp <= 0) {
      this._knockOutIntoRagdoll(target, pushDir.multiplyScalar(14).setY(6.5));
      this._triggerFearInNearbyThugs(target.pos, 13);
    }
  }

  /**
   * [C] Slow-Motion Spider-Sense Counterattack!
   * Vaults to the threatening thug in 0.22x bullet-time, disarms them, and lands a cinematic roundhouse KO!
   */
  performSpiderSenseCounter() {
    const pPos = this.traversal.position;
    // Find any thug currently winding up an attack or aiming a gun at Spider-Man!
    const threat = this.findNearestEnemy(pPos, 20, (e) => e.windupTimer > 0);
    if (!threat) {
      // Fallback tight defensive parry brace
      this.traversal.startParry();
      return null;
    }

    // Trigger Bullet-Time Slow-Motion + Cinematic Counter Camera!
    this.slowMoTimer = 0.52;
    this.counterCamTarget = threat.pos;
    this.counterCamTimer = 0.6;

    // Zip Spider-Man acrobatically right to the attacker!
    const toThreat = new THREE.Vector3().subVectors(threat.pos, pPos);
    const dir = toThreat.lengthSq() > 0.01 ? toThreat.clone().normalize() : new THREE.Vector3(0, 0, -1);
    this.rig.flashActionWeb(threat.pos.clone().add(new THREE.Vector3(0, 1.2, 0)), 0.24, 'left');
    pPos.copy(threat.pos).addScaledVector(dir, -1.15);
    this.traversal.yaw = Math.atan2(-dir.x, -dir.z);
    this.rig.triggerAttackAnim('counter');

    threat.windupTimer = 0;
    threat.laserLine.visible = false;
    if (threat.hasWeapon) {
      this._detachThugWeapon(threat, pPos);
    }

    threat.hp -= 52;
    this._registerHit(2, true);
    this._emitSparks(threat.pos.clone().add(new THREE.Vector3(0, 1.3, 0)), 18, true);
    this.sound.playParry();
    this.sound.playImpact(true);

    if (threat.hp <= 0) {
      this._knockOutIntoRagdoll(threat, dir.multiplyScalar(16).setY(7.5));
    } else {
      threat.vel.set(dir.x * 12, 4.8, dir.z * 12);
      threat.staggerTimer = 1.6;
    }
    this._triggerFearInNearbyThugs(threat.pos, 15);
    return 'SPIDER-SENSE SLOW-MO COUNTER!';
  }

  /**
   * [V] Aerial Uppercut Launcher
   */
  performAerialLauncher() {
    const pPos = this.traversal.position;
    const target = this.findNearestEnemy(pPos, 6.5);
    this.rig.triggerAttackAnim('uppercut');
    if (!target) return;

    this.traversal.yaw = Math.atan2(-(target.pos.x - pPos.x), -(target.pos.z - pPos.z));
    target.hp -= 20;
    target.staggerTimer = 1.25;
    target.windupTimer = 0;
    target.inCover = false;
    target.vel.set(0, 15.0, 0);

    this.traversal.detachWeb();
    this.traversal.grounded = false;
    this.traversal.velocity.set(0, 14.6, 0);

    this._registerHit(1, true);
    this._emitSparks(new THREE.Vector3(target.pos.x, target.pos.y + 1.2, target.pos.z), 10, true);
    this.sound.playImpact(true);

    if (target.hp <= 0) {
      this._knockOutIntoRagdoll(target, new THREE.Vector3(0, 14, 0));
    }
  }

  /**
   * Manual Left [Q] or Right [E] Web-Shooter Shot!
   */
  fireWebShot(camPos, camDir, isManualAim = false, hand = 'right') {
    const origin = hand === 'left' ? this.rig.getLeftWristWorld() : this.rig.getRightWristWorld();
    let aimDir = camDir.clone();

    if (!isManualAim) {
      const autoTarget = this.findNearestEnemy(this.traversal.position, 24);
      if (autoTarget) {
        aimDir.subVectors(
          new THREE.Vector3(autoTarget.pos.x, autoTarget.pos.y + 1.15, autoTarget.pos.z),
          origin
        ).normalize();
      }
    } else {
      const focalPt = camPos.clone().addScaledVector(camDir, 30);
      aimDir.subVectors(focalPt, origin).normalize();
    }

    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), this.webWrapMat);
    mesh.position.copy(origin);
    this.scene.add(mesh);

    this.projectiles.push({
      isSpiderWeb: true,
      mesh,
      pos: mesh.position,
      vel: aimDir.multiplyScalar(56),
      life: 0.9
    });

    this.rig.flashActionWeb(origin.clone().addScaledVector(aimDir, 12), 0.14, hand);
    this.sound.playThwip(hand === 'left' ? 1.16 : 1.24);
  }

  _detachThugWeapon(target, pullToward) {
    if (!target.hasWeapon || !target.weaponMesh) return;
    target.hasWeapon = false;
    target.isGunner = false; // forced to brawl bare-knuckle once disarmed!

    const worldWeaponPos = new THREE.Vector3();
    target.weaponMesh.getWorldPosition(worldWeaponPos);
    target.armR.remove(target.weaponMesh);

    const flyingWeapon = target.weaponMesh;
    target.weaponMesh = null;
    flyingWeapon.position.copy(worldWeaponPos);
    this.scene.add(flyingWeapon);

    const pullVec = new THREE.Vector3().subVectors(pullToward, worldWeaponPos).normalize();
    this.droppedWeapons.push({
      mesh: flyingWeapon,
      vel: new THREE.Vector3(pullVec.x * 17, 8.0, pullVec.z * 17),
      life: 2.5
    });
  }

  /**
   * [G] Mid-Air & Ground Web-Yank Disarm!
   * Rips crowbars, bats, pistols, and SMGs out of thugs' hands, OR yanks thugs skyward into mid-air combos!
   */
  performWebYank() {
    const pPos = this.traversal.position;
    const isPlayerAirborne = !this.traversal.grounded && pPos.y > 2.5;

    let target = this.findNearestEnemy(pPos, 25, (e) => e.hasWeapon);
    if (!target) target = this.findNearestEnemy(pPos, 23);
    if (!target) return null;

    const targetChest = new THREE.Vector3(target.pos.x, target.pos.y + 1.2, target.pos.z);
    this.rig.flashActionWeb(targetChest, 0.28, 'left');
    this.sound.playThwip(0.88);

    if (isPlayerAirborne && (!target.hasWeapon || target.pos.distanceTo(pPos) < 16)) {
      // Mid-Air Web-Yank: hoists street thug straight up into the air to Spider-Man's altitude!
      const pull = new THREE.Vector3().subVectors(pPos, target.pos);
      target.vel.set(pull.x * 1.9, Math.max(13.5, pull.y * 2.4 + 8), pull.z * 1.9);
      target.staggerTimer = 1.3;
      this.traversal.velocity.y = Math.max(this.traversal.velocity.y, 5.5);
      this._registerHit(1, false);
      return 'MID-AIR WEB-YANK!';
    }

    if (target.hasWeapon) {
      const wName = target.weaponType.toUpperCase();
      this._detachThugWeapon(target, pPos);
      target.windupTimer = 0;
      target.laserLine.visible = false;
      target.staggerTimer = 1.35;
      this._triggerFearInNearbyThugs(target.pos, 10);
      this._registerHit(1, false);
      return `DISARMED ${wName}!`;
    }

    const pull = new THREE.Vector3().subVectors(pPos, target.pos).normalize();
    target.vel.set(pull.x * 16.5, 5.5, pull.z * 16.5);
    target.staggerTimer = 0.95;
    return 'THUG WEB-YANKED!';
  }

  /**
   * Checks for Throwable Rooftop Props (Gas Cylinders, Crates, Barrels) OR HVAC Slam / Wall-Pin Takedowns [F]
   */
  getCombatContextAction() {
    const pPos = this.traversal.position;
    const nearbyEnemy = this.findNearestEnemy(pPos, 24);

    // 1. Check nearby Throwable Rooftop Objects when enemies are around!
    if (nearbyEnemy) {
      for (let i = 0; i < this.city.throwableProps.length; i++) {
        const prop = this.city.throwableProps[i];
        if (!prop.used && !prop.thrown && prop.pos.distanceTo(pPos) < 8.5) {
          return {
            type: 'throw_prop',
            prop,
            enemy: nearbyEnemy,
            prompt: `[F] Web-Spin & Throw ${prop.label}`
          };
        }
      }
    }

    // 2. Check close-range Environmental HVAC Slam or Web-Pin Takedowns
    const closeEnemy = this.findNearestEnemy(pPos, 6.8);
    if (!closeEnemy) return null;

    for (let i = 0; i < this.city.hvacUnits.length; i++) {
      const hvac = this.city.hvacUnits[i];
      if (hvac.intact && hvac.pos.distanceTo(closeEnemy.pos) < 8.8) {
        return {
          type: 'hvac',
          enemy: closeEnemy,
          hvac,
          prompt: '[F] HVAC AC-Unit Slam Takedown'
        };
      }
    }

    if (closeEnemy.webbedTimer > 0 || closeEnemy.staggerTimer > 0 || closeEnemy.hp <= 36) {
      return {
        type: 'webpin',
        enemy: closeEnemy,
        prompt: '[F] Wall Web-Slam Takedown'
      };
    }

    return null;
  }

  executeCombatContextAction(cand) {
    if (!cand) return null;

    if (cand.type === 'throw_prop') {
      const { prop, enemy } = cand;
      prop.thrown = true;
      prop.life = 1.6;
      const aimTarget = new THREE.Vector3(enemy.pos.x, enemy.pos.y + 1.1, enemy.pos.z);
      const dir = aimTarget.sub(prop.pos).normalize();
      prop.vel.copy(dir).multiplyScalar(38);

      this.rig.flashActionWeb(prop.pos, 0.25, 'right');
      this.rig.triggerAttackAnim('throw');
      this.sound.playThwip(0.92);
      return `HURLED ${prop.label.toUpperCase()}!`;
    }

    const { enemy } = cand;
    if (cand.type === 'hvac') {
      const { hvac } = cand;
      hvac.intact = false;
      hvac.body.scale.set(1.08, 0.80, 0.90);
      hvac.body.rotation.z = 0.16;

      this.rig.flashActionWeb(hvac.pos, 0.32, 'right');
      this.rig.triggerAttackAnim('kick');

      enemy.pos.copy(hvac.pos).add(new THREE.Vector3(0.6, -0.5, 0.7));
      this._knockOutIntoRagdoll(enemy, new THREE.Vector3(0, 3, 0));
      enemy.webCocoon.visible = true;

      this._emitSparks(hvac.topPos, 28, true);
      this._emitSparks(hvac.pos, 20, false);
      this.sound.playExplosionSpark();
      this._triggerFearInNearbyThugs(hvac.pos, 16);
      this._registerHit(3, true);
      return 'HVAC AC-UNIT SHATTERED!';
    }

    if (cand.type === 'webpin') {
      this.rig.flashActionWeb(enemy.pos, 0.25, 'right');
      this.rig.triggerAttackAnim('punch');
      this._pinEnemyToSurface(enemy);
      this._emitSparks(enemy.pos.clone().add(new THREE.Vector3(0, 1, 0)), 10, false);
      this.sound.playThwip(0.8);
      this.sound.playImpact(true);
      this._registerHit(2, true);
      return 'WEB-PINNED TO WALL!';
    }
    return null;
  }

  _knockOutIntoRagdoll(enemy, impulse) {
    enemy.ko = true;
    enemy.laserLine.visible = false;
    enemy.vel.copy(impulse);
    enemy.ragdollSpin.set(
      (Math.random() > 0.5 ? 1 : -1) * (8 + Math.random() * 6),
      (Math.random() - 0.5) * 9,
      (Math.random() - 0.5) * 8
    );
    // Flail ragdoll limbs outward
    enemy.armL.rotation.z = 1.15;
    enemy.armR.rotation.z = -1.15;
    enemy.legL.rotation.z = 0.28;
    enemy.legR.rotation.z = -0.28;
  }

  _pinEnemyToSurface(enemy) {
    enemy.pinned = true;
    enemy.ko = true;
    enemy.webCocoon.visible = true;
    enemy.laserLine.visible = false;
    enemy.vel.set(0, 0, 0);
    enemy.bodyPivot.rotation.set(-0.28, 0, 0.12);
    enemy.armL.rotation.z = 0.9;
    enemy.armR.rotation.z = -0.9;
  }

  update(dt, rawDt = dt) {
    if (this.slowMoTimer > 0) this.slowMoTimer -= rawDt;
    if (this.hitStopTimer > 0) this.hitStopTimer -= rawDt;
    if (this.counterCamTimer > 0) this.counterCamTimer -= rawDt;
    this.cameraImpactPunch = Math.max(0, this.cameraImpactPunch - rawDt * 2.2);

    if (this.flurryCooldown > 0) {
      this.flurryCooldown -= dt;
    }
    if (this.flurryQueue > 0 && this.flurryCooldown <= 0) {
      if (this.traversal.isSwinging || this.traversal.dodgeTimer > 0) {
        this.flurryQueue = 0;
      } else {
        this.flurryQueue--;
        this.performMeleeStrike();
      }
    }

    const pPos = this.traversal.position;

    if (this.comboResetTimer > 0) {
      this.comboResetTimer -= dt;
      if (this.comboResetTimer <= 0) this.combo = 0;
    }

    if (this.health < this.maxHealth && this.spiderSenseIntensity < 0.05) {
      this.health = Math.min(this.maxHealth, this.health + 2.4 * dt);
    }

    let maxSense = 0;

    // 1. Update Thrown Rooftop Props (Gas Cylinders, Crates, Barrels)
    for (let i = 0; i < this.city.throwableProps.length; i++) {
      const prop = this.city.throwableProps[i];
      if (!prop.thrown || prop.used) continue;

      prop.life -= dt;
      prop.vel.y -= 9.5 * dt;
      prop.pos.addScaledVector(prop.vel, dt);
      prop.mesh.rotation.x += dt * 14;
      prop.mesh.rotation.z += dt * 11;

      const hitEnemy = this.findNearestEnemy(prop.pos, 2.2);
      if (hitEnemy || prop.life <= 0) {
        prop.used = true;
        prop.mesh.visible = false;
        const isGas = prop.kind === 'gastank';
        const blastRadius = isGas ? 7.2 : 2.8;

        this._emitSparks(prop.pos, isGas ? 34 : 14, !isGas);
        this.sound.playExplosionSpark();
        this._registerHit(isGas ? 3 : 2, true);
        this._triggerFearInNearbyThugs(prop.pos, 16);

        for (let j = 0; j < this.enemies.length; j++) {
          const e = this.enemies[j];
          if (e.ko) continue;
          const d = e.pos.distanceTo(prop.pos);
          if (d < blastRadius) {
            const push = new THREE.Vector3().subVectors(e.pos, prop.pos).normalize();
            e.hp -= isGas ? 75 : 58;
            if (e.hp <= 0) {
              this._knockOutIntoRagdoll(e, push.multiplyScalar(16).setY(8.5));
            } else {
              e.vel.copy(push.multiplyScalar(11).setY(4.5));
              e.staggerTimer = 1.4;
            }
          }
        }
      }
    }

    // 2. Update Street Thugs & Syndicate AI (Cover, Flanking, Fear, Ragdolls!)
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];

      if (e.ko) {
        if (!e.pinned && (e.pos.y > e.floorY || e.vel.lengthSq() > 0.08)) {
          e.vel.y -= 25 * dt;
          e.pos.addScaledVector(e.vel, dt);

          // Dynamic Multi-Axis Ragdoll Tumble!
          e.bodyPivot.rotation.x += e.ragdollSpin.x * dt;
          e.bodyPivot.rotation.y += e.ragdollSpin.y * dt;
          e.bodyPivot.rotation.z += e.ragdollSpin.z * dt;

          // Safety auto-web onto skyscraper wall if ragdolled off a rooftop edge!
          if (e.roof) {
            const r = e.roof;
            if (Math.abs(e.pos.x - r.cx) > r.w * 0.5 + 0.7 || Math.abs(e.pos.z - r.cz) > r.d * 0.5 + 0.7) {
              this._pinEnemyToSurface(e);
              continue;
            }
          }

          if (e.pos.y <= e.floorY) {
            e.pos.y = e.floorY;
            e.vel.y = -e.vel.y * 0.25; // subtle ragdoll bounce on rooftop gravel!
            if (Math.abs(e.vel.y) < 1.2) e.vel.y = 0;
            e.vel.x *= 0.55;
            e.vel.z *= 0.55;
            e.ragdollSpin.multiplyScalar(0.55);
            // Settle prone on ground
            e.bodyPivot.rotation.x = THREE.MathUtils.lerp(e.bodyPivot.rotation.x, -Math.PI / 2, dt * 8);
            e.bodyPivot.rotation.z = THREE.MathUtils.lerp(e.bodyPivot.rotation.z, 0.2, dt * 8);
            e.bodyPivot.position.y = THREE.MathUtils.lerp(e.bodyPivot.position.y, -0.55, dt * 8);
          }
        }
        continue;
      }

      const distSq = e.pos.distanceToSquared(pPos);
      // Tight distance LOD visibility culling (> 75m) keeps FPS buttery-smooth across all 119 rooftops!
      if (distSq > 5625) {
        e.group.visible = false;
        e.laserLine.visible = false;
        continue;
      }
      e.group.visible = true;
      e.bodyPivot.children[0].castShadow = distSq < 1225; // only cast shadows within 35m!

      const distToPlayer = Math.sqrt(distSq);

      // Active physics & rooftop wall-splat check
      if (e.pos.y > e.floorY || e.vel.y !== 0 || e.vel.lengthSq() > 0.05) {
        e.vel.y -= 24 * dt;
        e.pos.addScaledVector(e.vel, dt);
        e.vel.x *= 1 - 3.6 * dt;
        e.vel.z *= 1 - 3.6 * dt;

        if (e.roof) {
          const r = e.roof;
          if (Math.abs(e.pos.x - r.cx) > r.w * 0.5 + 0.6 || Math.abs(e.pos.z - r.cz) > r.d * 0.5 + 0.6) {
            this._pinEnemyToSurface(e);
            continue;
          }
        }

        if (e.pos.y <= e.floorY) {
          e.pos.y = e.floorY;
          e.vel.y = 0;
        }
      }

      if (e.webbedTimer > 0) {
        e.webbedTimer -= dt;
        e.laserLine.visible = false;
        if (e.webbedTimer <= 0) e.webCocoon.visible = false;
        continue;
      }

      if (e.staggerTimer > 0) {
        e.staggerTimer -= dt;
        e.laserLine.visible = false;
        e.bodyPivot.rotation.x = Math.sin(e.staggerTimer * 16) * 0.22;
        continue;
      }

      e.bodyPivot.rotation.set(0, 0, 0);
      e.group.lookAt(pPos.x, e.pos.y, pPos.z);

      const verticalDiff = Math.abs(pPos.y - e.pos.y);
      if (verticalDiff > 22) {
        e.laserLine.visible = false;
        continue;
      }

      // Realistic Fear Reaction: panic-backpedaling with raised hands!
      if (e.fearTimer > 0) {
        e.fearTimer -= dt;
        const retreat = new THREE.Vector3(e.pos.x - pPos.x, 0, e.pos.z - pPos.z).normalize();
        e.pos.addScaledVector(retreat, 2.8 * dt);
        this._clampInsideRoof(e);
        e.armL.rotation.x = -1.6;
        e.armR.rotation.x = -1.6;
        e.bodyPivot.position.y = 0;
        continue;
      } else {
        e.armL.rotation.x = 0;
        e.armR.rotation.x = 0;
      }

      if (e.isGunner && e.hasWeapon) {
        // Smart Cover AI: move behind intact rooftop HVAC unit relative to Spider-Man!
        if (e.coverHvac && e.coverHvac.intact && distToPlayer > 7.5 && distToPlayer < 36) {
          const awayFromSpidey = new THREE.Vector3(
            e.coverHvac.pos.x - pPos.x,
            0,
            e.coverHvac.pos.z - pPos.z
          ).normalize();
          const coverSpot = new THREE.Vector3(
            e.coverHvac.pos.x + awayFromSpidey.x * 2.2,
            e.floorY,
            e.coverHvac.pos.z + awayFromSpidey.z * 2.2
          );
          const dCover = e.pos.distanceTo(coverSpot);
          if (dCover > 0.75 && e.windupTimer <= 0) {
            const toCov = coverSpot.sub(e.pos).setY(0).normalize();
            e.pos.addScaledVector(toCov, 4.6 * dt);
            this._clampInsideRoof(e);
            e.inCover = false;
          } else {
            e.inCover = true;
          }
        } else {
          e.inCover = false;
        }

        // Duck behind AC unit when in cover, pop up to aim & burst-fire!
        const targetCrouchY = (e.inCover && e.windupTimer <= 0) ? -0.38 : 0;
        e.bodyPivot.position.y = THREE.MathUtils.lerp(e.bodyPivot.position.y, targetCrouchY, dt * 10);

        if (e.windupTimer > 0) {
          e.windupTimer -= dt;
          const urgency = 1.0 - e.windupTimer / 0.82;
          maxSense = Math.max(maxSense, urgency);

          e.laserLine.visible = true;
          const lp = e.laserLine.geometry.attributes.position;
          lp.setXYZ(0, e.pos.x, e.pos.y + 1.24, e.pos.z);
          lp.setXYZ(1, pPos.x, pPos.y + 1.08, pPos.z);
          lp.needsUpdate = true;

          if (e.windupTimer <= 0) {
            e.laserLine.visible = false;
            const isSmg = e.weaponType === 'smg';
            e.attackCooldown = isSmg ? 1.55 : 2.1;
            this._fireThugGun(e, pPos, isSmg);
          }
        } else {
          e.laserLine.visible = false;
          e.attackCooldown -= dt;
          if (e.attackCooldown <= 0 && distToPlayer < 36) {
            e.windupTimer = 0.82;
            this.sound.playSpiderSense();
          }
        }
      } else {
        // Crowbar & Baseball-Bat Street Brawlers: Smart Lateral Flanking AI!
        e.laserLine.visible = false;
        e.bodyPivot.position.y = 0;
        const moveSpeed = 5.4;

        if (distToPlayer > 2.05 && distToPlayer < 26) {
          const toPlayer = new THREE.Vector3(pPos.x - e.pos.x, 0, pPos.z - e.pos.z).normalize();
          const tangent = new THREE.Vector3(-toPlayer.z * e.flankSign, 0, toPlayer.x * e.flankSign);
          // Blend lateral flanking circle when 3.5m - 10m away, then close in for the swing!
          const flankWeight = distToPlayer > 3.4 && distToPlayer < 11 ? 0.62 : 0.15;
          const moveDir = toPlayer.multiplyScalar(1 - flankWeight).addScaledVector(tangent, flankWeight).normalize();

          e.pos.addScaledVector(moveDir, moveSpeed * dt);
          this._clampInsideRoof(e);

          e.animPhase += dt * moveSpeed * 2.5;
          e.legL.rotation.x = Math.sin(e.animPhase) * 0.58;
          e.legR.rotation.x = -Math.sin(e.animPhase) * 0.58;
        }

        if (e.windupTimer > 0) {
          e.windupTimer -= dt;
          // Raise crowbar or baseball bat overhead during windup!
          e.armR.rotation.x = -2.1;
          maxSense = Math.max(maxSense, 1.0 - e.windupTimer / 0.62);
          if (e.windupTimer <= 0) {
            e.armR.rotation.x = 0.4;
            e.attackCooldown = 1.6;
            this._executeThugMeleeSwing(e);
          }
        } else {
          e.attackCooldown -= dt;
          if (e.attackCooldown <= 0 && distToPlayer < 2.65) {
            e.windupTimer = 0.62;
            this.sound.playSpiderSense();
          }
        }
      }
    }

    this.spiderSenseIntensity = THREE.MathUtils.lerp(
      this.spiderSenseIntensity,
      maxSense,
      rawDt * (maxSense > this.spiderSenseIntensity ? 14 : 6)
    );

    // 3. Update Projectiles (Spider-Man Webs & Pistol/SMG Bullets)
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      pr.pos.addScaledVector(pr.vel, dt);

      let remove = pr.life <= 0;

      if (pr.isSpiderWeb && !remove) {
        for (let j = 0; j < this.enemies.length; j++) {
          const e = this.enemies[j];
          if (e.ko) continue;
          const chest = new THREE.Vector3(e.pos.x, e.pos.y + 1.1, e.pos.z);
          if (pr.pos.distanceTo(chest) < 1.18) {
            e.webHits++;
            e.webCocoon.visible = true;
            e.webbedTimer = 4.8;
            e.windupTimer = 0;
            this._registerHit(1, false);
            this.sound.playImpact(false);

            // Realistic Wall-Pin Impact: force push + pin webbed onto nearby brick wall/parapet/AC unit!
            const webPush = pr.vel.clone().setY(0).normalize();
            e.pos.addScaledVector(webPush, 0.85);
            const col = this.city.resolveCharacter(e.pos.clone(), new THREE.Vector3(), 0.95, 1.7);
            if (e.webHits >= 2 || col.hitWall || col.nearLedge) {
              this._pinEnemyToSurface(e);
            }
            remove = true;
            break;
          }
        }
      } else if (!pr.isSpiderWeb && !remove) {
        const playerChest = new THREE.Vector3(pPos.x, pPos.y + 1.05, pPos.z);
        if (pr.pos.distanceTo(playerChest) < 0.85) {
          if (this.traversal.dodgeTimer > 0 || this.slowMoTimer > 0) {
            this.focus = Math.min(this.maxFocus, this.focus + 18);
          } else if (this.traversal.parryTimer > 0) {
            this._emitSparks(playerChest, 8, true);
            this.sound.playParry();
          } else {
            this.health = Math.max(8, this.health - 9);
            this.combo = 0;
            this.rig.addCombatWear(0.65); // real-time bullet graze / combat scuff on suit!
            this.sound.playImpact(false);
          }
          remove = true;
        }
      }

      if (remove) {
        this.scene.remove(pr.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    // 4. Update Disarmed Weapons & Sparks
    for (let i = this.droppedWeapons.length - 1; i >= 0; i--) {
      const w = this.droppedWeapons[i];
      w.life -= dt;
      w.vel.y -= 20 * dt;
      w.mesh.position.addScaledVector(w.vel, dt);
      w.mesh.rotation.x += dt * 12;
      w.mesh.rotation.y += dt * 9;
      if (w.life <= 0) {
        this.scene.remove(w.mesh);
        this.droppedWeapons.splice(i, 1);
      }
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life -= dt;
      s.vel.y -= 18 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        this.sparks.splice(i, 1);
      }
    }

    for (let i = 0; i < this.crimeBeacons.length; i++) {
      const b = this.crimeBeacons[i];
      if (b.cleared) continue;
      const remaining = this.enemies.some((e) => e.crimeIdx === i && !e.ko);
      if (!remaining) {
        b.cleared = true;
        b.light.intensity = 0;
        continue;
      }
      b.phase += dt * 7.5;
      b.light.color.setHex(Math.sin(b.phase) > 0 ? 0xff2424 : 0x2563eb);
      b.light.intensity = 3.5 + Math.abs(Math.sin(b.phase)) * 3.0;
    }
  }

  _clampInsideRoof(e) {
    if (!e.roof) return;
    e.pos.x = THREE.MathUtils.clamp(e.pos.x, e.roof.cx - e.roof.w * 0.45, e.roof.cx + e.roof.w * 0.45);
    e.pos.z = THREE.MathUtils.clamp(e.pos.z, e.roof.cz - e.roof.d * 0.45, e.roof.cz + e.roof.d * 0.45);
  }

  _fireThugGun(enemy, pPos, isSmgBurst = false) {
    const shots = isSmgBurst ? 2 : 1;
    for (let s = 0; s < shots; s++) {
      const start = new THREE.Vector3(enemy.pos.x, enemy.pos.y + 1.22, enemy.pos.z);
      const spread = isSmgBurst ? (s * 0.35) : 0;
      const target = new THREE.Vector3(pPos.x + spread, pPos.y + 1.05, pPos.z - spread);
      const dir = target.sub(start).normalize();

      const tracer = new THREE.Mesh(
        new THREE.BoxGeometry(0.055, 0.055, 0.62),
        new THREE.MeshBasicMaterial({ color: 0xffb340 })
      );
      tracer.position.copy(start).addScaledVector(dir, s * 1.4);
      tracer.lookAt(start.clone().add(dir));
      this.scene.add(tracer);

      this.projectiles.push({
        isSpiderWeb: false,
        mesh: tracer,
        pos: tracer.position,
        vel: dir.multiplyScalar(43),
        life: 1.3
      });
    }
    this._emitSparks(new THREE.Vector3(enemy.pos.x, enemy.pos.y + 1.25, enemy.pos.z), 4, false);
  }

  _executeThugMeleeSwing(enemy) {
    const pPos = this.traversal.position;
    if (enemy.pos.distanceTo(pPos) > 2.85) return;

    if (this.traversal.parryTimer > 0 || this.slowMoTimer > 0) {
      enemy.staggerTimer = 1.65;
      const back = new THREE.Vector3().subVectors(enemy.pos, pPos).normalize();
      enemy.vel.set(back.x * 8.5, 2.5, back.z * 8.5);
      this._emitSparks(pPos.clone().add(new THREE.Vector3(0, 1.2, 0)), 14, true);
      this.sound.playParry();
      this._registerHit(1, true);
      return;
    }

    if (this.traversal.dodgeTimer > 0) {
      this.focus = Math.min(this.maxFocus, this.focus + 15);
      return;
    }

    const dmg = enemy.hasWeapon ? 15 : 9;
    this.health = Math.max(8, this.health - dmg);
    this.combo = 0;
    this.rig.addCombatWear(0.85); // crowbar / baseball bat scuff & grime on Spider-Man's suit!
    this.sound.playImpact(true);

    const knockDir = new THREE.Vector3(pPos.x - enemy.pos.x, 0, pPos.z - enemy.pos.z).normalize();
    if (this.traversal.onRoof && this.traversal.nearLedge) {
      this.traversal.triggerLedgeKnockoff(knockDir);
    } else {
      this.traversal.velocity.addScaledVector(knockDir, 9);
    }
  }
}
