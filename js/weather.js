import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { Lensflare, LensflareElement } from 'three/addons/objects/Lensflare.js';

export const WEATHER_PRESETS = [
  {
    id: 'sunset',
    label: 'GOLDEN HOUR SUNSET',
    turbidity: 8.5,
    rayleigh: 2.9,
    mieCoefficient: 0.012,
    mieDirectionalG: 0.92,
    usePhysicalSky: true,
    skyTop: '#18264a',
    skyHorizon: '#ee7539',
    skyBottom: '#181420',
    fogColor: 0xd4714a,
    fogDensity: 0.0021,
    sunColor: 0xff9447,
    sunIntensity: 4.2,
    sunDir: new THREE.Vector3(-0.71, 0.21, -0.67).normalize(),
    hemiSky: 0xffb685,
    hemiGround: 0x262134,
    hemiIntensity: 1.15,
    giBounceColor: 0xff7b3d,
    giBounceIntensity: 0.85,
    roadRoughness: 0.22,
    puddleReflectivity: 0.72,
    windowEmissive: 0.92,
    streetLightIntensity: 1.15,
    volumetricShaftOpacity: 0.16,
    rain: false,
    exposure: 1.06
  },
  {
    id: 'rain',
    label: 'RAINY NEON NIGHT',
    turbidity: 2.0,
    rayleigh: 0.4,
    mieCoefficient: 0.005,
    mieDirectionalG: 0.8,
    usePhysicalSky: false,
    skyTop: '#040710',
    skyHorizon: '#101d36',
    skyBottom: '#03050a',
    fogColor: 0x0b1426,
    fogDensity: 0.0029,
    sunColor: 0x6794e0,
    sunIntensity: 1.35,
    sunDir: new THREE.Vector3(0.38, 0.74, 0.55).normalize(),
    hemiSky: 0x3b64ad,
    hemiGround: 0x0c1428,
    hemiIntensity: 0.82,
    giBounceColor: 0x00d4ff,
    giBounceIntensity: 1.25,
    roadRoughness: 0.07, // soaking wet mirror-reflective asphalt
    puddleReflectivity: 1.0,
    windowEmissive: 1.75,
    streetLightIntensity: 2.5,
    volumetricShaftOpacity: 0.09,
    rain: true,
    exposure: 1.18
  },
  {
    id: 'fog',
    label: 'VOLUMETRIC URBAN FOG',
    turbidity: 14.0,
    rayleigh: 1.2,
    mieCoefficient: 0.035,
    mieDirectionalG: 0.94,
    usePhysicalSky: true,
    skyTop: '#5e7085',
    skyHorizon: '#c2ced9',
    skyBottom: '#3c4550',
    fogColor: 0xb4c2cf,
    fogDensity: 0.0054,
    sunColor: 0xfff0d9,
    sunIntensity: 2.25,
    sunDir: new THREE.Vector3(0.54, 0.36, -0.76).normalize(),
    hemiSky: 0xd8e4f0,
    hemiGround: 0x464e57,
    hemiIntensity: 1.3,
    giBounceColor: 0xcbd5e1,
    giBounceIntensity: 0.7,
    roadRoughness: 0.24,
    puddleReflectivity: 0.65,
    windowEmissive: 0.55,
    streetLightIntensity: 0.85,
    volumetricShaftOpacity: 0.22,
    rain: false,
    exposure: 0.98
  },
  {
    id: 'day',
    label: 'CRISP RAY-LIT DAY',
    turbidity: 3.2,
    rayleigh: 1.65,
    mieCoefficient: 0.004,
    mieDirectionalG: 0.85,
    usePhysicalSky: true,
    skyTop: '#1b4f8c',
    skyHorizon: '#a4ccf0',
    skyBottom: '#2b3440',
    fogColor: 0x97bce0,
    fogDensity: 0.0012,
    sunColor: 0xfff7ea,
    sunIntensity: 4.1,
    sunDir: new THREE.Vector3(0.48, 0.75, -0.45).normalize(),
    hemiSky: 0xb5d8ff,
    hemiGround: 0x3b424d,
    hemiIntensity: 1.25,
    giBounceColor: 0x93c5fd,
    giBounceIntensity: 0.65,
    roadRoughness: 0.44,
    puddleReflectivity: 0.42,
    windowEmissive: 0.22,
    streetLightIntensity: 0.0,
    volumetricShaftOpacity: 0.10,
    rain: false,
    exposure: 1.02
  }
];

