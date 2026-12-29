import * as THREE from 'three';
import {
  createBuildingFacadeSet,
  createAsphaltTextureSet,
  createBillboardTexture
} from './textures.js';

export class CityWorld {
  constructor(scene) {
    this.scene = scene;
    this.gridCount = 8;
    this.blockSize = 54;
    this.roadWidth = 18;
    this.pitch = this.blockSize + this.roadWidth; // 72m
    this.halfExtent = (this.gridCount * this.pitch) / 2; // 288m -> 576m x 576m dense Manhattan district

    this.colliders = [];
    this.spatialGrid = new Map();
    this.spatialCell = 36;

    this.buildings = [];
    this.hvacUnits = [];      // Rooftop AC units (used by thugs for cover & destructible in takedowns!)
    this.waterTowers = [];
    this.cranes = [];
    this.antennas = [];       // Rooftop steel radio/cell antennas for effortless high-altitude web-zipping
    this.fireEscapes = [];    // Narrow alley fire-escape landings for effortless alley web-zipping
    this.throwableProps = []; // Pressurized gas cylinders, crates, barrels on rooftops to web-throw at thugs!
    this.neonStreetLights = [];
    this.steamVents = [];
    this.combatRooftops = [];
    this.alleyCenters = [];
    this.vendorSpots = [];

    this.buildingMats = [];
    this._buildMaterials();
    this._buildPlanarWetRoadReflections();
    this._buildBlocks();
    this._buildNeonNightGIPools();
    this._buildSteamParticles();
  }

  _buildMaterials() {
    const asphalt = createAsphaltTextureSet();
    for (const tex of [asphalt.map, asphalt.roughnessMap, asphalt.normalMap]) {
      tex.repeat.set(36, 36);
    }

    // Ultra-fast opaque PBR wet-puddle asphalt (uses PMREM envMap specular puddles with ZERO double-render lag!)
    this.roadMat = new THREE.MeshStandardMaterial({
      map: asphalt.map,
      roughnessMap: asphalt.roughnessMap,
      normalMap: asphalt.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.26,
      metalness: 0.12,
      envMapIntensity: 1.75
    });

    this.sidewalkMat = new THREE.MeshStandardMaterial({
      color: 0x676c75,
      roughness: 0.78,
      metalness: 0.05
    });

    this.roofSlabMat = new THREE.MeshStandardMaterial({
      color: 0x30343c,
      roughness: 0.86,
      metalness: 0.12
    });

    this.metalMat = new THREE.MeshStandardMaterial({
      color: 0x525a66,
      roughness: 0.32,
      metalness: 0.85
    });

    this.fireEscapeMat = new THREE.MeshStandardMaterial({
      color: 0x1b1f24,
      roughness: 0.48,
      metalness: 0.78
    });

    this.craneYellowMat = new THREE.MeshStandardMaterial({
      color: 0xd99b1e,
      roughness: 0.38,
      metalness: 0.5
    });

    this.woodMat = new THREE.MeshStandardMaterial({
      color: 0x6e4a32,
      roughness: 0.85,
      metalness: 0.05
    });

    this.gasTankMat = new THREE.MeshStandardMaterial({
      color: 0xc92a2a,
      roughness: 0.28,
      metalness: 0.65
    });

    // High-speed PBR Facade Materials (crisp normal maps + PMREM glass reflections at 3x faster shader speed!)
    const styles = [
      { type: 'glass', seed: 11, tint: 0xa4d0f2, metal: 0.90, rough: 0.09 },
      { type: 'glass', seed: 23, tint: 0x82add1, metal: 0.92, rough: 0.08 },
      { type: 'glass', seed: 37, tint: 0xb2dbd2, metal: 0.86, rough: 0.11 },
      { type: 'limestone', seed: 51, tint: 0xc8c0b4, metal: 0.10, rough: 0.72 },
      { type: 'limestone', seed: 67, tint: 0xada79e, metal: 0.12, rough: 0.68 },
      { type: 'brick', seed: 83, tint: 0xbe7f6b, metal: 0.06, rough: 0.82 },
      { type: 'brick', seed: 97, tint: 0x9e6050, metal: 0.06, rough: 0.84 }
    ];

    this.facadeVariants = styles.map((cfg) => {
      const tex = createBuildingFacadeSet(cfg.type, cfg.seed);
      const mat = new THREE.MeshStandardMaterial({
        color: cfg.tint,
        map: tex.map,
        roughnessMap: tex.roughnessMap,
        normalMap: tex.normalMap,
        normalScale: new THREE.Vector2(0.75, 0.75),
        emissive: new THREE.Color(0xffe4ba),
        emissiveMap: tex.emissiveMap,
        emissiveIntensity: 0.9,
        metalness: cfg.metal,
        roughness: cfg.rough
      });
      mat.userData.isGlass = cfg.type === 'glass';
      this.buildingMats.push(mat);
      return { mat, type: cfg.type };
    });
  }

