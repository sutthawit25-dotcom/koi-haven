import { atmos } from './shared'
import type { Channel } from '../store/pondStore'

/**
 * Procedural soundscape (Web Audio). No audio files: filtered noise beds with slow random modulation,
 * plus scheduled events (birds, crickets, water), so nothing audibly loops.
 * The context is only created after the visitor turns sound on.
 */
class PondAudio {
  private ctx: AudioContext | null = null
  private master!: GainNode
  private bus = {} as Record<Channel | 'fx' | 'leaves', GainNode>
  private wet!: ConvolverNode
  private timer = 0
  private next = { bird: 0, burble: 0, lap: 0, drip: 0, cricket: 0 }
  private channels: Record<Channel, boolean> = { fall: true, stream: true, birds: true, wind: true, rain: true }
  private volume = 0.2
  on = false

  get available() { return typeof window !== 'undefined' && ('AudioContext' in window) }

  private noise(kind: 'white' | 'pink' | 'brown', sec: number) {
    const c = this.ctx!, sr = c.sampleRate, n = Math.floor(sr * sec), x = Math.floor(sr * 1), b = c.createBuffer(2, n, sr)
    for (let ch = 0; ch < 2; ch++) {
      const raw = new Float32Array(n + x); let l = 0, b0 = 0, b1 = 0, b2 = 0
      for (let i = 0; i < raw.length; i++) {
        const w = Math.random() * 2 - 1
        if (kind === 'white') raw[i] = w * 0.5
        else if (kind === 'brown') { l = (l + 0.02 * w) / 1.02; raw[i] = l * 3.2 }
        else { b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0527; raw[i] = (b0 + b1 + b2 + w * 0.1848) * 0.14 }
      }
      const d = b.getChannelData(ch)
      // equal-power cross-fade of tail into head gives a seamless loop
      for (let i = 0; i < n; i++) d[i] = i < x ? raw[i] * Math.sin((i / x) * Math.PI / 2) + raw[n + i] * Math.cos((i / x) * Math.PI / 2) : raw[i]
    }
    return b
  }
  private bed(buf: AudioBuffer, type: BiquadFilterType, freq: number, q: number, gain: number, out: AudioNode, lfo?: [number, number]) {
    const c = this.ctx!, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain()
    s.buffer = buf; s.loop = true; s.playbackRate.value = 0.94 + Math.random() * 0.12; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = gain
    s.connect(f).connect(g).connect(out); s.start(0, Math.random() * buf.duration)
    if (lfo) { const o = c.createOscillator(), a = c.createGain(); o.frequency.value = lfo[0]; a.gain.value = lfo[1]; o.connect(a).connect(g.gain); o.start() }
    return { f, g }
  }

