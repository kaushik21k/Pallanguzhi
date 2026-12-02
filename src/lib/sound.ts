/**
 * Synthesizes warm, natural wooden & cowrie-shell percussive sounds using the Web Audio API.
 * No external audio files required; gracefully no-ops if audio is unavailable or muted.
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private currentVolume = 0.65;
  private mutedState = false;
  private musicRequested = false;
  private musicTimer: ReturnType<typeof setTimeout> | null = null;
  private musicBus: GainNode | null = null;
  private droneNodes: OscillatorNode[] = [];

  get volume() { return this.currentVolume; }
  set volume(value: number) {
    this.currentVolume = Math.max(0, Math.min(1, value));
    if (this.musicBus && this.ctx) {
      this.musicBus.gain.setTargetAtTime(this.mutedState ? 0 : this.currentVolume * 0.18, this.ctx.currentTime, 0.12);
    }
  }

  get muted() { return this.mutedState; }
  set muted(value: boolean) {
    this.mutedState = value;
    if (!this.ctx) return;
    this.musicBus?.gain.setTargetAtTime(value ? 0 : this.currentVolume * 0.18, this.ctx.currentTime, 0.06);
    if (value) this.stopMusicLoop();
    else if (this.musicRequested) this.startMusicLoop();
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /** Starts a soft, original ambient drone after a user begins a game. */
  startMusic() {
    this.musicRequested = true;
    this.startMusicLoop();
  }

  stopMusic() {
    this.musicRequested = false;
    this.stopMusicLoop();
  }

  /** Quiet wooden tick for interface controls. */
  playButton() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(430, now + 0.035);
    gain.gain.setValueAtTime(0.045 * this.volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  private startMusicLoop() {
    const ctx = this.getContext();
    if (!ctx || this.musicTimer || this.droneNodes.length) return;
    this.musicBus = ctx.createGain();
    this.musicBus.gain.setValueAtTime(this.currentVolume * 0.18, ctx.currentTime);
    this.musicBus.connect(ctx.destination);
    // A quiet fifth drone grounds the slowly changing bell-like notes.
    [98, 146.83].forEach((frequency) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = frequency;
      gain.gain.value = 0.045;
      osc.connect(gain);
      gain.connect(this.musicBus!);
      osc.start();
      this.droneNodes.push(osc);
    });
    const notes = [196, 293.66, 246.94, 369.99, 220, 329.63];
    let step = 0;
    const playNote = () => {
      if (!this.musicRequested || this.mutedState || !this.musicBus || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = notes[step++ % notes.length];
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.12, now + 0.22);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 2.2);
      osc.connect(gain);
      gain.connect(this.musicBus);
      osc.start(now);
      osc.stop(now + 2.25);
      this.musicTimer = setTimeout(() => {
        this.musicTimer = null;
        playNote();
      }, 1600);
    };
    playNote();
  }

  private stopMusicLoop() {
    if (this.musicTimer) clearTimeout(this.musicTimer);
    this.musicTimer = null;
    const ctx = this.ctx;
    if (ctx && this.musicBus) this.musicBus.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
    const nodes = this.droneNodes;
    this.droneNodes = [];
    const bus = this.musicBus;
    this.musicBus = null;
    setTimeout(() => {
      nodes.forEach((osc) => { try { osc.stop(); } catch {} });
      bus?.disconnect();
    }, 180);
  }

  /** Soft wooden tap when a seed drops into a pit, with slight pitch & volume variation */
  playSow(pitchOffset = 0) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    const jitter = (Math.random() - 0.5) * 32;
    const baseFreq = 310 + (pitchOffset % 6) * 24 + jitter;
    const vol = (0.12 + Math.random() * 0.05) * this.volume;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(130, now + 0.055);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  /** Warm scoop sound when lifting seeds from a pit */
  playPickup() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(380, now + 0.08);
    gain.gain.setValueAtTime(0.14 * this.volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.095);
  }

  /** Bright chime for Pasu (4 seeds) or Capture */
  playCapture(isPasu = false) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = isPasu ? [523.25, 659.25, 783.99] : [440, 554.37];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + i * 0.055);
      gain.gain.setValueAtTime(0.12 * this.volume, now + i * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.26);
    });
  }

  /** Gentle celebratory chord when a round finishes */
  playWin() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [392, 493.88, 587.33, 783.99].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      gain.gain.setValueAtTime(0.1 * this.volume, now + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.46);
    });
  }
}

export const sound = new SoundEngine();
