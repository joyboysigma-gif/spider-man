export class MinimalistHUD {
  constructor() {
    this.anchorReticle = document.getElementById('anchor-reticle');
    this.anchorLabel = document.getElementById('anchor-label');
    this.perchReticle = document.getElementById('perch-reticle');
    this.perchLabel = document.getElementById('perch-label');
    this.aimReticle = document.getElementById('aim-reticle');

    this.vitalCluster = document.getElementById('vital-cluster');
    this.healthFill = document.getElementById('health-fill');
    this.focusFill = document.getElementById('focus-fill');
    this.comboBadge = document.getElementById('combo-badge');
    this.comboCount = document.getElementById('combo-count');

    this.weatherLabel = document.getElementById('weather-label');
    this.speedReadout = document.getElementById('speed-readout');
    this.stateReadout = document.getElementById('state-readout');

    this.ledgeAlert = document.getElementById('ledge-alert');
    this.contextPrompt = document.getElementById('context-prompt');
    this.eventToast = document.getElementById('event-toast');
    this.controlsDrawer = document.getElementById('controls-drawer');

    this.toastTimer = 0;
  }

  toggleControls() {
    this.controlsDrawer.classList.toggle('collapsed');
  }

  setWeatherName(name) {
    this.weatherLabel.textContent = name;
  }

  showToast(message, duration = 2.6) {
    if (!message) return;
    this.eventToast.textContent = message;
    this.eventToast.classList.remove('hidden');
    this.toastTimer = duration;
  }

  _projectToScreen(worldPt, camera) {
    const v = worldPt.clone().project(camera);
    if (v.z > 1.0) return null;
    const x = (v.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-v.y * 0.5 + 0.5) * window.innerHeight;
    if (x < -40 || x > window.innerWidth + 40 || y < -40 || y > window.innerHeight + 40) {
      return null;
    }
    return { x, y };
  }

  update(dt, { camera, traversal, combat, aiming, contextText, inCombat }) {
    const hpPct = Math.round((combat.health / combat.maxHealth) * 100);
    const focusPct = Math.round((combat.focus / combat.maxFocus) * 100);
    this.healthFill.style.width = `${hpPct}%`;
    this.focusFill.style.width = `${focusPct}%`;

    const isIdleFull = hpPct >= 99 && combat.combo === 0 && !inCombat;
    this.vitalCluster.classList.toggle('idle', isIdleFull);

    if (combat.combo > 1) {
      this.comboCount.textContent = combat.combo;
      this.comboBadge.classList.remove('hidden');
    } else {
      this.comboBadge.classList.add('hidden');
    }

    const kmh = Math.round(traversal.velocity.length() * 3.6);
    this.speedReadout.textContent = `${kmh} km/h`;

    let stateStr = 'STREET';
    const isDual = Boolean(traversal.leftAnchor && traversal.rightAnchor);
    if (traversal.isDrivingCar) stateStr = traversal.carSpeed < -0.5 ? 'REVERSE' : 'DRIVING';
    else if (combat.slowMoTimer > 0) stateStr = 'COUNTER';
    else if (traversal.isTumblingOffLedge) stateStr = 'FALLING';
    else if (isDual) stateStr = 'DUAL-SLING';
    else if (traversal.isSwinging) stateStr = traversal.leftAnchor ? 'L-WEB SWING' : 'R-WEB SWING';
    else if (traversal.carVaultTimer > 0) stateStr = 'CAR VAULT';
    else if (traversal.isWallRunning) stateStr = 'WALL-RUN';
    else if (traversal.isDiving) stateStr = 'DIVE-BOMB';
    else if (traversal.perched) stateStr = 'PERCH';
    else if (traversal.onRoof) stateStr = 'ROOFTOP';
    else if (!traversal.grounded) stateStr = 'AIRBORNE';
    else if (traversal.streetWalkMode) stateStr = 'STROLL';
    this.stateReadout.textContent = stateStr;

    this.aimReticle.classList.toggle('hidden', !aiming);

    // Diegetic 3D Building Ledge Web-Anchor Reticle
    const activeAncPt = traversal.isSwinging
      ? traversal.activeSwingAnchor
      : (traversal.candidateAnchor ? traversal.candidateAnchor.point : null);

    if (activeAncPt && !aiming) {
      const scr = this._projectToScreen(activeAncPt, camera);
      if (scr) {
        this.anchorReticle.style.left = `${scr.x}px`;
        this.anchorReticle.style.top = `${scr.y}px`;
        this.anchorReticle.classList.remove('hidden');
        this.anchorReticle.classList.toggle('attached', traversal.isSwinging);
        const d = Math.round(activeAncPt.distanceTo(traversal.position));
        this.anchorLabel.textContent = traversal.isSwinging
          ? (isDual ? 'DUAL TAUT' : `${Math.round(traversal.activeRopeLength)}m LEDGE`)
          : `${d}m LEDGE`;
      } else {
        this.anchorReticle.classList.add('hidden');
      }
    } else {
      this.anchorReticle.classList.add('hidden');
    }

    // Diegetic Fire-Escape / Rooftop Antenna / Crane Web-Zip Reticle
    if (traversal.candidatePerch && !traversal.isSwinging && !aiming) {
      const scr = this._projectToScreen(traversal.candidatePerch.point, camera);
      if (scr) {
        this.perchReticle.style.left = `${scr.x}px`;
        this.perchReticle.style.top = `${scr.y}px`;
        if (this.perchLabel) {
          this.perchLabel.textContent = `[X] ${traversal.candidatePerch.label}`;
        }
        this.perchReticle.classList.remove('hidden');
      } else {
        this.perchReticle.classList.add('hidden');
      }
    } else {
      this.perchReticle.classList.add('hidden');
    }

    this.ledgeAlert.classList.toggle('hidden', !traversal.isTumblingOffLedge);

    if (contextText) {
      this.contextPrompt.textContent = contextText;
      this.contextPrompt.classList.remove('hidden');
    } else {
      this.contextPrompt.classList.add('hidden');
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.eventToast.classList.add('hidden');
      }
    }
  }
}
