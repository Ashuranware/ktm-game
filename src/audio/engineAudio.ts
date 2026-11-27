export class EngineAudioSynthesizer {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private oscPrimary: OscillatorNode | null = null;
  private oscSub: OscillatorNode | null = null;
  private oscHarmonic: OscillatorNode | null = null;
  private exhaustFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private brakeGain: GainNode | null = null;
  private muted = false;
  private initialized = false;

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    if (!this.initialized && this.ctx) {
      this.setupGraph(this.ctx);
    }
  }

  private setupGraph(ctx: AudioContext): void {
    this.initialized = true;

    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 0.42;
    master.connect(ctx.destination);
    this.masterGain = master;

    // 373cc Single-Cylinder Thump Synth
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;
    filter.Q.value = 2.8;

    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const x = (i * 2) / 256 - 1;
      curve[i] = ((Math.PI + 4) * x) / (Math.PI + 4 * Math.abs(x));
    }
    shaper.curve = curve;

    const engGain = ctx.createGain();
    engGain.gain.value = 0;

    const oscPrimary = ctx.createOscillator();
    oscPrimary.type = 'sawtooth';
    oscPrimary.frequency.value = 24;

    const oscSub = ctx.createOscillator();
    oscSub.type = 'triangle';
    oscSub.frequency.value = 12;

    const oscHarm = ctx.createOscillator();
    oscHarm.type = 'square';
    oscHarm.frequency.value = 48;

    const subGain = ctx.createGain();
    subGain.gain.value = 0.65;
    const harmGain = ctx.createGain();
    harmGain.gain.value = 0.14;

    oscPrimary.connect(shaper);
    oscSub.connect(subGain);
    subGain.connect(shaper);
    oscHarm.connect(harmGain);
    harmGain.connect(shaper);

    shaper.connect(filter);
    filter.connect(engGain);
    engGain.connect(master);

    oscPrimary.start();
    oscSub.start();
    oscHarm.start();

    this.oscPrimary = oscPrimary;
    this.oscSub = oscSub;
    this.oscHarmonic = oscHarm;
    this.exhaustFilter = filter;
    this.engineGain = engGain;

    // Procedural Wind & Tire Noise Buffer
    const noiseLen = ctx.sampleRate * 2;
    const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noiseBuf;
    windSrc.loop = true;

    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 420;
    windFilter.Q.value = 0.7;

    const windGain = ctx.createGain();
    windGain.gain.value = 0;

    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    windSrc.start();

    this.windFilter = windFilter;
    this.windGain = windGain;

    // Brake Screech / Pad Friction Loop
    const brakeSrc = ctx.createBufferSource();
    brakeSrc.buffer = noiseBuf;
    brakeSrc.loop = true;

    const brakeFilter = ctx.createBiquadFilter();
    brakeFilter.type = 'bandpass';
    brakeFilter.frequency.value = 2100;
    brakeFilter.Q.value = 6.5;

    const brakeGain = ctx.createGain();
    brakeGain.gain.value = 0;

    brakeSrc.connect(brakeFilter);
    brakeFilter.connect(brakeGain);
    brakeGain.connect(master);
    brakeSrc.start();

    this.brakeGain = brakeGain;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.04);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public silence(): void {
    if (!this.ctx || !this.engineGain || !this.windGain || !this.brakeGain) return;
    const t = this.ctx.currentTime;
    this.engineGain.gain.setTargetAtTime(0, t, 0.04);
    this.windGain.gain.setTargetAtTime(0, t, 0.04);
    this.brakeGain.gain.setTargetAtTime(0, t, 0.04);
  }

  public update(params: {
    rpm: number;
    speedKmh: number;
    engineRunning: boolean;
    cranking: boolean;
    throttle: boolean;
    absActive: boolean;
    braking: boolean;
  }): void {
    if (!this.ctx || !this.initialized || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;

    if (this.oscPrimary && this.oscSub && this.oscHarmonic && this.exhaustFilter && this.engineGain) {
      if (params.engineRunning || params.cranking) {
        // 4-stroke single cylinder firing frequency = (RPM / 60) / 2
        const firingHz = Math.max(10, (params.rpm / 60) * 0.52);
        this.oscPrimary.frequency.setTargetAtTime(firingHz, t, 0.03);
        this.oscSub.frequency.setTargetAtTime(firingHz * 0.5, t, 0.03);
        this.oscHarmonic.frequency.setTargetAtTime(firingHz * 2.0, t, 0.03);

        const filterCutoff = params.cranking
          ? 240
          : 260 + (params.rpm / 10800) * 1450 + (params.throttle ? 380 : 0);
        this.exhaustFilter.frequency.setTargetAtTime(filterCutoff, t, 0.04);

        const targetVol = params.cranking
          ? 0.18
          : 0.16 + (params.throttle ? 0.14 : 0) + (params.rpm / 10800) * 0.15;
        this.engineGain.gain.setTargetAtTime(targetVol, t, 0.04);
      } else {
        this.engineGain.gain.setTargetAtTime(0, t, 0.06);
      }
    }

    if (this.windGain && this.windFilter) {
      const speedNorm = Math.min(1, Math.max(0, params.speedKmh / 170));
      this.windGain.gain.setTargetAtTime(speedNorm * speedNorm * 0.18, t, 0.08);
      this.windFilter.frequency.setTargetAtTime(300 + speedNorm * 950, t, 0.08);
    }

    if (this.brakeGain) {
      const squeal = params.braking && params.speedKmh > 18 ? (params.absActive ? 0.07 : 0.03) : 0;
      this.brakeGain.gain.setTargetAtTime(squeal, t, 0.04);
    }
  }

  public playShiftClick(): void {
    if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, t);
    osc.frequency.exponentialRampToValueAtTime(65, t + 0.055);
    g.gain.setValueAtTime(0.24, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.065);
  }

  public playStarterBeep(): void {
    if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, t);
    osc.frequency.exponentialRampToValueAtTime(1180, t + 0.09);
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.11);
  }

  public playCollisionImpact(intensity = 0.8): void {
    if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(135, t);
    osc.frequency.exponentialRampToValueAtTime(34, t + 0.18);
    g.gain.setValueAtTime(Math.min(0.45, intensity * 0.35), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.21);
  }

  public dispose(): void {
    this.silence();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.initialized = false;
  }
}