function createFlareTexture(size = 128, inner = 'rgba(255,245,220,1)', outer = 'rgba(255,140,60,0)') {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.35, 'rgba(255,190,120,0.42)');
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}

export class AtmosphereSystem {
  constructor(scene, renderer) {
    this.scene = scene;
    this.renderer = renderer;
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.pmrem.compileEquirectangularShader();
    this.currentEnvRT = null;

    this.presetIndex = 0;
    this.currentPreset = WEATHER_PRESETS[0];

    // 1. Preetham Physical Atmospheric Scattering Sky (Day / Golden Hour / Volumetric Fog)
    this.physicalSky = new Sky();
    this.physicalSky.scale.setScalar(1800);
    this.scene.add(this.physicalSky);

    // 2. Deep Neon Night Sky Dome (used during Rainy Neon Night)
    const nightGeo = new THREE.SphereGeometry(920, 32, 20);
    this.nightSkyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color('#040710') },
        horizonColor: { value: new THREE.Color('#101d36') },
        bottomColor: { value: new THREE.Color('#03050a') }
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 bottomColor;
        varying vec3 vDir;
        void main() {
          float h = vDir.y;
          vec3 col = h >= 0.0
            ? mix(horizonColor, topColor, pow(clamp(h, 0.0, 1.0), 0.48))
            : mix(horizonColor, bottomColor, pow(clamp(-h, 0.0, 1.0), 0.45));
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    this.nightDome = new THREE.Mesh(nightGeo, this.nightSkyMat);
    this.nightDome.visible = false;
    this.scene.add(this.nightDome);

    // 3. High-Resolution Key Directional Sun/Moon Light + Anamorphic Lensflare
    this.sunLight = new THREE.DirectionalLight(0xff9447, 4.2);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 1024;
    this.sunLight.shadow.mapSize.height = 1024;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 280;
    const d = 78;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.00035;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const lensflare = new Lensflare();
    const mainFlareTex = createFlareTexture(128, 'rgba(255,250,235,0.95)', 'rgba(255,140,60,0)');
    const ghostTex = createFlareTexture(64, 'rgba(130,210,255,0.35)', 'rgba(130,210,255,0)');
    lensflare.addElement(new LensflareElement(mainFlareTex, 240, 0));
    lensflare.addElement(new LensflareElement(ghostTex, 56, 0.45));
    lensflare.addElement(new LensflareElement(ghostTex, 88, 0.72));
    this.sunLight.add(lensflare);
    this.lensflare = lensflare;

    // 4. Simulated Global Illumination Bounce Fill Directional Light + Hemisphere Sky Bounce
    this.giBounceLight = new THREE.DirectionalLight(0xff7b3d, 0.85);
    this.giBounceLight.castShadow = false;
    this.scene.add(this.giBounceLight);

    this.hemiLight = new THREE.HemisphereLight(0xffb685, 0x262134, 1.15);
    this.scene.add(this.hemiLight);

    // 5. Volumetric Atmospheric Fog & Rain
    this.scene.fog = new THREE.FogExp2(this.currentPreset.fogColor, this.currentPreset.fogDensity);
    this._initRain();

    this.cityHooks = null;
    this.applyPreset(0);
  }

