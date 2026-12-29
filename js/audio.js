export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.initialized = false;
    this.masterGain = null;
    this.musicMasterGain = null;
    this.musicBus = null;
    this.sfxBus = null;
    this.musicTimer = null;
    this.musicMuted = false;
    this.chordIndex = 0;
    this.stepIndex = 0;
  }

  toggleMusicMute() {
    return this.setMusicMuted(!this.musicMuted);
  }

  setMusicMuted(muted) {
    this.musicMuted = Boolean(muted);
    if (this.initialized && this.ctx && this.musicMasterGain) {
      const now = this.ctx.currentTime;
      this.musicMasterGain.gain.cancelScheduledValues(now);
      this.musicMasterGain.gain.setTargetAtTime(this.musicMuted ? 0.0 : 1.0, now, 0.04);
    }
    return this.musicMuted;
  }

  init() {
    try {
      if (this.initialized) {
        if (this.ctx && this.ctx.state === 'suspended') {
          Promise.resolve(this.ctx.resume()).catch(() => {});
        }
        return;
      }
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();
      this.initialized = true;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.85;
      this.masterGain.connect(this.ctx.destination);

      // Dedicated soothing soundtrack bus with warm echo/reverb ambience
      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = 0.34;

      const delayL = this.ctx.createDelay(1.0);
      delayL.delayTime.value = 0.38;
      const delayR = this.ctx.createDelay(1.0);
      delayR.delayTime.value = 0.54;

      const delayFilter = this.ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.value = 850;

      const feedback = this.ctx.createGain();
      feedback.gain.value = 0.36;

      const wetGain = this.ctx.createGain();
      wetGain.gain.value = 0.32;

      this.musicMasterGain = this.ctx.createGain();
      this.musicMasterGain.gain.value = this.musicMuted ? 0.0 : 1.0;
      this.musicMasterGain.connect(this.masterGain);

      // Smooth ambient feedback echo network
      this.musicBus.connect(this.musicMasterGain);
      this.musicBus.connect(delayL);
      delayL.connect(delayFilter);
      delayFilter.connect(delayR);
      delayR.connect(feedback);
      feedback.connect(delayL);
      delayFilter.connect(wetGain);
      delayR.connect(wetGain);
      wetGain.connect(this.musicMasterGain);

      // Clean tonal SFX bus (zero white-noise "shhh" hiss!)
      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 0.45;
      this.sfxBus.connect(this.masterGain);

      this._startRelaxingSoundtrack();
    } catch (err) {
      console.warn('Web Audio unavailable, continuing muted:', err);
      this.initialized = false;
    }
  }

  /**
   * Constant, warm, relaxing ambient skyline soundtrack (dreamy Maj7 / Add9 pads + soft Rhodes bell notes).
   * Zero white-noise hiss when walking, swinging, or skydiving.
   */
  _startRelaxingSoundtrack() {
    if (!this.ctx) return;

    // Dreamy, peaceful chord progression: Fmaj7 -> Cmaj9/E -> Dm9 -> Am7 -> Bbmaj7 -> C6
    const progression = [
      { bass: 87.31,  pad: [174.61, 220.00, 261.63, 329.63], arp: [523.25, 659.25, 587.33, 440.00, 523.25, 392.00] }, // Fmaj7
      { bass: 82.41,  pad: [164.81, 196.00, 246.94, 293.66], arp: [493.88, 587.33, 659.25, 523.25, 392.00, 493.88] }, // Em7 / Cmaj9
      { bass: 73.42,  pad: [146.83, 174.61, 220.00, 329.63], arp: [440.00, 523.25, 659.25, 587.33, 440.00, 349.23] }, // Dm9
      { bass: 110.00, pad: [164.81, 220.00, 261.63, 329.63], arp: [523.25, 440.00, 659.25, 587.33, 523.25, 392.00] }, // Am7
      { bass: 116.54, pad: [174.61, 233.08, 293.66, 349.23], arp: [587.33, 523.25, 440.00, 698.46, 587.33, 440.00] }, // Bbmaj7
      { bass: 98.00,  pad: [196.00, 261.63, 293.66, 392.00], arp: [523.25, 587.33, 659.25, 783.99, 659.25, 523.25] }  // Gsus4 / C
    ];

    const stepDurationMs = 780; // Gentle ~77 BPM chill tempo (6 steps per chord = ~4.68s per chord)

    const playChordPad = (chord, durSec) => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;

      // Warm sub-bass sine cushion
      const bassOsc = this.ctx.createOscillator();
      bassOsc.type = 'sine';
      bassOsc.frequency.setValueAtTime(chord.bass, now);

      const bassGain = this.ctx.createGain();
      bassGain.gain.setValueAtTime(0.0001, now);
      bassGain.gain.linearRampToValueAtTime(0.18, now + 1.2);
      bassGain.gain.setValueAtTime(0.16, now + durSec - 1.3);
      bassGain.gain.linearRampToValueAtTime(0.0001, now + durSec + 0.4);

      bassOsc.connect(bassGain).connect(this.musicBus);
      bassOsc.start(now);
      bassOsc.stop(now + durSec + 0.5);

      // Lush warm low-passed pad voices
      const padFilter = this.ctx.createBiquadFilter();
      padFilter.type = 'lowpass';
      padFilter.frequency.setValueAtTime(420, now);
      padFilter.frequency.linearRampToValueAtTime(640, now + durSec * 0.5);
      padFilter.frequency.linearRampToValueAtTime(390, now + durSec + 0.4);
      padFilter.connect(this.musicBus);

      chord.pad.forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
        // Slight organic warm chorus detune
        osc.frequency.setValueAtTime(freq * (idx % 2 === 0 ? 1.0015 : 0.9985), now);

        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.085, now + 1.35);
        g.gain.setValueAtTime(0.075, now + durSec - 1.35);
        g.gain.linearRampToValueAtTime(0.0001, now + durSec + 0.45);

        osc.connect(g).connect(padFilter);
        osc.start(now);
        osc.stop(now + durSec + 0.55);
      });
    };

    const playRhodesNote = (freq) => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;

      // Soft felt-piano / electric Rhodes tone (pure sine fundamental + gentle 2nd harmonic)
      const fund = this.ctx.createOscillator();
      fund.type = 'sine';
      fund.frequency.setValueAtTime(freq, now);

      const overtone = this.ctx.createOscillator();
      overtone.type = 'sine';
      overtone.frequency.setValueAtTime(freq * 2, now);

      const overGain = this.ctx.createGain();
      overGain.gain.setValueAtTime(0.018, now);
      overGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.075, now + 0.045);
      env.gain.exponentialRampToValueAtTime(0.0008, now + 2.3);

      fund.connect(env);
      overtone.connect(overGain).connect(env);
      env.connect(this.musicBus);

      fund.start(now);
      overtone.start(now);
      fund.stop(now + 2.4);
      overtone.stop(now + 2.4);
    };

    const tick = () => {
      if (!this.initialized || !this.ctx || this.musicMuted) return;
      if (this.ctx.state === 'suspended') {
        Promise.resolve(this.ctx.resume()).catch(() => {});
      }

      const chord = progression[this.chordIndex];
      if (this.stepIndex === 0) {
        playChordPad(chord, (stepDurationMs * 6) / 1000);
      }

      // Play gentle melodic notes with occasional restful breathing space
      if (this.stepIndex !== 4 || this.chordIndex % 2 === 0) {
        const noteFreq = chord.arp[this.stepIndex % chord.arp.length];
        playRhodesNote(noteFreq);
      }

      this.stepIndex++;
      if (this.stepIndex >= 6) {
        this.stepIndex = 0;
        this.chordIndex = (this.chordIndex + 1) % progression.length;
      }
    };

    tick();
    this.musicTimer = setInterval(tick, stepDurationMs);
  }

  updateLoops(/* dt, speed, altitude, isRaining */) {
    // Intentionally silent: no wind/city/rain "shhh" noise while walking, swinging, or skydiving.
    if (this.initialized && this.ctx && this.ctx.state === 'suspended') {
      Promise.resolve(this.ctx.resume()).catch(() => {});
    }
  }

  playThwip(pitch = 1.0) {
    if (!this.initialized || !this.ctx) return;
    const t = this.ctx.currentTime;

    // Clean tonal elastic silk snap (zero white-noise "shhh" hiss!)
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(480 * pitch, t);
    osc.frequency.exponentialRampToValueAtTime(1180 * pitch, t + 0.065);

    const oGain = this.ctx.createGain();
    oGain.gain.setValueAtTime(0.08, t);
    oGain.gain.exponentialRampToValueAtTime(0.0008, t + 0.08);
    osc.connect(oGain).connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + 0.085);
  }

  playWebRelease() {
    // Silent release — eliminates any "shhh" whoosh when jumping, releasing webs, or skydiving.
  }

  playFootstep(/* surface = 'concrete' */) {
    // Silent footsteps — eliminates any repetitive "shhh" noise when walking or wall-running.
  }

  playImpact(heavy = false) {
    if (!this.initialized || !this.ctx) return;
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(heavy ? 135 : 170, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + (heavy ? 0.16 : 0.10));

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(heavy ? 0.24 : 0.15, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + (heavy ? 0.18 : 0.12));
    osc.connect(gain).connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + 0.19);
  }

  playParry() {
    if (!this.initialized || !this.ctx) return;
    const t = this.ctx.currentTime;
    for (const freq of [880, 1318.5]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.92, t + 0.22);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.10, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain).connect(this.sfxBus);
      osc.start(t);
      osc.stop(t + 0.25);
    }
  }

  playSpiderSense() {
    if (!this.initialized || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1046.5, t);
    osc.frequency.linearRampToValueAtTime(1318.5, t + 0.14);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.055, t + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    osc.connect(gain).connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + 0.28);
  }

  playExplosionSpark() {
    if (!this.initialized || !this.ctx) return;
    this.playImpact(true);
  }

  playVendorChime() {
    if (!this.initialized || !this.ctx) return;
    const t = this.ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t + idx * 0.07);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.08, t + idx * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.07 + 0.28);
      osc.connect(gain).connect(this.sfxBus);
      osc.start(t + idx * 0.07);
      osc.stop(t + idx * 0.07 + 0.3);
    });
  }
}
