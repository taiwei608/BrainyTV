// 16 kHz PCM, 25 ms Hamming windows, 10 ms stride. Drop c0 (overall level).
const ZhuyinMatch = (() => {
  const vector = (n, fn) => Float64Array.from({length:n}, (_, i) => fn(i));
  const win = vector(400, i => .54 - .46 * Math.cos(2 * Math.PI * i / 399));
  const cos = vector(256, i => Math.cos(Math.PI * i / 256));
  const sin = vector(256, i => -Math.sin(Math.PI * i / 256));
  const edges = vector(28, i => 700 * ((1 + 7600/700) ** (i/27) - 1) * 512 / 16000);
  const dct = Array.from({length:13}, (_, k) =>
    vector(26, j => Math.cos(Math.PI * (j + .5) * (k + 1) / 26) * Math.sqrt(2/26)));

  function powerSpectrum(x, offset) {
    const re = new Float64Array(512), im = new Float64Array(512);
    for (let i = 0, j = 0; i < 400; i++) {
      const n = offset + i;
      re[j] = win[i] * (x[n] - .97 * (x[n-1] || 0));
      let bit = 256;
      while (j & bit) { j ^= bit; bit >>= 1; }
      j |= bit;
    }
    for (let size = 2; size <= 512; size *= 2) {
      for (let start = 0; start < 512; start += size) {
        for (let j = 0; j < size/2; j++) {
          const a = start+j, b = a+size/2, k = j*512/size;
          const r = cos[k]*re[b] - sin[k]*im[b], t = sin[k]*re[b] + cos[k]*im[b];
          re[b] = re[a]-r; im[b] = im[a]-t;
          re[a] += r; im[a] += t;
        }
      }
    }
    for (let i = 0; i <= 256; i++) re[i] = re[i]**2 + im[i]**2;
    return re;
  }

  function features(x) {
    const energy = [];
    for (let i = 0; i+400 <= x.length; i += 160) {
      let sum = 0;
      for (let j = i; j < i+400; j++) sum += x[j]*x[j];
      energy.push(sum/400);
    }
    const peak = Math.max(0,...energy);
    if (peak < 1e-6) return [];
    // Keep quiet fricatives at the start, but discard surrounding silence.
    const voiced = energy.map((e,i) => e > peak*.001 ? i : -1).filter(i => i >= 0);
    if (voiced.length < 7) return [];
    const frames = [];
    for (let i = voiced[0]; i <= voiced[voiced.length-1]; i++) {
      const p = powerSpectrum(x,i*160);
      const bands = vector(26, j => {
        const l = edges[j], m = edges[j+1], r = edges[j+2];
        let sum = 0;
        for (let k = Math.ceil(l); k < r; k++) sum += p[k]*Math.min((k-l)/(m-l),(r-k)/(r-m));
        return Math.log(Math.max(peak*1e-6,sum));
      });
      frames.push(vector(13, k => dct[k].reduce((s,v,j) => s + v*bands[j],0)));
    }
    return frames;
  }

  function distance(a,b) {
    // Symmetric DTW. Diagonal steps consume two frames, others one.
    let prev = new Float64Array(b.length+1).fill(Infinity);
    prev[0] = 0;
    const row = new Float64Array(b.length+1);
    row[0] = Infinity;
    for (const frame of a) {
      for (let j = 1; j <= b.length; j++) {
        let sum = 0;
        for (let k = 0; k < 13; k++) sum += (frame[k]-b[j-1][k])**2;
        const d = Math.sqrt(sum/13);
        row[j] = Math.min(prev[j-1]+2*d, prev[j]+d, row[j-1]+d);
      }
      prev.set(row);
    }
    return prev[b.length]/(a.length+b.length);
  }

  function rank(samples, references) {
    const input = features(samples);
    if (!input.length) return [];
    return references.map((reference,index) => {
      const cost = distance(input,reference);
      return { index, cost, similarity: Math.round(100/(1+cost)) };
    }).sort((a,b) => a.cost-b.cost).slice(0,3);
  }
  // Convert the device's native PCM to the same bandwidth as the handbook.
  function resample(pcm, rate) {
    if (rate === 16000) return pcm;
    const step = rate / 16000, cutoff = Math.min(1,1/step);
    const out = new Float32Array(Math.floor(pcm.length/step));
    const kernels = new Map();
    for (let i = 0; i < out.length; i++) {
      const center = Math.floor(i*step);
      const phase = Math.round((i*step-center)*1024);
      if (!kernels.has(phase)) {
        const taps = vector(33, j => {
          const t = j-16-phase/1024;
          const sinc = t === 0 ? cutoff : Math.sin(Math.PI*cutoff*t)/(Math.PI*t);
          return sinc * (.5+.5*Math.cos(Math.PI*t/17));
        });
        const gain = taps.reduce((a,b) => a+b,0);
        kernels.set(phase,taps.map(v => v/gain));
      }
      const taps = kernels.get(phase);
      let sum = 0;
      for (let j=0; j<taps.length; j++) sum += taps[j]*(pcm[center+j-16] || 0);
      out[i] = sum;
    }
    return out;
  }
  return {features,rank,resample};
})();
if (typeof module !== 'undefined') module.exports = ZhuyinMatch;