  _initRain() {
    this.rainCount = 1400;
    const positions = new Float32Array(this.rainCount * 6);
    this.rainSeeds = new Float32Array(this.rainCount * 3);

    for (let i = 0; i < this.rainCount; i++) {
      const rx = (Math.random() - 0.5) * 95;
      const ry = Math.random() * 68;
      const rz = (Math.random() - 0.5) * 95;
      this.rainSeeds[i * 3] = rx;
      this.rainSeeds[i * 3 + 1] = ry;
      this.rainSeeds[i * 3 + 2] = rz;

      positions[i * 6] = rx;
      positions[i * 6 + 1] = ry;
      positions[i * 6 + 2] = rz;
      positions[i * 6 + 3] = rx + 0.22;
      positions[i * 6 + 4] = ry - 1.75;
      positions[i * 6 + 5] = rz + 0.12;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0xbfe0ff,
      transparent: true,
      opacity: 0.45,
      depthWrite: false
    });
    this.rainLines = new THREE.LineSegments(geo, mat);
    this.rainLines.frustumCulled = false;
    this.rainLines.visible = false;
    this.scene.add(this.rainLines);
  }

  _bakeEnvironmentMap(preset) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d');

    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, preset.skyTop);
    grad.addColorStop(0.47, preset.skyHorizon);
    grad.addColorStop(0.53, '#171c28');
    grad.addColorStop(1.0, preset.skyBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    // High-energy sun / neon specular reflection hotspots for physical clearcoat & glass skyscrapers!
    const sunGrad = ctx.createRadialGradient(160, 108, 2, 160, 108, 48);
    sunGrad.addColorStop(0, '#ffffff');
    sunGrad.addColorStop(0.35, preset.id === 'rain' ? 'rgba(56, 189, 248, 0.9)' : 'rgba(255, 200, 130, 0.95)');
    sunGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(100, 55, 130, 110);

    // Detailed skyline reflection band with glowing neon windows & billboards
    for (let x = 0; x < 512; x += 10) {
      const bh = 18 + ((x * 29) % 52);
      ctx.fillStyle = 'rgba(12, 16, 26, 0.92)';
      ctx.fillRect(x, 132 - bh * 0.55, 8, bh);

      if (preset.windowEmissive > 0.45) {
        const neonCols = ['#ff2a6d', '#00f5d4', '#ffd166', '#38bdf8'];
        ctx.fillStyle = preset.rain
          ? neonCols[(x / 10) % neonCols.length]
          : 'rgba(255, 210, 150, 0.85)';
        ctx.fillRect(x + 1, 132 - bh * 0.4, 5, 4);
        ctx.fillRect(x + 2, 132 - bh * 0.2, 4, 3);
      }
    }

    const eqTex = new THREE.CanvasTexture(c);
    eqTex.mapping = THREE.EquirectangularReflectionMapping;
    eqTex.colorSpace = THREE.SRGBColorSpace;

    const envRT = this.pmrem.fromEquirectangular(eqTex);
    eqTex.dispose();

    if (this.currentEnvRT) this.currentEnvRT.dispose();
    this.currentEnvRT = envRT;
    this.scene.environment = envRT.texture;
  }

  bindCityHooks(hooks) {
    this.cityHooks = hooks;
    this._syncCityMaterials();
  }

  _syncCityMaterials() {
    if (!this.cityHooks) return;
    const p = this.currentPreset;
    if (this.cityHooks.roadMat) {
      this.cityHooks.roadMat.roughness = p.roadRoughness;
      this.cityHooks.roadMat.envMapIntensity = p.rain ? 2.5 : 1.5;
    }
    if (this.cityHooks.setPuddleReflection) {
      this.cityHooks.setPuddleReflection(p.puddleReflectivity);
    }
    if (this.cityHooks.sidewalkMat) {
      this.cityHooks.sidewalkMat.roughness = p.rain ? 0.28 : 0.78;
    }
    if (this.cityHooks.buildingMats) {
      for (const m of this.cityHooks.buildingMats) {
        m.emissiveIntensity = p.windowEmissive;
        if (m.userData.isGlass) {
          m.envMapIntensity = p.rain ? 2.75 : 2.1;
        }
      }
    }
    if (this.cityHooks.setStreetLights) {
      this.cityHooks.setStreetLights(p.streetLightIntensity, p.rain);
    }
  }

  applyPreset(index) {
    this.presetIndex = ((index % WEATHER_PRESETS.length) + WEATHER_PRESETS.length) % WEATHER_PRESETS.length;
    const p = WEATHER_PRESETS[this.presetIndex];
    this.currentPreset = p;

    this.physicalSky.visible = p.usePhysicalSky;
    this.nightDome.visible = !p.usePhysicalSky;
    this.lensflare.visible = p.usePhysicalSky;

    if (p.usePhysicalSky) {
      const u = this.physicalSky.material.uniforms;
      u['rayleigh'].value = p.rayleigh;
      u['mieCoefficient'].value = p.mieCoefficient * (p.turbidity * 0.5);
      u['mieDirectionalG'].value = p.mieDirectionalG;
      u['sunPosition'].value.copy(p.sunDir);
    } else {
      this.nightSkyMat.uniforms.topColor.value.set(p.skyTop);
      this.nightSkyMat.uniforms.horizonColor.value.set(p.skyHorizon);
      this.nightSkyMat.uniforms.bottomColor.value.set(p.skyBottom);
    }

    this.sunLight.color.setHex(p.sunColor);
    this.sunLight.intensity = p.sunIntensity;

    // GI bounce opposes sun direction horizontally to fill dark building canyons realistically!
    this.giBounceLight.color.setHex(p.giBounceColor);
    this.giBounceLight.intensity = p.giBounceIntensity;
    this.giBounceLight.position.set(-p.sunDir.x * 80, 45, -p.sunDir.z * 80);

    this.hemiLight.color.setHex(p.hemiSky);
    this.hemiLight.groundColor.setHex(p.hemiGround);
    this.hemiLight.intensity = p.hemiIntensity;

    this.scene.fog.color.setHex(p.fogColor);
    this.scene.fog.density = p.fogDensity;

    this.renderer.toneMappingExposure = p.exposure;
    this.rainLines.visible = p.rain;

    this._bakeEnvironmentMap(p);
    this._syncCityMaterials();
    return p;
  }

  update(dt, focusPos) {
    this.physicalSky.position.copy(focusPos);
    this.nightDome.position.copy(focusPos);

    const snapX = Math.round(focusPos.x / 8) * 8;
    const snapZ = Math.round(focusPos.z / 8) * 8;
    this.sunLight.target.position.set(snapX, Math.min(focusPos.y * 0.5, 45), snapZ);
    this.sunLight.position
      .copy(this.currentPreset.sunDir)
      .multiplyScalar(175)
      .add(this.sunLight.target.position);

    if (this.rainLines.visible) {
      const arr = this.rainLines.geometry.attributes.position.array;
      const fall = dt * 48;
      for (let i = 0; i < this.rainCount; i++) {
        let ry = this.rainSeeds[i * 3 + 1] - fall;
        if (ry < -15) ry += 70;
        this.rainSeeds[i * 3 + 1] = ry;

        const wx = focusPos.x + this.rainSeeds[i * 3];
        const wy = focusPos.y + ry;
        const wz = focusPos.z + this.rainSeeds[i * 3 + 2];

        const idx = i * 6;
        arr[idx] = wx;
        arr[idx + 1] = wy;
        arr[idx + 2] = wz;
        arr[idx + 3] = wx + 0.24;
        arr[idx + 4] = wy - 1.85;
        arr[idx + 5] = wz + 0.14;
      }
      this.rainLines.geometry.attributes.position.needsUpdate = true;
    }
  }
}
