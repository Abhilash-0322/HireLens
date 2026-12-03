class PCMProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.position = 0;
    this.sum = 0;
    this.count = 0;
    this.createBuffer();
  }

  createBuffer() {
    this.buffer = new ArrayBuffer(3200);
    this.pcm = new DataView(this.buffer);
    this.cursor = 0;
  }

  process(inputs) {
    const channels = inputs[0];
    if (!channels?.length) return true;
    for (let i = 0; i < channels[0].length; i += 1) {
      const mono = channels.reduce((sum, channel) => sum + channel[i], 0) / channels.length;
      this.sum += mono;
      this.count += 1;
      this.position += 16000;
      if (this.position < sampleRate) continue;
      const sample = Math.max(-1, Math.min(1, this.sum / this.count));
      this.pcm.setInt16(this.cursor * 2, sample < 0 ? sample * 32768 : sample * 32767, true);
      this.cursor += 1;
      this.position -= sampleRate;
      this.count = 0;
      this.sum = 0;
      if (this.cursor === 1600) {
        this.port.postMessage(this.buffer, [this.buffer]);
        this.createBuffer();
      }
    }
    return true;
  }
}

registerProcessor('hirelens-pcm', PCMProcessor);
