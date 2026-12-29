import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

import { CityWorld } from './city.js';
import { AtmosphereSystem } from './weather.js';
import { SpiderManRig } from './spiderman.js';
import { TraversalController } from './physics.js';
import { StreetLifeSystem } from './streetlife.js';
import { CombatSystem } from './combat.js';
import { DynamicSpiderCamera } from './camera.js';
import { MinimalistHUD } from './ui.js';
import { SoundEngine } from './audio.js';

/**
 * Ultra-Lightweight Single-Pass Post Shader (Zero multi-tap loops -> locked smooth FPS!)
 * Handles Diegetic Spider-Sense Edge Ripple, Slow-Mo Grade, and Subtle Vignette.
 */
const FastSpiderSenseShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uSpiderSense: { value: 0 },
    uSlowMo: { value: 0 }
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uSpiderSense;
    uniform float uSlowMo;
    varying vec2 vUv;

    void main() {
      vec2 centered = vUv - 0.5;
      float edgeDist = length(centered) * 1.4142;
      vec2 uv = vUv;

      float senseMask = smoothstep(0.48, 0.98, edgeDist) * uSpiderSense;
      if (senseMask > 0.005) {
        float ripple = sin(edgeDist * 40.0 - uTime * 22.0) * 0.007 * senseMask;
        uv += normalize(centered + 0.0001) * ripple;
      }

      vec3 col = texture2D(tDiffuse, clamp(uv, 0.001, 0.999)).rgb;

      if (senseMask > 0.005) {
        float pulse = 0.65 + 0.35 * sin(uTime * 18.0);
        vec3 senseTint = mix(vec3(1.0, 0.22, 0.16), vec3(1.0, 0.86, 0.42), pulse);
        col = mix(col, col + senseTint * 0.42, senseMask * 0.78);
      }

      if (uSlowMo > 0.01) {
        float luma = dot(col, vec3(0.299, 0.587, 0.114));
        col = mix(col, mix(vec3(luma) * vec3(0.85, 0.95, 1.15), col * 1.1, 0.55), uSlowMo * 0.75);
      }

      col *= 1.0 - smoothstep(0.58, 1.2, edgeDist) * (0.20 + uSlowMo * 0.15);
      gl_FragColor = vec4(col, 1.0);
    }
  `
};

class InputManager {
  constructor(canvas, onMouseDelta) {
    this.keys = new Set();
    this.justPressed = new Set();
    this.mouseButtons = new Set();
    this.mouseJustPressed = new Set();
    this.pointerLocked = false;

    window.addEventListener('keydown', (e) => {
      if (!this.keys.has(e.code)) {
        this.justPressed.add(e.code);
      }
      this.keys.add(e.code);
      if (['Space', 'AltLeft', 'AltRight', 'ControlLeft', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouseButtons.clear();
    });

    canvas.addEventListener('mousedown', (e) => {
      if (!this.pointerLocked && window.__manhattanEntered) {
        try { Promise.resolve(canvas.requestPointerLock?.()).catch(() => {}); } catch (_) {}
      }
      this.mouseButtons.add(e.button);
      this.mouseJustPressed.add(e.button);
    });

    window.addEventListener('mouseup', (e) => {
      this.mouseButtons.delete(e.button);
    });

    window.addEventListener('contextmenu', (e) => e.preventDefault());

    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === canvas;
    });

    window.addEventListener('mousemove', (e) => {
      if (this.pointerLocked || this.mouseButtons.size > 0) {
        onMouseDelta(e.movementX, e.movementY);
      }
    });
  }

  get forward() { return this.keys.has('KeyW') || this.keys.has('ArrowUp'); }
  get backward() { return this.keys.has('KeyS') || this.keys.has('ArrowDown'); }
  get left() { return this.keys.has('KeyA') || this.keys.has('ArrowLeft'); }
  get right() { return this.keys.has('KeyD') || this.keys.has('ArrowRight'); }
  get swing() { return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'); }
  get leftWeb() { return this.keys.has('KeyQ'); }
  get rightWeb() { return this.keys.has('KeyE'); }
  get dive() { return this.keys.has('ControlLeft') || this.keys.has('ControlRight'); }
  get aiming() { return this.mouseButtons.has(2); }
  get attacking() { return this.mouseButtons.has(0); }

  consumeJustPressed(code) {
    if (this.justPressed.has(code)) {
      this.justPressed.delete(code);
      return true;
    }
    return false;
  }

  consumeMouseJustPressed(btn) {
    if (this.mouseJustPressed.has(btn)) {
      this.mouseJustPressed.delete(btn);
      return true;
    }
    return false;
  }

  endFrame() {
    this.justPressed.clear();
    this.mouseJustPressed.clear();
  }
}

class SpiderManMetropolisGame {
  constructor() {
    this.container = document.getElementById('canvas-container');

    // High-FPS WebGL2 Renderer (capped 1.25 DPR + fast PCF shadows for buttery-smooth frame rate!)
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.3, 950);

    this.sound = new SoundEngine();
    this.city = new CityWorld(this.scene);
    this.atmosphere = new AtmosphereSystem(this.scene, this.renderer);
    this.atmosphere.bindCityHooks({
      roadMat: this.city.roadMat,
      sidewalkMat: this.city.sidewalkMat,
      buildingMats: this.city.buildingMats,
      setStreetLights: (v, isNeon) => this.city.setStreetLights(v, isNeon),
      setPuddleReflection: (v) => this.city.setPuddleReflection(v)
    });

    this.rig = new SpiderManRig(this.scene);
    this.traversal = new TraversalController(this.city, this.rig, this.sound);
    this.streetLife = new StreetLifeSystem(this.scene, this.city, this.sound);
    this.traversal.bindStreetLife(this.streetLife);

    this.combat = new CombatSystem(this.scene, this.city, this.traversal, this.rig, this.sound);
    this.spiderCam = new DynamicSpiderCamera(this.camera, this.city);
    this.hud = new MinimalistHUD();

    // Streamlined High-FPS Post-Processing (Half-res Bloom + Output + Single-Tap Spider-Sense)
    const rt = new THREE.WebGLRenderTarget(
      Math.floor(window.innerWidth * this.renderer.getPixelRatio()),
      Math.floor(window.innerHeight * this.renderer.getPixelRatio()),
      { samples: 2 }
    );
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.floor(window.innerWidth * 0.5), Math.floor(window.innerHeight * 0.5)),
      0.32,
      0.5,
      0.84
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    this.cinemaPass = new ShaderPass(FastSpiderSenseShader);
    this.composer.addPass(this.cinemaPass);

    this.input = new InputManager(this.renderer.domElement, (dx, dy) => {
      this.spiderCam.onMouseMove(dx, dy, this.input.aiming);
    });

    this._bindOverlayAndResize();

    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this.rainWashTimer = 0;
    this._animate = this._animate.bind(this);
    requestAnimationFrame(this._animate);
  }

  _bindOverlayAndResize() {
    const overlay = document.getElementById('start-overlay');
    const activateGame = () => {
      window.__manhattanEntered = true;
      if (overlay) {
        overlay.classList.add('hidden');
        overlay.style.display = 'none';
      }
      this.sound.init();
      try {
        Promise.resolve(this.renderer.domElement.requestPointerLock?.()).catch(() => {});
      } catch (_) {}
      this.hud.showToast('HOLD SHIFT TO SWING · PRESS F NEAR ANY CAR TO THROW DRIVER OUT & DRIVE', 4.2);
    };

    if (Array.isArray(window.__onEnterCallbacks)) {
      window.__onEnterCallbacks.push(activateGame);
    }
    const startBtn = document.getElementById('start-btn');
    if (startBtn) {
      startBtn.addEventListener('click', activateGame);
    }
    if (window.__manhattanEntered) {
      activateGame();
    }

    this.muteBtn = document.getElementById('mute-music-btn');
    this.toggleMusic = () => {
      const muted = this.sound.toggleMusicMute();
      if (this.muteBtn) {
        this.muteBtn.textContent = muted ? 'MUSIC: OFF [M]' : 'MUSIC: ON [M]';
        this.muteBtn.classList.toggle('muted', muted);
      }
      this.hud.showToast(muted ? 'BACKGROUND MUSIC MUTED' : 'BACKGROUND MUSIC ON', 1.6);
    };
    if (this.muteBtn) {
      this.muteBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.toggleMusic();
      });
    }

    window.addEventListener('resize', () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      this.composer.setSize(w, h);
    });
  }

  _handleActions(camForward) {
    if (this.input.consumeJustPressed('KeyH')) {
      this.hud.toggleControls();
    }

    if (this.input.consumeJustPressed('KeyM')) {
      this.toggleMusic?.();
    }

    const weatherKeys = ['Digit1', 'Digit2', 'Digit3', 'Digit4'];
    weatherKeys.forEach((code, idx) => {
      if (this.input.consumeJustPressed(code)) {
        const preset = this.atmosphere.applyPreset(idx);
        this.hud.setWeatherName(preset.label);
        this.hud.showToast(`ATMOSPHERE: ${preset.label}`, 2.2);
      }
    });

    // If currently driving a car: W/S/A/D drives, F exits onto street, Space roof-leaps!
    if (this.traversal.isDrivingCar) {
      this.combat.cancelMeleeFlurry();
      if (this.input.consumeJustPressed('KeyF')) {
        this.traversal.exitVehicle(false);
        this.hud.showToast('EXITED VEHICLE', 1.4);
      }
      return '[W/S] Forward / Reverse · [A/D] Steer Left / Right · [F] Exit Car · [SPACE] Roof Leap';
    }

    // Hold RMB + Left-Click: Shoot webs like before!
    // Left-Click (without RMB): Start punching & kicking enemies in a random order!
    const lmbJustPressed =
      this.input.consumeMouseJustPressed(0) ||
      this.input.consumeJustPressed('KeyJ') ||
      this.input.consumeJustPressed('Enter');

    if (this.input.aiming) {
      this.combat.cancelMeleeFlurry();
      if (lmbJustPressed) {
        this.combat.fireWebShot(this.camera.position, camForward, true, 'right');
      }
    } else if (lmbJustPressed || this.input.attacking) {
      this.combat.triggerRandomMeleeFlurry();
    }

    if (this.input.consumeJustPressed('KeyQ')) {
      if (this.input.aiming || this.traversal.grounded) {
        this.combat.fireWebShot(this.camera.position, camForward, this.input.aiming, 'left');
      }
    }
    if (this.input.consumeJustPressed('KeyE')) {
      if (this.input.aiming || this.traversal.grounded) {
        this.combat.fireWebShot(this.camera.position, camForward, this.input.aiming, 'right');
      }
    }

    if (this.input.consumeJustPressed('KeyC')) {
      const msg = this.combat.performSpiderSenseCounter();
      if (msg) this.hud.showToast(msg, 2.2);
    }

    if (this.input.consumeJustPressed('KeyV')) {
      this.combat.performAerialLauncher();
    }

    if (this.input.consumeJustPressed('KeyG')) {
      const msg = this.combat.performWebYank();
      if (msg) this.hud.showToast(msg, 2.0);
    }

    if (this.input.consumeJustPressed('AltLeft') || this.input.consumeJustPressed('AltRight')) {
      const camFwdH = new THREE.Vector3(camForward.x, 0, camForward.z).normalize();
      const camRightH = new THREE.Vector3(-camFwdH.z, 0, camFwdH.x);
      const dir = new THREE.Vector3();
      if (this.input.forward) dir.add(camFwdH);
      if (this.input.backward) dir.sub(camFwdH);
      if (this.input.right) dir.add(camRightH);
      if (this.input.left) dir.sub(camRightH);
      this.traversal.startDirectionalDodge(dir);
    }

    // Contextual Action [F]:
    // 1. Throw Rooftop Object / HVAC Takedown (if fighting thugs)
    // 2. Throw Driver Out of Car & Drive It! (near any street vehicle)
    // 3. Street Vendor / Citizen Greet
    const combatCand = this.combat.getCombatContextAction();
    const streetCand = !combatCand
      ? this.streetLife.getInteractionCandidate(this.traversal.position, this.traversal.grounded, false)
      : null;

    let contextText = null;
    if (combatCand) contextText = combatCand.prompt;
    else if (streetCand) contextText = streetCand.prompt;

    if (this.input.consumeJustPressed('KeyF')) {
      if (combatCand) {
        const res = this.combat.executeCombatContextAction(combatCand);
        if (res) this.hud.showToast(res, 2.4);
      } else if (streetCand) {
        if (streetCand.type === 'hijack_car') {
          const msg = this.streetLife.hijackVehicle(streetCand.vehicle);
          this.traversal.enterVehicle(streetCand.vehicle);
          this.hud.showToast(msg, 3.2);
        } else {
          const res = this.streetLife.executeInteraction(streetCand);
          if (res) {
            this.combat.health = Math.min(this.combat.maxHealth, this.combat.health + res.heal);
            this.combat.focus = Math.min(this.combat.maxFocus, this.combat.focus + res.focusGain);
            this.hud.showToast(res.toast, 3.2);
          }
        }
      }
    }

    return contextText;
  }

  _animate() {
    requestAnimationFrame(this._animate);

    const rawDt = Math.min(this.clock.getDelta(), 0.045);
    this.elapsed += rawDt;

    let timeScale = 1.0;
    if (this.combat.hitStopTimer > 0) {
      timeScale = 0.08;
    } else if (this.combat.slowMoTimer > 0) {
      timeScale = 0.22;
    } else if (this.input.aiming && !this.traversal.grounded && !this.traversal.isDrivingCar) {
      timeScale = 0.42;
    }

    const dt = rawDt * timeScale;
    const nearEnemy = !this.traversal.isDrivingCar && this.combat.findNearestEnemy(this.traversal.position, 16) !== null;
    const camForward = this.spiderCam.forwardOut;

    const contextText = this._handleActions(camForward);

    this.traversal.update(dt, this.input, this.camera.position, camForward, (trickName) => {
      this.combat.focus = Math.min(this.combat.maxFocus, this.combat.focus + 12);
      this.hud.showToast(`AIR TRICK: ${trickName} (+FOCUS)`, 1.6);
    });

    this.spiderCam.update(rawDt, this.traversal, this.combat, nearEnemy, this.input.aiming, this.input);

    this.city.update(dt, this.camera.position);
    this.streetLife.update(dt, this.traversal.position, this.traversal.drivenVehicle);
    this.combat.update(dt, rawDt);
    this.atmosphere.update(rawDt, this.traversal.position);

    if (this.atmosphere.currentPreset.rain) {
      this.rainWashTimer += rawDt;
      if (this.rainWashTimer > 2.5) {
        this.rainWashTimer = 0;
        this.rig.washSuitInRain();
      }
    }

    const speed = this.traversal.velocity.length();
    this.sound.updateLoops(rawDt, speed, this.traversal.position.y, this.atmosphere.currentPreset.rain);

    this.cinemaPass.uniforms.uTime.value = this.elapsed;
    this.cinemaPass.uniforms.uSpiderSense.value = this.combat.spiderSenseIntensity;
    const slowMoTarget = this.combat.slowMoTimer > 0 ? 1.0 : 0.0;
    this.cinemaPass.uniforms.uSlowMo.value = THREE.MathUtils.lerp(
      this.cinemaPass.uniforms.uSlowMo.value,
      slowMoTarget,
      rawDt * 12
    );

    this.hud.update(rawDt, {
      camera: this.camera,
      traversal: this.traversal,
      combat: this.combat,
      aiming: this.input.aiming && !this.traversal.isDrivingCar,
      contextText,
      inCombat: nearEnemy
    });

    this.input.endFrame();
    this.composer.render();
  }
}

window.game = new SpiderManMetropolisGame();
