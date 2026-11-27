import type { RankGrade } from '../types';

/**
 * SoundEngine: Pure Web Audio API procedural sound synthesizer for CapyCart Turbo.
 * Zero external audio files required!
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private engineMasterGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;

  // Engine continuous sound synthesis nodes
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  private driftNoiseSource: AudioBufferSourceNode | null = null;
  private driftFilter: BiquadFilterNode | null = null;
  private driftGain: GainNode | null = null;

  private boostOsc: OscillatorNode | null = null;
  private boostNoiseSource: AudioBufferSourceNode | null = null;
  private boostFilter: BiquadFilterNode | null = null;
  private boostGain: GainNode | null = null;

  // BGM procedural sequencer
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private bgmNextNoteTime = 0;
  private bgmTempo = 132; // BPM

  private muted = false;
  private bgmEnabled = true;
  private initialized = false;

  constructor() {
    // Auto-unlock on first user gesture
    const unlockHandler = () => {
      this.unlock();
    };
    if (typeof window !== 'undefined') {
      ['click', 'keydown', 'touchstart', 'pointerdown'].forEach((evt) => {
        window.addEventListener(evt, unlockHandler, { once: true, passive: true });
      });
    }
  }

  /**
   * Safely resumes or instantiates AudioContext on user interaction.
   */
  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.initNodes();
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private initNodes(): void {
    if (!this.ctx || this.initialized) return;
    this.initialized = true;

    // Master bus
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.setValueAtTime(this.muted ? 0 : 0.85, this.ctx.currentTime);
    this.masterGain.connect(this.ctx.destination);

    // SFX bus
    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.setValueAtTime(0.9, this.ctx.currentTime);
    this.sfxGain.connect(this.masterGain);

    // Engine bus
    this.engineMasterGain = this.ctx.createGain();
    this.engineMasterGain.gain.setValueAtTime(0.8, this.ctx.currentTime);
    this.engineMasterGain.connect(this.masterGain);

    // BGM bus
    this.bgmGain = this.ctx.createGain();
    this.bgmGain.gain.setValueAtTime(this.bgmEnabled ? 0.16 : 0, this.ctx.currentTime);
    this.bgmGain.connect(this.masterGain);

    // Continuous Kart Engine Nodes
    this.initEngineSynth();

    // Start lightweight procedural BGM loop
    this.startBgmLoop();
  }

  private createNoiseBuffer(seconds = 2): AudioBuffer {
    if (!this.ctx) throw new Error('No AudioContext');
    const sampleRate = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, sampleRate * seconds, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private initEngineSynth(): void {
    if (!this.ctx || !this.engineMasterGain) return;
    const now = this.ctx.currentTime;

    // 1. Motor Osc (Playful kart purr: triangle + detuned saw)
    this.engineOsc1 = this.ctx.createOscillator();
    this.engineOsc1.type = 'triangle';
    this.engineOsc1.frequency.setValueAtTime(65, now);

    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'sawtooth';
    this.engineOsc2.frequency.setValueAtTime(66.5, now);

    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.setValueAtTime(320, now);
    this.engineFilter.Q.setValueAtTime(1.5, now);

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.setValueAtTime(0, now);

    this.engineOsc1.connect(this.engineFilter);
    this.engineOsc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.engineMasterGain);

    this.engineOsc1.start();
    this.engineOsc2.start();

    // 2. Drift Hiss (Bandpass filtered white noise)
    const driftNoiseBuf = this.createNoiseBuffer(2);
    this.driftNoiseSource = this.ctx.createBufferSource();
    this.driftNoiseSource.buffer = driftNoiseBuf;
    this.driftNoiseSource.loop = true;

    this.driftFilter = this.ctx.createBiquadFilter();
    this.driftFilter.type = 'bandpass';
    this.driftFilter.frequency.setValueAtTime(1350, now);
    this.driftFilter.Q.setValueAtTime(2.2, now);

    this.driftGain = this.ctx.createGain();
    this.driftGain.gain.setValueAtTime(0, now);

    this.driftNoiseSource.connect(this.driftFilter);
    this.driftFilter.connect(this.driftGain);
    this.driftGain.connect(this.engineMasterGain);

    this.driftNoiseSource.start();

    // 3. Rocket Boost Roar (Sub-bass rumble + high-speed wind rush)
    this.boostOsc = this.ctx.createOscillator();
    this.boostOsc.type = 'sawtooth';
    this.boostOsc.frequency.setValueAtTime(75, now);

    const boostNoiseBuf = this.createNoiseBuffer(2);
    this.boostNoiseSource = this.ctx.createBufferSource();
    this.boostNoiseSource.buffer = boostNoiseBuf;
    this.boostNoiseSource.loop = true;

    this.boostFilter = this.ctx.createBiquadFilter();
    this.boostFilter.type = 'lowpass';
    this.boostFilter.frequency.setValueAtTime(800, now);
    this.boostFilter.Q.setValueAtTime(2.0, now);

    this.boostGain = this.ctx.createGain();
    this.boostGain.gain.setValueAtTime(0, now);

    this.boostOsc.connect(this.boostFilter);
    this.boostNoiseSource.connect(this.boostFilter);
    this.boostFilter.connect(this.boostGain);
    this.boostGain.connect(this.engineMasterGain);

    this.boostOsc.start();
    this.boostNoiseSource.start();
  }

  // ==========================================
  // Public Controls & Status
  // ==========================================

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.85, this.ctx.currentTime, 0.05);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setBgmEnabled(enabled: boolean): void {
    this.bgmEnabled = enabled;
    if (this.bgmGain && this.ctx) {
      this.bgmGain.gain.setTargetAtTime(enabled ? 0.16 : 0, this.ctx.currentTime, 0.05);
    }
  }

  public isBgmEnabled(): boolean {
    return this.bgmEnabled;
  }

  /**
   * Continuous engine loop update. Called every physics or render tick.
   */
  public updateEngine(
    speedRatio: number,
    isDrifting: boolean,
    isBoosting: boolean,
    grounded: boolean
  ): void {
    if (!this.ctx || !this.initialized || this.muted || this.ctx.state !== 'running') {
      if (this.engineGain && this.ctx) this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      if (this.driftGain && this.ctx) this.driftGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      if (this.boostGain && this.ctx) this.boostGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      return;
    }

    const now = this.ctx.currentTime;
    const clampedSpeed = Math.max(0, Math.min(speedRatio, 1.4));

    // 1. Motor Pitch & Volume
    const baseFreq = 58 + clampedSpeed * 175;
    const revFreq = grounded ? baseFreq : baseFreq * 1.15; // Revs up in air
    const filterCutoff = 280 + clampedSpeed * 1100;

    if (this.engineOsc1 && this.engineOsc2 && this.engineFilter && this.engineGain) {
      this.engineOsc1.frequency.setTargetAtTime(revFreq, now, 0.04);
      this.engineOsc2.frequency.setTargetAtTime(revFreq * 1.015, now, 0.04);
      this.engineFilter.frequency.setTargetAtTime(filterCutoff, now, 0.05);

      const targetGain = 0.15 + clampedSpeed * 0.28;
      this.engineGain.gain.setTargetAtTime(targetGain, now, 0.04);
    }

    // 2. Drift Hiss
    if (this.driftGain && this.driftFilter) {
      const driftActive = isDrifting && grounded && clampedSpeed > 0.15;
      const driftVol = driftActive ? 0.2 + clampedSpeed * 0.15 : 0;
      this.driftGain.gain.setTargetAtTime(driftVol, now, 0.05);
      this.driftFilter.frequency.setTargetAtTime(1200 + clampedSpeed * 600, now, 0.05);
    }

    // 3. Rocket Boost Roar
    if (this.boostGain && this.boostOsc && this.boostFilter) {
      if (isBoosting) {
        this.boostGain.gain.setTargetAtTime(0.32, now, 0.04);
        this.boostOsc.frequency.setTargetAtTime(110 + clampedSpeed * 40, now, 0.04);
        this.boostFilter.frequency.setTargetAtTime(1400, now, 0.04);
      } else {
        this.boostGain.gain.setTargetAtTime(0, now, 0.06);
      }
    }
  }

  // ==========================================
  // Juicy Procedural One-Shot SFX
  // ==========================================

  /**
   * Bouncy rising pitch boing when capybara jumps.
   */
  public playJump(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    this.unlock();
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(580, now + 0.18);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1800, now);
    filter.Q.setValueAtTime(3.5, now);

    gain.gain.setValueAtTime(0.38, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(now);
    osc.stop(now + 0.23);
  }

  /**
   * Bright sci-fi ascending chord zing when running over boost pad.
   */
  public playBoostPad(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    this.unlock();
    const now = this.ctx.currentTime;

    // Ascending arpeggio notes: C5, E5, G5, C6
    const freqs = [523.25, 659.25, 783.99, 1046.5];
    freqs.forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + idx * 0.038;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(freq * 1.5, t);
      filter.Q.setValueAtTime(3, t);

      gain.gain.setValueAtTime(0.24, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);

      osc.start(t);
      osc.stop(t + 0.19);
    });
  }

  /**
   * Comedic cartoon spring boing when launching off spring pad.
   */
  public playBounce(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    this.unlock();
    const now = this.ctx.currentTime;

    const carrier = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const gain = this.ctx.createGain();

    // LFO rapid vibrato for cartoon boing
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(22, now);
    lfoGain.gain.setValueAtTime(70, now);
    lfoGain.gain.exponentialRampToValueAtTime(1, now + 0.38);

    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(210, now);
    carrier.frequency.exponentialRampToValueAtTime(540, now + 0.16);
    carrier.frequency.exponentialRampToValueAtTime(320, now + 0.38);

    lfo.connect(carrier.frequency);

    gain.gain.setValueAtTime(0.42, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

    carrier.connect(gain);
    gain.connect(this.sfxGain);

    lfo.start(now);
    carrier.start(now);
    lfo.stop(now + 0.41);
    carrier.stop(now + 0.41);
  }

  /**
   * Punchy padded hammer bonk + comic thud.
   */
  public playHit(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    this.unlock();
    const now = this.ctx.currentTime;

    // 1. Comic low thud
    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.16);

    oscGain.gain.setValueAtTime(0.48, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(oscGain);
    oscGain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.19);

    // 2. Woody/Rubber bonk transient
    const bonkOsc = this.ctx.createOscillator();
    const bonkGain = this.ctx.createGain();
    bonkOsc.type = 'triangle';
    bonkOsc.frequency.setValueAtTime(420, now);
    bonkOsc.frequency.exponentialRampToValueAtTime(110, now + 0.08);

    bonkGain.gain.setValueAtTime(0.35, now);
    bonkGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    bonkOsc.connect(bonkGain);
    bonkGain.connect(this.sfxGain);
    bonkOsc.start(now);
    bonkOsc.stop(now + 0.1);
  }

  /**
   * Hilarious cartoon "bloop-pop!" sound when cargo flies off cart.
   */
  public playCargoPop(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    this.unlock();
    const now = this.ctx.currentTime;

    // Fast upward bloop chirp
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(940, now + 0.06);
    osc.frequency.exponentialRampToValueAtTime(380, now + 0.15);

    gain.gain.setValueAtTime(0.45, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(now);
    osc.stop(now + 0.17);

    // Tiny snappy pop click
    const click = this.ctx.createOscillator();
    const clickGain = this.ctx.createGain();
    click.type = 'square';
    click.frequency.setValueAtTime(1200, now + 0.04);
    clickGain.gain.setValueAtTime(0.2, now + 0.04);
    clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    click.connect(clickGain);
    clickGain.connect(this.sfxGain);
    click.start(now + 0.04);
    click.stop(now + 0.09);
  }

  /**
   * Crisp Mario-Kart style 3-2-1 beep & high GO! chord.
   */
  public playCountdown(go: boolean): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    this.unlock();
    const now = this.ctx.currentTime;

    if (!go) {
      // 3-2-1 beep (pure sweet C5 ping)
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, now); // C5

      gain.gain.setValueAtTime(0.35, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

      osc.connect(gain);
      gain.connect(this.sfxGain);

      osc.start(now);
      osc.stop(now + 0.15);
    } else {
      // High triumphant GO! chord (C6 + E6 + G6 + brass saw at C5)
      const chord = [523.25, 1046.5, 1318.51, 1567.98];
      chord.forEach((freq, i) => {
        if (!this.ctx || !this.sfxGain) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = i === 0 ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(freq, now);

        gain.gain.setValueAtTime(i === 0 ? 0.22 : 0.3, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

        osc.connect(gain);
        gain.connect(this.sfxGain);

        osc.start(now);
        osc.stop(now + 0.46);
      });
    }
  }

  /**
   * Triumphant fanfare arpeggio for SSS/S/A, funny trombone/kazoo wobble for C!
   */
  public playFinish(grade: RankGrade): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    this.unlock();
    const now = this.ctx.currentTime;

    if (grade === 'SSS' || grade === 'S') {
      // Grand Royal Fanfare Arpeggio: C5, E5, G5, C6, E6, G6 + triumphant final chord
      const arp = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
      arp.forEach((freq, idx) => {
        if (!this.ctx || !this.sfxGain) return;
        const t = now + idx * 0.07;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t);

        gain.gain.setValueAtTime(0.3, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);

        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + 0.26);
      });

      // Big final victory bell chord
      const finaleTime = now + arp.length * 0.07;
      [1046.5, 1318.51, 1567.98, 2093.0].forEach((freq) => {
        if (!this.ctx || !this.sfxGain) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, finaleTime);

        gain.gain.setValueAtTime(0.2, finaleTime);
        gain.gain.exponentialRampToValueAtTime(0.001, finaleTime + 0.85);

        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(finaleTime);
        osc.stop(finaleTime + 0.86);
      });
    } else if (grade === 'A') {
      // Bright Victory Fanfare: C5, E5, G5, C6
      const arp = [523.25, 659.25, 783.99, 1046.5];
      arp.forEach((freq, idx) => {
        if (!this.ctx || !this.sfxGain) return;
        const t = now + idx * 0.08;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t);

        gain.gain.setValueAtTime(0.32, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.4);

        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + 0.42);
      });
    } else if (grade === 'B') {
      // Cheerful good finish: G4, C5, E5, G5
      const notes = [392.0, 523.25, 659.25, 783.99];
      notes.forEach((freq, idx) => {
        if (!this.ctx || !this.sfxGain) return;
        const t = now + idx * 0.1;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);

        gain.gain.setValueAtTime(0.28, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);

        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + 0.36);
      });
    } else {
      // Grade C: Funny comedic sad trombone wobble ("wah-wah-wah-waaaah~~")
      // Descending semitones: D4 (293.66), C#4 (277.18), C4 (261.63), B3 (246.94)
      const sadNotes = [
        { freq: 293.66, dur: 0.22 },
        { freq: 277.18, dur: 0.22 },
        { freq: 261.63, dur: 0.22 },
        { freq: 246.94, dur: 0.65, wobble: true },
      ];

      let t = now;
      sadNotes.forEach((item) => {
        if (!this.ctx || !this.sfxGain) return;
        const noteStart = t;
        t += item.dur + 0.04;

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(item.freq, noteStart);

        if (item.wobble) {
          // Slide pitch down with comical vibrato
          osc.frequency.linearRampToValueAtTime(item.freq - 35, noteStart + item.dur);
          const lfo = this.ctx.createOscillator();
          const lfoGain = this.ctx.createGain();
          lfo.frequency.setValueAtTime(7, noteStart);
          lfoGain.gain.setValueAtTime(12, noteStart);
          lfo.connect(osc.frequency);
          lfo.start(noteStart);
          lfo.stop(noteStart + item.dur);
        }

        gain.gain.setValueAtTime(0.28, noteStart);
        gain.gain.exponentialRampToValueAtTime(0.001, noteStart + item.dur);

        osc.connect(gain);
        gain.connect(this.sfxGain);

        osc.start(noteStart);
        osc.stop(noteStart + item.dur + 0.01);
      });
    }
  }

  // ==========================================
  // Cheerful Procedural Arcade Chiptune BGM
  // ==========================================

  private startBgmLoop(): void {
    if (this.bgmTimer) return;
    this.bgmNextNoteTime = this.ctx ? this.ctx.currentTime + 0.1 : 0;

    // Cute pentatonic melody sequence in C Major
    const melodySeq = [
      523.25, 0, 659.25, 0, 783.99, 880.0, 783.99, 659.25,
      523.25, 587.33, 659.25, 0, 587.33, 0, 523.25, 0,
      659.25, 0, 783.99, 0, 1046.5, 880.0, 783.99, 659.25,
      880.0, 0, 783.99, 659.25, 587.33, 0, 523.25, 0,
    ];

    // Bouncy bass sequence
    const bassSeq = [
      130.81, 130.81, 196.0, 130.81, 174.61, 174.61, 220.0, 174.61,
      220.0, 220.0, 261.63, 220.0, 196.0, 196.0, 246.94, 196.0,
      130.81, 130.81, 196.0, 130.81, 174.61, 174.61, 220.0, 174.61,
      220.0, 220.0, 261.63, 220.0, 196.0, 196.0, 246.94, 196.0,
    ];

    const stepDuration = 60 / this.bgmTempo / 4; // 16th note in seconds (~0.113s)

    const scheduleNotes = () => {
      if (!this.ctx || !this.bgmGain) return;
      const lookahead = 0.15;

      while (this.bgmNextNoteTime < this.ctx.currentTime + lookahead) {
        if (this.bgmEnabled && !this.muted && this.ctx.state === 'running') {
          const stepIndex = this.bgmStep % melodySeq.length;
          const melFreq = melodySeq[stepIndex];
          const bassFreq = bassSeq[stepIndex];

          // 1. Play melody note if non-zero
          if (melFreq > 0) {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(melFreq, this.bgmNextNoteTime);

            gain.gain.setValueAtTime(0.12, this.bgmNextNoteTime);
            gain.gain.exponentialRampToValueAtTime(0.001, this.bgmNextNoteTime + stepDuration * 1.6);

            osc.connect(gain);
            gain.connect(this.bgmGain);

            osc.start(this.bgmNextNoteTime);
            osc.stop(this.bgmNextNoteTime + stepDuration * 1.7);
          }

          // 2. Play bass note on 8th beats
          if (stepIndex % 2 === 0 && bassFreq > 0) {
            const bassOsc = this.ctx.createOscillator();
            const bassGain = this.ctx.createGain();
            bassOsc.type = 'sawtooth';
            bassOsc.frequency.setValueAtTime(bassFreq, this.bgmNextNoteTime);

            bassGain.gain.setValueAtTime(0.14, this.bgmNextNoteTime);
            bassGain.gain.exponentialRampToValueAtTime(0.001, this.bgmNextNoteTime + stepDuration * 1.8);

            bassOsc.connect(bassGain);
            bassGain.connect(this.bgmGain);

            bassOsc.start(this.bgmNextNoteTime);
            bassOsc.stop(this.bgmNextNoteTime + stepDuration * 1.9);
          }
        }

        this.bgmNextNoteTime += stepDuration;
        this.bgmStep++;
      }
    };

    this.bgmTimer = window.setInterval(scheduleNotes, 40);
  }

  /**
   * Cleanup resources if engine is destroyed.
   */
  public dispose(): void {
    if (this.bgmTimer !== null) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    if (this.ctx && this.ctx.state !== 'closed') {
      this.ctx.close().catch(() => {});
    }
  }
}
