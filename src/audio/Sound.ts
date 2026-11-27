/**
 * Ovoz effektlari WebAudio bilan sintez qilinadi (audio fayllarsiz).
 * Brauzer qoidasi: kontekst faqat foydalanuvchi harakatidan keyin ishga tushadi.
 */
export class Sound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private crowd: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
  private readonly isEnabled: () => boolean;

  constructor(isEnabled: () => boolean) {
    this.isEnabled = isEnabled;
  }

  unlock(): void {
    if (!this.isEnabled()) return;
    if (!this.ctx) {
      const ctx = new AudioContext();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = 0.6;
      this.master.connect(ctx.destination);
      const buffer = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let last = 0;
      for (let i = 0; i < data.length; i++) {
        // "Jigarrang" shovqin — tribuna guvillashiga yaqin.
        last = (last + 0.04 * (Math.random() * 2 - 1)) / 1.02;
        data[i] = last * 3.2;
      }
      this.noise = buffer;
    }
    void this.ctx.resume();
  }

  startCrowd(): void {
    this.unlock();
    if (!this.ctx || !this.noise || this.crowd || !this.isEnabled()) return;
    const source = this.ctx.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 620;
    filter.Q.value = 0.5;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.22;
    source.connect(filter).connect(gain).connect(this.master!);
    source.start();
    this.crowd = { source, gain };
  }

  stopCrowd(): void {
    this.crowd?.source.stop();
    this.crowd = null;
  }

  /** Tribuna hayqirig'i. */
  cheer(strength = 1): void {
    const gain = this.crowd?.gain.gain;
    if (!gain || !this.ctx) return;
    const now = this.ctx.currentTime;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(gain.value, now);
    gain.linearRampToValueAtTime(0.22 + 0.75 * strength, now + 0.25);
    gain.linearRampToValueAtTime(0.22, now + 1.5 + 2 * strength);
  }

  kick(power = 0.5): void {
    this.tone(150 + power * 60, 45, 0.14, 0.5 + power * 0.5, 'sine');
  }

  post(): void {
    this.tone(880, 620, 0.35, 0.35, 'triangle');
  }

  click(): void {
    this.tone(620, 760, 0.05, 0.12, 'square');
  }

  whistle(blasts = 1): void {
    for (let i = 0; i < blasts; i++) {
      const long = i === blasts - 1;
      this.tone(2350, 2300, long ? 0.45 : 0.18, 0.12, 'square', i * 0.28);
      this.tone(2150, 2120, long ? 0.45 : 0.18, 0.08, 'square', i * 0.28);
    }
  }

  private tone(
    from: number,
    to: number,
    duration: number,
    volume: number,
    type: OscillatorType,
    delay = 0,
  ): void {
    if (!this.ctx || !this.master || !this.isEnabled()) return;
    const start = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, start);
    osc.frequency.exponentialRampToValueAtTime(to, start + duration);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(gain).connect(this.master);
    osc.start(start);
    osc.stop(start + duration);
  }
}
