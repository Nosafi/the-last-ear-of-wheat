import type { Settings } from '../types';

export class AudioSystem {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private music: GainNode | null = null;
  private effects: GainNode | null = null;
  private engine: GainNode | null = null;
  private engineOscillator: OscillatorNode | null = null;
  private noise: AudioBuffer | null = null;
  private nextNote = 0;
  private noteIndex = 0;
  private lastPlayed = new Map<string, number>();

  constructor(private settings: Settings) {}

  async unlock(): Promise<void> {
    if (!this.context) {
      this.context = new AudioContext();
      this.master = this.context.createGain();
      this.music = this.context.createGain();
      this.effects = this.context.createGain();
      this.engine = this.context.createGain();
      this.music.connect(this.master); this.effects.connect(this.master); this.engine.connect(this.master);
      this.master.connect(this.context.destination);
      this.engine.gain.value = 0;
      const oscillator = this.context.createOscillator();
      oscillator.type = 'sawtooth'; oscillator.frequency.value = 48;
      this.engineOscillator = oscillator;
      const filter = this.context.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 180;
      oscillator.connect(filter); filter.connect(this.engine); oscillator.start();
      this.noise = this.createNoise();
      this.applySettings(this.settings);
    }
    if (this.context.state === 'suspended') await this.context.resume();
  }

  private createNoise(): AudioBuffer {
    const context = this.context!;
    const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 1536;
    for (let i = 0; i < data.length; i++) { seed = (seed * 16807) % 2147483647; data[i] = (seed / 2147483647) * 2 - 1; }
    return buffer;
  }

  applySettings(settings: Settings): void {
    this.settings = settings;
    if (!this.context || !this.master || !this.music || !this.effects) return;
    const now = this.context.currentTime;
    this.master.gain.setTargetAtTime(settings.muted ? 0 : settings.masterVolume, now, 0.02);
    this.music.gain.setTargetAtTime(settings.musicVolume * 0.25, now, 0.02);
    this.effects.gain.setTargetAtTime(settings.effectsVolume * 0.55, now, 0.02);
  }

  play(name: string): void {
    if (!this.context || !this.effects || this.settings.muted) return;
    const now = this.context.currentTime;
    const last = this.lastPlayed.get(name) ?? -10;
    const limit = name.startsWith('tool') ? 0.12 : name === 'ui' ? 0.06 : 0.15;
    if (now - last < limit) return;
    this.lastPlayed.set(name, now);
    const frequencies: Record<string, number> = {
      'tool0': 180, 'tool1': 320, 'tool2': 260, 'tool3': 210, 'tool4': 95,
      pluck: 520, unload: 110, purchase: 620, error: 95, order: 740, secret: 880, landmark: 440,
      full: 190, ui: 480, bread: 520, victory: 660,
    };
    const frequency = frequencies[name] ?? 250;
    if (name.startsWith('tool') || name === 'unload' || name === 'pluck') this.burst(name === 'tool0' ? 0.045 : 0.06, name === 'unload' ? 700 : name === 'pluck' ? 1800 : 1300, name === 'pluck' ? 0.09 : 0.13);
    this.tone(frequency, 0.09, name === 'error' ? 'square' : 'triangle', this.effects, 0.12);
    if (name === 'pluck') this.tone(frequency * 1.5, 0.12, 'sine', this.effects, 0.06, 0.04);
    if (name === 'purchase' || name === 'order' || name === 'secret' || name === 'victory') {
      this.tone(frequency * 1.25, 0.18, 'sine', this.effects, 0.08, 0.08);
      this.tone(frequency * 1.5, 0.22, 'sine', this.effects, 0.06, 0.16);
    }
  }

  private tone(frequency: number, duration: number, type: OscillatorType, destination: AudioNode, volume: number, delay = 0): void {
    if (!this.context) return;
    const now = this.context.currentTime + delay;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = type; oscillator.frequency.setValueAtTime(frequency, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(gain); gain.connect(destination);
    oscillator.start(now); oscillator.stop(now + duration + 0.02);
  }

  private burst(duration: number, cutoff: number, volume: number): void {
    if (!this.context || !this.effects || !this.noise) return;
    const source = this.context.createBufferSource();
    const filter = this.context.createBiquadFilter();
    const gain = this.context.createGain();
    source.buffer = this.noise; filter.type = 'bandpass'; filter.frequency.value = cutoff;
    const now = this.context.currentTime;
    gain.gain.setValueAtTime(volume, now); gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    source.connect(filter); filter.connect(gain); gain.connect(this.effects);
    source.start(now); source.stop(now + duration);
  }

  update(playing: boolean, tier: number, vehicle: number | null, harvesting: boolean): void {
    if (!this.context || !this.music || !this.engine) return;
    const now = this.context.currentTime;
    this.engine.gain.setTargetAtTime(playing && vehicle !== null ? (harvesting ? 0.13 : 0.07) : 0, now, 0.1);
    this.engineOscillator?.frequency.setTargetAtTime(vehicle === null ? 45 : 48 + vehicle * 9 + (harvesting ? 12 : 0), now, 0.08);
    if (!playing || this.settings.muted || now < this.nextNote) return;
    const scale = [0, 3, 5, 7, 10];
    const root = vehicle !== null ? 146.83 : 130.81;
    const step = scale[this.noteIndex % scale.length];
    this.tone(root * Math.pow(2, step / 12), 0.7, 'sine', this.music, 0.12);
    if (tier >= 2 && this.noteIndex % 2 === 0) this.tone(root * 2 * Math.pow(2, scale[(this.noteIndex + 2) % 5] / 12), 0.45, 'triangle', this.music, 0.04);
    if (tier >= 5 && this.noteIndex % 4 === 0) this.tone(root / 2, 0.8, 'sine', this.music, 0.09);
    this.noteIndex++;
    this.nextNote = now + (vehicle !== null ? 0.34 : 0.52);
  }
}