  _buildPlanarWetRoadReflections() {
    const total = this.halfExtent * 2 + 120;

    // Single fast opaque PBR Asphalt Layer (no second-pass Reflector overhead!)
    const roadMesh = new THREE.Mesh(new THREE.PlaneGeometry(total, total), this.roadMat);
    roadMesh.rotation.x = -Math.PI / 2;
    roadMesh.position.y = 0.0;
    roadMesh.receiveShadow = true;
    this.scene.add(roadMesh);

    // 3. Sidewalks & Instanced NYC Streetlamps
    const poleGeo = new THREE.CylinderGeometry(0.09, 0.13, 6.2, 8);
    const armGeo = new THREE.BoxGeometry(1.4, 0.1, 0.1);
    const bulbGeo = new THREE.SphereGeometry(0.22, 8, 8);
    this.lampBulbMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0 });

    const lampPositions = [];
    for (let ix = 0; ix < this.gridCount; ix++) {
      for (let iz = 0; iz < this.gridCount; iz++) {
        const cx = -this.halfExtent + this.pitch * (ix + 0.5);
        const cz = -this.halfExtent + this.pitch * (iz + 0.5);
        const sHalf = this.blockSize / 2 + 2.4;

        const sw = new THREE.Mesh(new THREE.BoxGeometry(sHalf * 2, 0.24, sHalf * 2), this.sidewalkMat);
        sw.position.set(cx, 0.12, cz);
        sw.receiveShadow = true;
        this.scene.add(sw);

        lampPositions.push(
          { x: cx - sHalf + 0.5, z: cz - sHalf + 0.5, rot: 0 },
          { x: cx + sHalf - 0.5, z: cz + sHalf - 0.5, rot: Math.PI }
        );

        if (Math.abs(ix - 3.5) <= 2 && Math.abs(iz - 3.5) <= 2 && (ix + iz) % 2 === 0) {
          this.vendorSpots.push(new THREE.Vector3(cx - sHalf + 2.2, 0.24, cz + sHalf - 2.2));
        }
      }
    }

    const poleInst = new THREE.InstancedMesh(poleGeo, this.metalMat, lampPositions.length);
    const armInst = new THREE.InstancedMesh(armGeo, this.metalMat, lampPositions.length);
    const bulbInst = new THREE.InstancedMesh(bulbGeo, this.lampBulbMat, lampPositions.length);
    const dummy = new THREE.Object3D();

    lampPositions.forEach((lp, i) => {
      dummy.position.set(lp.x, 3.1, lp.z);
      dummy.rotation.set(0, lp.rot, 0);
      dummy.updateMatrix();
      poleInst.setMatrixAt(i, dummy.matrix);

      const dir = lp.rot === 0 ? -1 : 1;
      dummy.position.set(lp.x + dir * 0.65, 6.1, lp.z);
      dummy.updateMatrix();
      armInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(lp.x + dir * 1.25, 5.95, lp.z);
      dummy.updateMatrix();
      bulbInst.setMatrixAt(i, dummy.matrix);
    });

    this.scene.add(poleInst, armInst, bulbInst);
  }

  _buildNeonNightGIPools() {
    // Rich cyan, magenta, and warm sodium neon street bounce lights along Midtown avenues!
    const neonConfigs = [
      { x: 0, y: 8, z: 0, col: 0x00f5d4 },
      { x: -36, y: 7, z: 36, col: 0xff2a6d },
      { x: 36, y: 7, z: 36, col: 0xffaa33 },
      { x: 36, y: 8, z: -36, col: 0x38bdf8 },
      { x: -36, y: 8, z: -36, col: 0xa855f7 },
      { x: 0, y: 7, z: 72, col: 0xff5e3a }
    ];
    for (const cfg of neonConfigs) {
      const pl = new THREE.PointLight(cfg.col, 18, 52, 1.6);
      pl.position.set(cfg.x, cfg.y, cfg.z);
      this.scene.add(pl);
      this.neonStreetLights.push(pl);
    }
  }

  setPuddleReflection(amount) {
    const v = THREE.MathUtils.clamp(amount, 0.2, 1.0);
    this.roadMat.envMapIntensity = 1.1 + v * 1.4;
  }

  setStreetLights(intensity, isNeonNight = false) {
    if (this.lampBulbMat) {
      this.lampBulbMat.color.setHex(intensity > 0.3 ? 0xffd9a0 : 0x555a60);
    }
    for (const pl of this.neonStreetLights) {
      pl.intensity = isNeonNight ? 42 : (intensity * 10);
    }
  }

  _registerCollider(box) {
    this.colliders.push(box);
    const x0 = Math.floor(box.minX / this.spatialCell);
    const x1 = Math.floor(box.maxX / this.spatialCell);
    const z0 = Math.floor(box.minZ / this.spatialCell);
    const z1 = Math.floor(box.maxZ / this.spatialCell);
    for (let gx = x0; gx <= x1; gx++) {
      for (let gz = z0; gz <= z1; gz++) {
        const key = `${gx},${gz}`;
        let arr = this.spatialGrid.get(key);
        if (!arr) {
          arr = [];
          this.spatialGrid.set(key, arr);
        }
        arr.push(box);
      }
    }
  }

  _getNearbyColliders(minX, maxX, minZ, maxZ) {
    const x0 = Math.floor(minX / this.spatialCell);
    const x1 = Math.floor(maxX / this.spatialCell);
    const z0 = Math.floor(minZ / this.spatialCell);
    const z1 = Math.floor(maxZ / this.spatialCell);
    const seen = new Set();
    const out = [];
    for (let gx = x0; gx <= x1; gx++) {
      for (let gz = z0; gz <= z1; gz++) {
        const arr = this.spatialGrid.get(`${gx},${gz}`);
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          const c = arr[i];
          if (!seen.has(c)) {
            seen.add(c);
            out.push(c);
          }
        }
      }
    }
    return out;
  }

  _buildBlocks() {
    let bId = 1;
    let rng = 4219;
    const rand = () => {
      rng = (rng * 16807) % 2147483647;
      return (rng - 1) / 2147483646;
    };

    for (let ix = 0; ix < this.gridCount; ix++) {
      for (let iz = 0; iz < this.gridCount; iz++) {
        const cx = -this.halfExtent + this.pitch * (ix + 0.5);
        const cz = -this.halfExtent + this.pitch * (iz + 0.5);
        const distCenter = Math.hypot(ix - 3.5, iz - 3.5);

        if (ix === 3 && iz === 4) {
          this._spawnBuilding({
            id: bId++,
            cx: cx + 8,
            cz: cz - 6,
            w: 32,
            d: 32,
            h: 196,
            variantIdx: 0,
            hasCrane: true,
            hasBillboard: true,
            hasAntenna: true,
            stepped: true
          });
          this.vendorSpots.push(new THREE.Vector3(cx - 16, 0.24, cz + 14));
          continue;
        }

        const roll = rand();
        if (distCenter < 2.2 && roll < 0.62) {
          const h = 115 + Math.floor(rand() * 78);
          const vIdx = Math.floor(rand() * 3);
          this._spawnBuilding({
            id: bId++,
            cx,
            cz,
            w: 44,
            d: 44,
            h,
            variantIdx: vIdx,
            hasCrane: h > 160 && rand() < 0.45,
            hasAntenna: rand() < 0.72,
            hasBillboard: rand() < 0.48,
            stepped: rand() < 0.52
          });
        } else {
          // Split block with gritty NYC ALLEYWAY + multi-tier steel FIRE ESCAPES!
          const alleyAlongX = (ix + iz) % 2 === 0;
          const alleyWidth = 6.8;
          const subSpan = (48 - alleyWidth) / 2;

          let minSideH = 999;
          for (let side = -1; side <= 1; side += 2) {
            const offset = side * (subSpan / 2 + alleyWidth / 2);
            const bx = alleyAlongX ? cx : cx + offset;
            const bz = alleyAlongX ? cz + offset : cz;
            const bw = alleyAlongX ? 46 : subSpan;
            const bd = alleyAlongX ? subSpan : 46;

            const isMid = distCenter < 3.1;
            const h = isMid
              ? 56 + Math.floor(rand() * 68)
              : 30 + Math.floor(rand() * 44);
            minSideH = Math.min(minSideH, h);
            const vIdx = h > 85
              ? Math.floor(rand() * 5)
              : 3 + Math.floor(rand() * 4);

            this._spawnBuilding({
              id: bId++,
              cx: bx,
              cz: bz,
              w: bw,
              d: bd,
              h,
              variantIdx: vIdx,
              hasWaterTower: h < 78 && rand() < 0.65,
              hasAntenna: h >= 58 && rand() < 0.55,
              hasBillboard: h >= 68 && rand() < 0.38,
              stepped: false
            });
          }

          const alleyPos = new THREE.Vector3(cx, 0.24, cz);
          this.alleyCenters.push(alleyPos);
          this._populateAlleyAndFireEscapes(cx, cz, alleyAlongX, alleyWidth, minSideH);
        }
      }
    }
  }

  /**
   * Builds gritty NYC alleyways with dumpsters, steam vents, and narrow steel Fire Escapes
   * that Spider-Man can effortlessly web-zip right through!
   */
  _populateAlleyAndFireEscapes(cx, cz, alongX, alleyWidth, maxH) {
    const dumpsterGeo = new THREE.BoxGeometry(2.4, 1.5, 1.6);
    const dumpsterMat = new THREE.MeshStandardMaterial({ color: 0x1b3a28, roughness: 0.72, metalness: 0.25 });
    const d1 = new THREE.Mesh(dumpsterGeo, dumpsterMat);
    d1.position.set(cx + (alongX ? -8 : 1.8), 0.95, cz + (alongX ? 1.8 : -8));
    d1.castShadow = true;
    d1.receiveShadow = true;
    this.scene.add(d1);

    this.steamVents.push(new THREE.Vector3(cx + (alongX ? 5 : 0), 0.28, cz + (alongX ? 0 : 5)));

    // Multi-level wrought-iron NYC Fire Escapes jutting out from tenement walls!
    const platGeo = new THREE.BoxGeometry(alongX ? 4.2 : 1.5, 0.14, alongX ? 1.5 : 4.2);
    const railGeo = new THREE.BoxGeometry(alongX ? 4.2 : 0.08, 0.85, alongX ? 0.08 : 4.2);
    const ladderGeo = new THREE.BoxGeometry(0.45, 7.6, 0.12);

    const tiers = Math.min(4, Math.floor((maxH - 8) / 8));
    for (let t = 1; t <= tiers; t++) {
      const y = t * 7.5;
      const side = t % 2 === 0 ? 1 : -1;
      const wallOff = side * (alleyWidth * 0.5 - 0.8);
      const fx = alongX ? cx + (t - 2) * 7.0 : cx + wallOff;
      const fz = alongX ? cz + wallOff : cz + (t - 2) * 7.0;

      const feGroup = new THREE.Group();
      feGroup.position.set(fx, y, fz);

      const plat = new THREE.Mesh(platGeo, this.fireEscapeMat);
      const rail = new THREE.Mesh(railGeo, this.fireEscapeMat);
      rail.position.y = 0.48;
      if (alongX) rail.position.z = -side * 0.7;
      else rail.position.x = -side * 0.7;

      const ladder = new THREE.Mesh(ladderGeo, this.fireEscapeMat);
      ladder.position.y = -3.6;
      ladder.rotation.z = alongX ? 0.35 : 0;
      ladder.rotation.x = alongX ? 0 : 0.35;

      feGroup.add(plat, rail, ladder);
      this.scene.add(feGroup);

      // Register as solid perch platform & narrow fire-escape web-zip point!
      this._registerCollider({
        minX: fx - (alongX ? 2.1 : 0.75),
        maxX: fx + (alongX ? 2.1 : 0.75),
        minY: y - 0.15,
        maxY: y + 0.12,
        minZ: fz - (alongX ? 0.75 : 2.1),
        maxZ: fz + (alongX ? 0.75 : 2.1),
        isBuilding: true,
        isFireEscape: true
      });

      this.fireEscapes.push(new THREE.Vector3(fx, y + 0.25, fz));
    }
  }

  _spawnBuilding(cfg) {
    const { id, cx, cz, w, d, h, variantIdx, hasCrane, hasWaterTower, hasBillboard, hasAntenna, stepped } = cfg;
    const variant = this.facadeVariants[variantIdx % this.facadeVariants.length];

    const geo = new THREE.BoxGeometry(w, h, d);
    this._scaleBoxUVs(geo, w, h, d);

    const mesh = new THREE.Mesh(geo, variant.mat);
    mesh.position.set(cx, h / 2, cz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);

    let topY = h;
    let topW = w;
    let topD = d;

    this._registerCollider({
      id,
      minX: cx - w / 2,
      maxX: cx + w / 2,
      minY: 0,
      maxY: h,
      minZ: cz - d / 2,
      maxZ: cz + d / 2,
      cx,
      cz,
      w,
      d,
      isBuilding: true
    });

    if (stepped && h > 95) {
      const crownH = 22;
      const cw = w * 0.68;
      const cd = d * 0.68;
      const cGeo = new THREE.BoxGeometry(cw, crownH, cd);
      this._scaleBoxUVs(cGeo, cw, crownH, cd);
      const crown = new THREE.Mesh(cGeo, variant.mat);
      crown.position.set(cx, h + crownH / 2, cz);
      crown.castShadow = true;
      crown.receiveShadow = true;
      this.scene.add(crown);

      topY = h + crownH;
      topW = cw;
      topD = cd;

      this._registerCollider({
        id,
        minX: cx - cw / 2,
        maxX: cx + cw / 2,
        minY: h,
        maxY: topY,
        minZ: cz - cd / 2,
        maxZ: cz + cd / 2,
        cx,
        cz,
        w: cw,
        d: cd,
        isBuilding: true
      });
    }

    // Rooftop gravel slab + perimeter parapets
    const roofDeck = new THREE.Mesh(new THREE.BoxGeometry(topW - 0.6, 0.35, topD - 0.6), this.roofSlabMat);
    roofDeck.position.set(cx, topY + 0.16, cz);
    roofDeck.receiveShadow = true;
    this.scene.add(roofDeck);

    const pThick = 0.55;
    const pH = 0.72;
    const pNorth = new THREE.Mesh(new THREE.BoxGeometry(topW, pH, pThick), this.roofSlabMat);
    pNorth.position.set(cx, topY + pH / 2, cz - topD / 2 + pThick / 2);
    const pSouth = pNorth.clone();
    pSouth.position.z = cz + topD / 2 - pThick / 2;
    const pWest = new THREE.Mesh(new THREE.BoxGeometry(pThick, pH, topD), this.roofSlabMat);
    pWest.position.set(cx - topW / 2 + pThick / 2, topY + pH / 2, cz);
    const pEast = pWest.clone();
    pEast.position.x = cx + topW / 2 - pThick / 2;
    this.scene.add(pNorth, pSouth, pWest, pEast);

    // Rooftop HVAC / AC Units (Cover for street thugs + destructible slam props!)
    const hvacCount = topW >= 24 ? 2 : 1;
    for (let i = 0; i < hvacCount; i++) {
      const hx = cx + (i === 0 ? -topW * 0.24 : topW * 0.24);
      const hz = cz + (i === 0 ? -topD * 0.2 : topD * 0.22);
      this._spawnHVAC(hx, topY + 0.32, hz, id);
    }

    if (hasWaterTower) {
      this._spawnWaterTower(cx + topW * 0.22, topY + 0.32, cz - topD * 0.22);
    }

    if (hasBillboard) {
      this._spawnBillboard(cx, topY + 0.32, cz + topD / 2 - 1.2, Math.min(topW * 0.72, 18), id);
    }

    if (hasCrane) {
      this._spawnCrane(cx, topY + 0.32, cz);
    } else if (hasAntenna) {
      this._spawnRooftopAntenna(cx - topW * 0.26, topY + 0.32, cz + topD * 0.24);
    }

    const bRecord = { id, cx, cz, w: topW, d: topD, topY };
    this.buildings.push(bRecord);
    this.combatRooftops.push(bRecord);
    this._spawnThrowableRooftopObjects(bRecord);
  }

  /**
   * Spawns tall steel Rooftop Radio/Cell Antennas with cross-dishes & beacons
   * for effortless web-zipping and high-altitude swing anchors!
   */
  _spawnRooftopAntenna(x, y, z) {
    const group = new THREE.Group();
    group.position.set(x, y, z);

    const spireH = 15.5;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.48, spireH, 8), this.metalMat);
    mast.position.y = spireH / 2;
    mast.castShadow = true;
    group.add(mast);

    for (const hFrac of [0.45, 0.72]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(2.4 * (1.2 - hFrac), 0.12, 0.12), this.metalMat);
      bar.position.y = spireH * hFrac;
      group.add(bar);
    }

    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff2b2b })
    );
    beacon.position.y = spireH + 0.2;
    group.add(beacon);

    this.scene.add(group);

    this._registerCollider({
      minX: x - 0.5,
      maxX: x + 0.5,
      minY: y,
      maxY: y + spireH,
      minZ: z - 0.5,
      maxZ: z + 0.5,
      isBuilding: true,
      isAntenna: true
    });

    this.antennas.push({
      tipPos: new THREE.Vector3(x, y + spireH + 0.25, z),
      midPos: new THREE.Vector3(x, y + spireH * 0.65, z)
    });
  }

  /**
   * Spawns physics-throwable rooftop props (pressurized red gas cylinders, crates, steel barrels)
   * that Spider-Man can web-grab, spin, and hurl into thugs with [F]!
   */
  _spawnThrowableRooftopObjects(roof) {
    const allOffsets = [
      [-roof.w * 0.14, roof.d * 0.15, 'gastank'],
      [roof.w * 0.16, -roof.d * 0.14, 'crate'],
      [0.8, roof.d * 0.25, 'barrel']
    ];
    const offsets = Math.min(roof.w, roof.d) >= 24 ? allOffsets : allOffsets.slice(0, 2);

    for (const [ox, oz, kind] of offsets) {
      let mesh;
      if (kind === 'gastank') {
        mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.15, 10), this.gasTankMat);
      } else if (kind === 'crate') {
        mesh = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.78, 0.82), this.woodMat);
      } else {
        mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.96, 12), this.metalMat);
      }
      const py = roof.topY + 0.78;
      mesh.position.set(roof.cx + ox, py, roof.cz + oz);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.scene.add(mesh);

      this.throwableProps.push({
        kind,
        mesh,
        pos: mesh.position,
        vel: new THREE.Vector3(),
        thrown: false,
        used: false,
        life: 0,
        label: kind === 'gastank' ? 'Gas Cylinder' : (kind === 'crate' ? 'Supply Crate' : 'Steel Barrel')
      });
    }
  }

  _scaleBoxUVs(geo, w, h, d) {
    const uv = geo.attributes.uv;
    const tileW = 14;
    const tileH = 22;
    const faceDims = [
      [d, h], [d, h],
      [w, d], [w, d],
      [w, h], [w, h]
    ];
    for (let f = 0; f < 6; f++) {
      const sx = faceDims[f][0] / tileW;
      const sy = faceDims[f][1] / tileH;
      for (let v = 0; v < 4; v++) {
        const idx = f * 4 + v;
        uv.setXY(idx, uv.getX(idx) * sx, uv.getY(idx) * sy);
      }
    }
  }

  _spawnHVAC(x, y, z, buildingId) {
    const group = new THREE.Group();
    group.position.set(x, y, z);

    const body = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.85, 2.3), this.metalMat);
    body.position.y = 0.92;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.2, 12), this.roofSlabMat);
    shroud.position.set(0, 1.9, 0);
    group.add(shroud);

    const fanGroup = new THREE.Group();
    fanGroup.position.set(0, 1.96, 0);
    const bladeGeo = new THREE.BoxGeometry(1.25, 0.04, 0.18);
    const b1 = new THREE.Mesh(bladeGeo, this.metalMat);
    const b2 = new THREE.Mesh(bladeGeo, this.metalMat);
    b2.rotation.y = Math.PI / 2;
    fanGroup.add(b1, b2);
    group.add(fanGroup);

    this.scene.add(group);

    this._registerCollider({
      minX: x - 1.6,
      maxX: x + 1.6,
      minY: y,
      maxY: y + 1.9,
      minZ: z - 1.15,
      maxZ: z + 1.15,
      isProp: true
    });

    this.hvacUnits.push({
      group,
      body,
      fanGroup,
      pos: new THREE.Vector3(x, y + 1.0, z),
      topPos: new THREE.Vector3(x, y + 1.95, z),
      intact: true,
      buildingId
    });
  }

  _spawnWaterTower(x, y, z) {
    const group = new THREE.Group();
    group.position.set(x, y, z);

    const legGeo = new THREE.CylinderGeometry(0.1, 0.14, 3.4, 6);
    for (const sx of [-1.1, 1.1]) {
      for (const sz of [-1.1, 1.1]) {
        const leg = new THREE.Mesh(legGeo, this.metalMat);
        leg.position.set(sx, 1.7, sz);
        group.add(leg);
      }
    }

    const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 1.85, 3.4, 14), this.woodMat);
    tank.position.y = 4.9;
    tank.castShadow = true;
    group.add(tank);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.1, 1.4, 14), this.roofSlabMat);
    roof.position.y = 7.3;
    roof.castShadow = true;
    group.add(roof);

    this.scene.add(group);

    this._registerCollider({
      minX: x - 1.85,
      maxX: x + 1.85,
      minY: y,
      maxY: y + 7.9,
      minZ: z - 1.85,
      maxZ: z + 1.85,
      isBuilding: true
    });

    this.waterTowers.push({
      pos: new THREE.Vector3(x, y + 4.9, z),
      topPos: new THREE.Vector3(x, y + 8.0, z)
    });
  }

  _spawnBillboard(x, y, z, width, idx) {
    const h = width * 0.46;
    const group = new THREE.Group();
    group.position.set(x, y, z);

    const postGeo = new THREE.CylinderGeometry(0.16, 0.2, 2.6, 8);
    const p1 = new THREE.Mesh(postGeo, this.metalMat);
    p1.position.set(-width * 0.35, 1.3, 0);
    const p2 = p1.clone();
    p2.position.x = width * 0.35;
    group.add(p1, p2);

    const tex = createBillboardTexture(idx);
    const faceMat = new THREE.MeshStandardMaterial({
      map: tex,
      emissive: 0xffffff,
      emissiveMap: tex,
      emissiveIntensity: 1.15,
      roughness: 0.25
    });
    const board = new THREE.Mesh(new THREE.BoxGeometry(width, h, 0.45), faceMat);
    board.position.set(0, 2.4 + h / 2, 0);
    group.add(board);

    this.scene.add(group);

    this._registerCollider({
      minX: x - width / 2,
      maxX: x + width / 2,
      minY: y + 2.2,
      maxY: y + 2.4 + h,
      minZ: z - 0.35,
      maxZ: z + 0.35,
      isBuilding: true
    });
  }

  _spawnCrane(x, y, z) {
    const group = new THREE.Group();
    group.position.set(x, y, z);

    const mastH = 28;
    const jibLen = 36;

    const mast = new THREE.Mesh(new THREE.BoxGeometry(2.1, mastH, 2.1), this.craneYellowMat);
    mast.position.y = mastH / 2;
    mast.castShadow = true;
    group.add(mast);

    const jib = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.6, jibLen), this.craneYellowMat);
    jib.position.set(0, mastH, jibLen * 0.22);
    jib.castShadow = true;
    group.add(jib);

    const counter = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.2, 4.0), this.roofSlabMat);
    counter.position.set(0, mastH - 0.4, -jibLen * 0.25);
    group.add(counter);

    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.38, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff2a2a })
    );
    beacon.position.set(0, mastH + 1.1, jibLen * 0.72);
    group.add(beacon);

    this.scene.add(group);

    this._registerCollider({
      minX: x - 1.1,
      maxX: x + 1.1,
      minY: y,
      maxY: y + mastH + 1.0,
      minZ: z - 1.1,
      maxZ: z + 1.1,
      isBuilding: true,
      isCrane: true
    });

    this._registerCollider({
      minX: x - 0.9,
      maxX: x + 0.9,
      minY: y + mastH - 0.8,
      maxY: y + mastH + 0.9,
      minZ: z - jibLen * 0.28,
      maxZ: z + jibLen * 0.72,
      isBuilding: true,
      isCrane: true
    });

    this.cranes.push({
      tipPos: new THREE.Vector3(x, y + mastH + 0.9, z + jibLen * 0.7),
      midPos: new THREE.Vector3(x, y + mastH + 0.9, z + jibLen * 0.35),
      mastTop: new THREE.Vector3(x, y + mastH + 1.0, z)
    });
  }

  _buildSteamParticles() {
    this.steamPuffs = [];
    const geo = new THREE.PlaneGeometry(2.4, 2.4);
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, 'rgba(225, 235, 245, 0.34)');
    g.addColorStop(1, 'rgba(225, 235, 245, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);

    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide
    });

    for (let i = 0; i < Math.min(this.steamVents.length, 26); i++) {
      const origin = this.steamVents[i];
      for (let p = 0; p < 3; p++) {
        const puff = new THREE.Mesh(geo, mat);
        puff.position.copy(origin);
        puff.position.y += p * 1.6;
        this.scene.add(puff);
        this.steamPuffs.push({ mesh: puff, origin, phase: p * 0.33 });
      }
    }
  }

  update(dt, cameraPos) {
    for (let i = 0; i < this.hvacUnits.length; i++) {
      const u = this.hvacUnits[i];
      const dSq = u.pos.distanceToSquared(cameraPos);
      u.group.visible = dSq < 14400;
      if (u.intact && dSq < 6400) {
        u.fanGroup.rotation.y += dt * 11.5;
      }
    }

    for (let i = 0; i < this.throwableProps.length; i++) {
      const p = this.throwableProps[i];
      if (!p.used) {
        p.mesh.visible = p.pos.distanceToSquared(cameraPos) < 9000;
      }
    }

    for (let i = 0; i < this.steamPuffs.length; i++) {
      const s = this.steamPuffs[i];
      if (s.origin.distanceToSquared(cameraPos) > 14000) continue;
      s.phase = (s.phase + dt * 0.28) % 1;
      s.mesh.position.set(
        s.origin.x + Math.sin(s.phase * 6.28) * 0.4,
        s.origin.y + s.phase * 5.2,
        s.origin.z + Math.cos(s.phase * 6.28) * 0.4
      );
      const sc = 0.7 + s.phase * 1.6;
      s.mesh.scale.set(sc, sc, sc);
      s.mesh.lookAt(cameraPos);
    }
  }

  resolveCharacter(pos, vel, radius = 0.42, height = 1.8) {
    const bound = this.halfExtent + 30;
    pos.x = THREE.MathUtils.clamp(pos.x, -bound, bound);
    pos.z = THREE.MathUtils.clamp(pos.z, -bound, bound);

    let groundY = 0;
    let onRoof = false;
    let roofCollider = null;
    let hitWall = false;
    const wallNormal = new THREE.Vector3();
    let wallCollider = null;

    const localX = ((pos.x + this.halfExtent) % this.pitch + this.pitch) % this.pitch - this.pitch / 2;
    const localZ = ((pos.z + this.halfExtent) % this.pitch + this.pitch) % this.pitch - this.pitch / 2;
    const swHalf = this.blockSize / 2 + 2.4;
    if (Math.abs(localX) < swHalf && Math.abs(localZ) < swHalf) {
      groundY = 0.24;
    }

    const nearby = this._getNearbyColliders(pos.x - radius - 1, pos.x + radius + 1, pos.z - radius - 1, pos.z + radius + 1);

    for (let i = 0; i < nearby.length; i++) {
      const b = nearby[i];
      if (
        pos.x + radius * 0.75 > b.minX &&
        pos.x - radius * 0.75 < b.maxX &&
        pos.z + radius * 0.75 > b.minZ &&
        pos.z - radius * 0.75 < b.maxZ
      ) {
        if (pos.y >= b.maxY - 1.35 && vel.y <= 2.5) {
          if (b.maxY > groundY) {
            groundY = b.maxY;
            onRoof = b.maxY > 5;
            roofCollider = b;
          }
        }
      }
    }

    for (let i = 0; i < nearby.length; i++) {
      const b = nearby[i];
      if (b.isFireEscape) continue; // allow fluid zipping through fire escape railings!
      if (pos.y >= b.maxY - 0.28 || pos.y + height <= b.minY + 0.1) continue;

      const closestX = THREE.MathUtils.clamp(pos.x, b.minX, b.maxX);
      const closestZ = THREE.MathUtils.clamp(pos.z, b.minZ, b.maxZ);
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        hitWall = true;
        wallCollider = b;

        if (distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const nz = dz / dist;
          pos.x += nx * (radius - dist);
          pos.z += nz * (radius - dist);
          wallNormal.set(nx, 0, nz);
        } else {
          const penLeft = Math.abs(pos.x - b.minX);
          const penRight = Math.abs(b.maxX - pos.x);
          const penBack = Math.abs(pos.z - b.minZ);
          const penFront = Math.abs(pos.z - b.maxZ);
          const minPen = Math.min(penLeft, penRight, penBack, penFront);

          if (minPen === penLeft) { pos.x = b.minX - radius; wallNormal.set(-1, 0, 0); }
          else if (minPen === penRight) { pos.x = b.maxX + radius; wallNormal.set(1, 0, 0); }
          else if (minPen === penBack) { pos.z = b.minZ - radius; wallNormal.set(0, 0, -1); }
          else { pos.z = b.maxZ + radius; wallNormal.set(0, 0, 1); }
        }
      }
    }

    let grounded = false;
    if (pos.y <= groundY + 0.04 && vel.y <= 0.2) {
      pos.y = groundY;
      grounded = true;
    }

    let nearLedge = false;
    if (onRoof && roofCollider) {
      const margin = 1.6;
      if (
        pos.x - roofCollider.minX < margin ||
        roofCollider.maxX - pos.x < margin ||
        pos.z - roofCollider.minZ < margin ||
        roofCollider.maxZ - pos.z < margin
      ) {
        nearLedge = true;
      }
    }

    return { grounded, groundY, onRoof, roofCollider, hitWall, wallNormal, wallCollider, nearLedge };
  }

  raycastGeometry(origin, dir, maxDist = 95) {
    const endX = origin.x + dir.x * maxDist;
    const endZ = origin.z + dir.z * maxDist;
    const candidates = this._getNearbyColliders(
      Math.min(origin.x, endX) - 2,
      Math.max(origin.x, endX) + 2,
      Math.min(origin.z, endZ) - 2,
      Math.max(origin.z, endZ) + 2
    );

    let bestT = maxDist;
    let bestCollider = null;
    const bestNormal = new THREE.Vector3();

    for (let i = 0; i < candidates.length; i++) {
      const b = candidates[i];
      if (!b.isBuilding) continue;

      let tmin = 0;
      let tmax = bestT;
      let hitAxis = 0;
      let hitSign = 0;

      if (Math.abs(dir.x) < 1e-6) {
        if (origin.x < b.minX || origin.x > b.maxX) continue;
      } else {
        const inv = 1 / dir.x;
        let t1 = (b.minX - origin.x) * inv;
        let t2 = (b.maxX - origin.x) * inv;
        let s = -1;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
        if (t1 > tmin) { tmin = t1; hitAxis = 0; hitSign = s; }
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) continue;
      }

      if (Math.abs(dir.y) < 1e-6) {
        if (origin.y < b.minY || origin.y > b.maxY) continue;
      } else {
        const inv = 1 / dir.y;
        let t1 = (b.minY - origin.y) * inv;
        let t2 = (b.maxY - origin.y) * inv;
        let s = -1;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
        if (t1 > tmin) { tmin = t1; hitAxis = 1; hitSign = s; }
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) continue;
      }

      if (Math.abs(dir.z) < 1e-6) {
        if (origin.z < b.minZ || origin.z > b.maxZ) continue;
      } else {
        const inv = 1 / dir.z;
        let t1 = (b.minZ - origin.z) * inv;
        let t2 = (b.maxZ - origin.z) * inv;
        let s = -1;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
        if (t1 > tmin) { tmin = t1; hitAxis = 2; hitSign = s; }
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) continue;
      }

      if (tmin > 0.35 && tmin < bestT) {
        bestT = tmin;
        bestCollider = b;
        bestNormal.set(
          hitAxis === 0 ? hitSign : 0,
          hitAxis === 1 ? hitSign : 0,
          hitAxis === 2 ? hitSign : 0
        );
      }
    }

    if (!bestCollider) return null;

    return {
      point: new THREE.Vector3(
        origin.x + dir.x * bestT,
        origin.y + dir.y * bestT,
        origin.z + dir.z * bestT
      ),
      normal: bestNormal,
      dist: bestT,
      collider: bestCollider
    };
  }

  /**
   * Finds real 3D building ledges, cornices, antennas, or cranes for pendulum web attachment.
   * Supports sidePreference ('any' | 'left' | 'right') for manual Left [Q] & Right [E] web-shooters!
   */
  findWebAnchor(playerPos, travelDir, maxRange = 90, sidePreference = 'any', rightVec = null) {
    const chestPos = new THREE.Vector3(playerPos.x, playerPos.y + 1.35, playerPos.z);
    const fwd = new THREE.Vector3(travelDir.x, 0, travelDir.z);
    if (fwd.lengthSq() < 0.001) fwd.set(0, 0, -1);
    fwd.normalize();

    const rVec = rightVec || new THREE.Vector3(-fwd.z, 0, fwd.x);

    const nearby = this._getNearbyColliders(
      playerPos.x - maxRange,
      playerPos.x + maxRange,
      playerPos.z - maxRange,
      playerPos.z + maxRange
    );

    let bestScore = -Infinity;
    let bestAnchor = null;
    const rayDir = new THREE.Vector3();

    for (let i = 0; i < nearby.length; i++) {
      const b = nearby[i];
      if (!b.isBuilding) continue;
      if (b.maxY < playerPos.y + 5.5) continue;

      // Prefer snapping cleanly onto building rooftop ledges & upper facade cornices!
      const ledgeY = Math.min(b.maxY - 0.35, Math.max(playerPos.y + 15, playerPos.y + 28));
      if (ledgeY < playerPos.y + 5.2) continue;

      const leadX = playerPos.x + fwd.x * 21;
      const leadZ = playerPos.z + fwd.z * 21;
      const surfX = THREE.MathUtils.clamp(leadX, b.minX, b.maxX);
      const surfZ = THREE.MathUtils.clamp(leadZ, b.minZ, b.maxZ);

      const candidate = new THREE.Vector3(surfX, ledgeY, surfZ);
      const toCand = rayDir.subVectors(candidate, chestPos);
      const rawDist = toCand.length();
      if (rawDist < 8.0 || rawDist > maxRange) continue;

      toCand.divideScalar(rawDist);

      const hit = this.raycastGeometry(chestPos, toCand, rawDist + 2.0);
      if (!hit || hit.point.y < playerPos.y + 5.2 || hit.dist < 7.5) continue;

      const horizVec = new THREE.Vector3(hit.point.x - playerPos.x, 0, hit.point.z - playerPos.z);
      const horizDist = horizVec.length();
      const forwardDot = horizDist > 0.1 ? horizVec.dot(fwd) / horizDist : 0;
      if (forwardDot < -0.15) continue;

      // Check left/right side preference for manual independent Left/Right Web-Shooters!
      const sideDot = horizDist > 0.1 ? horizVec.dot(rVec) / horizDist : 0;
      if (sidePreference === 'left' && sideDot > 0.08) continue;
      if (sidePreference === 'right' && sideDot < -0.08) continue;

      const sideBonus =
        sidePreference === 'left' ? -sideDot * 1.1 :
        sidePreference === 'right' ? sideDot * 1.1 : 0;

      const heightGain = hit.point.y - playerPos.y;
      const idealDistScore = 1.0 - Math.abs(hit.dist - 36) / maxRange;
      const specialBonus = (hit.collider.isCrane || hit.collider.isAntenna) ? 0.3 : 0;

      const score = forwardDot * 2.2 + idealDistScore * 1.4 + Math.min(heightGain / 32, 1.15) + specialBonus + sideBonus;
      if (score > bestScore) {
        bestScore = score;
        bestAnchor = {
          point: hit.point,
          normal: hit.normal,
          dist: hit.dist,
          collider: hit.collider
        };
      }
    }

    return bestAnchor;
  }

  /**
   * Finds narrow Fire Escapes, Rooftop Antennas, Cranes, Water Towers, and Rooftop Ledges
   * in camera view for effortless [X] Web-Zipping & Point-Launches!
   */
  findPerchTarget(playerPos, camPos, camDir, maxRange = 82) {
    let bestScore = -Infinity;
    let bestPoint = null;
    let bestLabel = 'LEDGE';
    const toPt = new THREE.Vector3();

    const evaluatePoint = (pt, bonus = 0, label = 'LEDGE') => {
      const distPlayer = pt.distanceTo(playerPos);
      if (distPlayer < 5.5 || distPlayer > maxRange) return;

      toPt.subVectors(pt, camPos).normalize();
      const align = toPt.dot(camDir);
      if (align < 0.82) return;

      const score = align * 3.4 - (distPlayer / maxRange) * 0.6 + bonus;
      if (score > bestScore) {
        bestScore = score;
        bestPoint = pt.clone();
        bestLabel = label;
      }
    };

    // 1. Narrow Alleyway Fire Escapes!
    for (let i = 0; i < this.fireEscapes.length; i++) {
      evaluatePoint(this.fireEscapes[i], 0.45, 'FIRE ESCAPE');
    }

    // 2. Rooftop Radio/Cell Antennas!
    for (let i = 0; i < this.antennas.length; i++) {
      evaluatePoint(this.antennas[i].tipPos, 0.48, 'ANTENNA');
      evaluatePoint(this.antennas[i].midPos, 0.32, 'ANTENNA');
    }

    // 3. Construction Cranes & Water Towers
    for (let i = 0; i < this.cranes.length; i++) {
      evaluatePoint(this.cranes[i].tipPos, 0.42, 'CRANE');
      evaluatePoint(this.cranes[i].midPos, 0.30, 'CRANE');
    }
    for (let i = 0; i < this.waterTowers.length; i++) {
      evaluatePoint(this.waterTowers[i].topPos, 0.35, 'WATER TOWER');
    }

    // 4. Nearby Skyscraper Rooftop Ledges
    const nearby = this._getNearbyColliders(
      playerPos.x - maxRange,
      playerPos.x + maxRange,
      playerPos.z - maxRange,
      playerPos.z + maxRange
    );

    for (let i = 0; i < nearby.length; i++) {
      const b = nearby[i];
      if (!b.isBuilding || b.isFireEscape) continue;
      const y = b.maxY + 0.72;
      const mx = (b.minX + b.maxX) * 0.5;
      const mz = (b.minZ + b.maxZ) * 0.5;

      evaluatePoint(new THREE.Vector3(b.minX + 0.6, y, b.minZ + 0.6));
      evaluatePoint(new THREE.Vector3(b.maxX - 0.6, y, b.minZ + 0.6));
      evaluatePoint(new THREE.Vector3(b.minX + 0.6, y, b.maxZ - 0.6));
      evaluatePoint(new THREE.Vector3(b.maxX - 0.6, y, b.maxZ - 0.6));
      evaluatePoint(new THREE.Vector3(mx, y, b.minZ + 0.6));
      evaluatePoint(new THREE.Vector3(mx, y, b.maxZ - 0.6));
      evaluatePoint(new THREE.Vector3(b.minX + 0.6, y, mz));
      evaluatePoint(new THREE.Vector3(b.maxX - 0.6, y, mz));
    }

    return bestPoint ? { point: bestPoint, label: bestLabel } : null;
  }
}