  private build() {
    const c = (this.ctx = new AudioContext())
    this.master = c.createGain(); this.master.gain.value = 0
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 6
    this.master.connect(lim).connect(c.destination)
    this.wet = c.createConvolver()
    const ir = c.createBuffer(2, c.sampleRate * 2.2, c.sampleRate)
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3.2) }
    this.wet.buffer = ir
    const wg = c.createGain(); wg.gain.value = 0.35; this.wet.connect(wg).connect(this.master)
    for (const k of ['fall', 'stream', 'birds', 'wind', 'rain', 'fx', 'leaves'] as const) { const g = c.createGain(); g.gain.value = 0; g.connect(this.master); this.bus[k] = g }
    this.bus.birds.connect(this.wet); this.bus.fx.connect(this.wet)
    const pink = this.noise('pink', 9), brown = this.noise('brown', 11), white = this.noise('white', 7)
    this.bed(pink, 'bandpass', 850, 0.45, 0.62, this.bus.fall, [0.13, 0.05]); this.bed(brown, 'lowpass', 260, 0.4, 0.34, this.bus.fall); this.bed(white, 'highpass', 4200, 0.3, 0.030, this.bus.fall, [0.21, 0.008])
    this.bed(pink, 'bandpass', 520, 1.4, 0.26, this.bus.stream, [0.31, 0.08]); this.bed(pink, 'bandpass', 1350, 2.2, 0.12, this.bus.stream, [0.47, 0.05])
    this.bed(brown, 'lowpass', 380, 0.6, 0.62, this.bus.wind, [0.07, 0.22]); this.bed(pink, 'bandpass', 620, 1.1, 0.10, this.bus.wind, [0.11, 0.06])
    this.bed(white, 'bandpass', 5200, 0.7, 0.13, this.bus.leaves, [0.19, 0.06]); this.bed(white, 'highpass', 7600, 0.4, 0.05, this.bus.leaves, [0.33, 0.03])
    this.bed(white, 'bandpass', 2600, 0.35, 0.28, this.bus.rain, [0.09, 0.03]); this.bed(pink, 'highpass', 900, 0.3, 0.22, this.bus.rain)
  }

  async setOn(v: boolean) {
    if (v && !this.ctx) this.build()
    this.on = v
    if (!this.ctx) return
    if (v) await this.ctx.resume()
    this.master.gain.setTargetAtTime(v ? this.level() : 0, this.ctx.currentTime, v ? 0.9 : 0.25)
    clearInterval(this.timer)
    if (v) this.timer = window.setInterval(() => this.tick(), 200)
    else window.setTimeout(() => { if (!this.on) void this.ctx?.suspend() }, 1500)
  }
  private level() { return this.volume * this.volume * 0.85 }
  setVolume(v: number) { this.volume = v; if (this.ctx && this.on) this.master.gain.setTargetAtTime(this.level(), this.ctx.currentTime, 0.1) }
  setChannels(c: Record<Channel, boolean>) { this.channels = c }

  /** Follow the weather, and schedule natural events ahead of time. */
  private tick() {
    const c = this.ctx!, t = c.currentTime, k = this.channels, day = 1 - atmos.night
    const set = (b: keyof typeof this.bus, v: number) => this.bus[b].gain.setTargetAtTime(v, t, 0.8)
    const w = Math.min(atmos.wind, 1.4)
    set('fall', k.fall ? 0.42 : 0); set('stream', k.stream ? 0.55 : 0); set('wind', k.wind ? 0.12 + w * 0.55 : 0); set('leaves', k.wind ? 0.10 + w * 0.65 : 0)
    set('rain', k.rain ? Math.pow(atmos.rain, 0.8) * 0.75 : 0); set('birds', k.birds ? (1 - atmos.rain * 0.85) * 0.5 : 0); set('fx', 0.6)
    if (k.stream && t > this.next.burble) { this.blip(t + Math.random() * 0.2, 380 + Math.random() * 760, 0.03 + Math.random() * 0.05, 0.05, this.bus.stream, 1.35); this.next.burble = t + 0.05 + Math.random() * 0.32 }
    if (k.stream && t > this.next.lap) { this.lap(t); this.next.lap = t + 2 + Math.random() * 5 }
    if (atmos.rain > 0.1 && k.rain && t > this.next.drip) { this.blip(t + Math.random() * 0.1, 900 + Math.random() * 1600, 0.035, 0.03, this.bus.rain, 1.5); this.next.drip = t + 0.06 + Math.random() * 0.25 / atmos.rain }
    if (k.birds && day > 0.45 && atmos.rain < 0.6 && t > this.next.bird) { this.bird(t + 0.1); this.next.bird = t + 2.5 + Math.random() * 8 }
    if (k.birds && atmos.night > 0.55 && atmos.rain < 0.3 && t > this.next.cricket) { this.cricket(t + 0.05); this.next.cricket = t + 0.9 + Math.random() * 1.8 }
  }
  private env(t: number, a: number, d: number, peak: number, out: AudioNode, pan = 0) {
    const g = this.ctx!.createGain(), p = this.ctx!.createStereoPanner()
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); p.pan.value = pan; g.connect(p).connect(out)
    return g
  }
  private blip(t: number, f: number, d: number, peak: number, out: AudioNode, rise: number) {
    const o = this.ctx!.createOscillator(); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * rise, t + d); o.connect(this.env(t, 0.004, d, peak, out, Math.random() * 1.4 - 0.7)); o.start(t); o.stop(t + d + 0.05)
  }
  private lap(t: number) { for (let i = 0; i < 3; i++) this.blip(t + i * 0.09 + Math.random() * 0.05, 210 + Math.random() * 160, 0.10, 0.07, this.bus.stream, 1.6) }
  private bird(t: number) {
    const c = this.ctx!, pan = Math.random() * 1.6 - 0.8, kind = Math.floor(Math.random() * 3), base = 2300 + Math.random() * 1500, amp = 0.035 + Math.random() * 0.05
    const note = (at: number, f0: number, f1: number, d: number, v = amp) => { const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f1, at + d); o.connect(this.env(at, d * 0.25, d * 0.75, v, this.bus.birds, pan)); o.start(at); o.stop(at + d + 0.1) }
    if (kind === 0) { note(t, base * 0.62, base * 0.64, 0.85); note(t + 0.92, base * 0.85, base * 1.25, 0.12); note(t + 1.05, base * 1.25, base * 0.8, 0.22) } // warbler: long whistle, quick flourish
    else if (kind === 1) for (let i = 0; i < 4 + Math.random() * 4; i++) note(t + i * 0.13, base * 1.25, base * (0.9 + Math.random() * 0.2), 0.08)
    else for (let i = 0; i < 3; i++) { note(t + i * 0.34, base, base * 1.18, 0.11); note(t + i * 0.34 + 0.13, base * 1.08, base * 0.86, 0.13) }
  }
  private cricket(t: number) {
    const pan = Math.random() * 1.6 - 0.8, f = 4100 + Math.random() * 500
    for (let i = 0; i < 9; i++) { const o = this.ctx!.createOscillator(); o.frequency.value = f; const at = t + i * 0.052; o.connect(this.env(at, 0.008, 0.032, 0.016, this.bus.birds, pan)); o.start(at); o.stop(at + 0.08) }
  }
  /** Something meets the water. */
  plop(strength = 0.5) {
    if (!this.on || !this.ctx) return
    const t = this.ctx.currentTime + 0.01
    this.blip(t, 260 + Math.random() * 120, 0.09 + strength * 0.08, 0.10 + strength * 0.18, this.bus.fx, 2.1)
    if (strength > 0.4) for (let i = 0; i < 5; i++) this.blip(t + 0.06 + Math.random() * 0.22, 600 + Math.random() * 900, 0.05, 0.05, this.bus.fx, 1.5)
  }
  /** Soft bowl bell for the zen timer. */
  bell() {
    if (!this.on || !this.ctx) return
    const t = this.ctx.currentTime + 0.05
    ;[[196, 0.22, 6], [392.6, 0.10, 4.5], [541, 0.07, 3.2], [1031, 0.025, 1.8]].forEach(([f, a, d]) => { const o = this.ctx!.createOscillator(); o.frequency.value = f; o.connect(this.env(t, 0.02, d, a, this.bus.fx)); o.start(t); o.stop(t + d + 0.2) })
  }
}
export const audio = new PondAudio()
