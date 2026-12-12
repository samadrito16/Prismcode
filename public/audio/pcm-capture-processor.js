const FRAME_SAMPLES = 800; // 50 ms at 16 kHz.

class PcmCaptureProcessor extends AudioWorkletProcessor {
  phase = 0;
  sampleSum = 0;
  sampleCount = 0;
  frame = new Int16Array(FRAME_SAMPLES);
  offset = 0;
  energy = 0;

  process(inputs) {
    const channel = inputs[0]?.[0];
    if (!channel) return true;
    for (const sample of channel) {
      this.phase += 16000;
      this.sampleSum += sample;
      this.sampleCount += 1;
      if (this.phase < sampleRate) continue;

      this.phase -= sampleRate;
      const averaged = this.sampleSum / this.sampleCount;
      this.sampleSum = 0;
      this.sampleCount = 0;
      this.frame[this.offset++] = Math.round(Math.max(-1, Math.min(1, averaged)) * 32767);
      this.energy += averaged * averaged;
      if (this.offset === this.frame.length) {
        const pcm = this.frame.buffer;
        this.port.postMessage({ pcm, rms: Math.sqrt(this.energy / this.offset) }, [pcm]);
        this.frame = new Int16Array(FRAME_SAMPLES);
        this.offset = 0;
        this.energy = 0;
      }
    }
    return true;
  }
}

registerProcessor('codewise-pcm-capture', PcmCaptureProcessor);
