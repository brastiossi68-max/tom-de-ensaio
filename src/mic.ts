export type MicProblem = 'negado' | 'sem-microfone' | 'inseguro' | 'ocupado' | 'interrompido';
export class Mic {
  private ctx: AudioContext | null = null; private stream: MediaStream | null = null;
  private timer = 0; private lock: WakeLockSentinel | null = null; private token = 0;
  onProblem: (p: MicProblem) => void = () => {};

  /** Chama onReady com a taxa de amostragem; ele devolve o tamanho do trecho e o que fazer com cada um. */
  async start(everyMs: number, onReady: (rate: number) => { size: number; frame: (x: Float32Array, dt: number) => void }): Promise<boolean> {
    this.stop();
    const token = this.token;
    if (!navigator.mediaDevices?.getUserMedia) { this.onProblem('inseguro'); return false; }
    // o contexto nasce dentro do toque, senão o iPhone o mantém mudo
    const ctx = this.ctx = new AudioContext();
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    } catch (e) {
      const name = (e as DOMException).name;
      if (token === this.token) { this.stop(); this.onProblem(name === 'NotAllowedError' || name === 'SecurityError' ? 'negado' : name === 'NotFoundError' ? 'sem-microfone' : 'ocupado'); }
      return false;
    }
    if (token !== this.token) { stream.getTracks().forEach(t => t.stop()); return false; }   // pararam enquanto o navegador perguntava
    this.stream = stream;
    await ctx.resume();
    if (token !== this.token) return false;
    const { size, frame } = onReady(ctx.sampleRate);
    const an = ctx.createAnalyser(); an.fftSize = size;
    const mute = ctx.createGain(); mute.gain.value = 0;
    ctx.createMediaStreamSource(stream).connect(an).connect(mute).connect(ctx.destination);
    const broken = () => { if (token === this.token) { this.stop(); this.onProblem('interrompido'); } };
    stream.getAudioTracks()[0].onended = broken;
    ctx.onstatechange = () => { if (ctx.state !== 'running') broken(); };
    const buf = new Float32Array(size), begin = ctx.currentTime; let last = begin;
    this.timer = window.setInterval(() => {
      const now = ctx.currentTime;
      if (now - begin < size / ctx.sampleRate || now === last) return;
      an.getFloatTimeDomainData(buf);
      frame(buf, Math.min(.5, now - last)); last = now;
    }, everyMs);
    this.keepAwake();
    return true;
  }
  async keepAwake() {
    if (!this.stream || document.visibilityState !== 'visible') return;
    const token = this.token;
    try { const l = await navigator.wakeLock?.request('screen'); if (token === this.token) this.lock = l ?? null; else l?.release(); } catch { /* recurso opcional */ }
  }
  stop() {
    this.token++;
    clearInterval(this.timer);
    this.stream?.getTracks().forEach(t => { t.onended = null; t.stop(); });
    if (this.ctx) { this.ctx.onstatechange = null; void this.ctx.close(); }
    this.lock?.release().catch(() => {});
    this.ctx = this.stream = this.lock = null;
  }
}
