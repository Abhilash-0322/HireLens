const paths = { mic: 'Microphone', tab: 'Tab audio' };

export async function openAudioSource(source, onEvent) {
  if (!navigator.mediaDevices || !window.AudioContext) {
    throw new Error('Open HireLens on localhost or HTTPS in a browser with audio capture.');
  }
  let stream, context, input, node, socket, stopTimer;
  let stopping = false;
  let released = false;
  const stopCapture = () => {
    if (released) return;
    released = true;
    stream?.getTracks().forEach(track => track.stop());
    input?.disconnect();
    node?.disconnect();
    if (context && context.state !== 'closed') void context.close().catch(() => {});
  };
  try {
    if (source === 'mic') {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true } });
    } else {
      if (!navigator.mediaDevices.getDisplayMedia) throw new Error('Use Chrome or Edge to share a tab with audio.');
      stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true, systemAudio: 'exclude' });
      if (!stream.getAudioTracks().length) throw new Error('Choose a browser tab and enable Share tab audio.');
    }
    context = new AudioContext();
    await context.resume();
    await context.audioWorklet.addModule('/pcm-worklet.js');
    input = context.createMediaStreamSource(new MediaStream(stream.getAudioTracks()));
    node = new AudioWorkletNode(context, 'hirelens-pcm', { numberOfOutputs: 0 });
    socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/transcribe`);
    const queued = [];
    node.port.onmessage = ({ data }) => {
      if (socket.readyState === WebSocket.CONNECTING && queued.length < 100) queued.push(data);
      if (socket.readyState === WebSocket.OPEN && socket.bufferedAmount < 320_000) socket.send(data);
    };
    socket.onopen = () => queued.splice(0).forEach(data => socket.send(data));
    input.connect(node);

    const begin = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Timed out connecting to Gemini.')), 17_000);
      let upstreamError = false;
      socket.onmessage = event => {
        const { type, text } = JSON.parse(event.data);
        if (type === 'ready') {
          clearTimeout(timeout);
          resolve();
        }
        if (type === 'error') {
          upstreamError = true;
          clearTimeout(timeout);
          reject(new Error(text));
        }
        onEvent(type, text);
      };
      socket.onclose = () => {
        clearTimeout(timeout);
        clearTimeout(stopTimer);
        stopCapture();
        reject(new Error(`${paths[source]} disconnected.`));
        onEvent('closed', stopping || upstreamError ? undefined : `${paths[source]} disconnected.`);
      };
    });

    function stop() {
      if (stopping) return;
      stopping = true;
      stopCapture();
      if (socket.readyState === WebSocket.OPEN) {
        socket.send('end');
        stopTimer = setTimeout(() => socket.close(), 3200);
      } else socket.close();
    }

    stream.getTracks().forEach(track => track.addEventListener('ended', stop, { once: true }));
    await begin;
    return { stop };
  } catch (error) {
    stopCapture();
    socket?.close();
    if (error.name === 'NotAllowedError') {
      throw new Error(`${paths[source]} permission was cancelled or denied.`);
    }
    throw error;
  }
}
