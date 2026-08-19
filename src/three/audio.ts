// 程序化音效：无需外部音频文件
export class NavalAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private windGain: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  enabled = false;

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.enabled ? 0.5 : 0;
      this.master.connect(this.ctx.destination);
      // 噪声缓冲
      const len = this.ctx.sampleRate * 2;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      // 风声循环
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf; src.loop = true;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 320; lp.Q.value = 0.4;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0.05;
      src.connect(lp).connect(this.windGain).connect(this.master);
      src.start();
    } catch { this.ctx = null; }
  }

  setEnabled(on: boolean) {
    this.enabled = on;
    if (on) this.init();
    if (this.master) this.master.gain.value = on ? 0.5 : 0;
  }

  setWind(level: number) {
    if (this.windGain && this.ctx) this.windGain.gain.setTargetAtTime(0.03 + level * 0.09, this.ctx.currentTime, 0.5);
  }

  private thud(freq: number, dur: number, gain: number, type: BiquadFilterType = 'lowpass') {
    if (!this.ctx || !this.master || !this.noiseBuf || !this.enabled) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.playbackRate.value = 0.6 + Math.random() * 0.5;
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = 0.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random()); src.stop(t + dur + 0.05);
    // 低频冲击
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 0.35, t);
    osc.frequency.exponentialRampToValueAtTime(28, t + dur);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(gain * 0.8, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(og).connect(this.master);
    osc.start(t); osc.stop(t + dur);
  }

  /** 远处炮声 */
  fire(intensity = 0.5) { this.thud(240 + Math.random() * 120, 0.5, 0.25 * intensity); }
  /** 近处落弹水声 */
  splashNear(intensity = 0.6) { this.thud(900, 0.8, 0.3 * intensity, 'bandpass'); }
  /** 命中 */
  hit() { this.thud(180, 0.7, 0.5); }
  /** 大爆炸 */
  explosion(big = 1) {
    this.thud(120, 2.4, 0.7 * big);
    setTimeout(() => this.thud(90, 2.8, 0.55 * big), 180);
    setTimeout(() => this.thud(70, 3.2, 0.4 * big), 450);
  }
  /** 鱼雷命中 */
  torpedoHit() { this.thud(160, 1.4, 0.6); }
}
