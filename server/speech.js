const silenceFrames = 10;
const maxFrames = 240;
const minimumLevel = 310;

function hasSpeech(pcm) {
  let energy = 0;
  for (let index = 0; index < pcm.length; index += 2) {
    const sample = pcm.readInt16LE(index);
    energy += sample * sample;
  }
  return energy / (pcm.length / 2) >= minimumLevel * minimumLevel;
}

// With 100 ms frames, keep a short lead-in and finalize after a natural pause.
export function speechBoundaries(send) {
  let leading = [];
  let frames = 0;
  let silence = 0;

  function finish() {
    if (frames) send({ activityEnd: {} });
    frames = 0;
    silence = 0;
    leading = [];
  }

  function audio(pcm) {
    send({ audio: { data: pcm.toString('base64'), mimeType: 'audio/pcm;rate=16000' } });
  }

  return {
    push(pcm) {
      const voiced = hasSpeech(pcm);
      if (frames === 0) {
        leading.push(pcm);
        if (leading.length > 3) leading.shift();
        if (!voiced) return;
        send({ activityStart: {} });
        leading.forEach(audio);
        frames = leading.length;
        leading = [];
        return;
      }
      audio(pcm);
      frames += 1;
      silence = voiced ? 0 : silence + 1;
      if (silence >= silenceFrames || frames >= maxFrames) finish();
    },
    finish,
  };
}
