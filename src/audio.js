const paths = { mic: 'Microphone', tab: 'Tab audio' };

function transcribePath() {
  return process.env.NEXT_PUBLIC_TRANSCRIBE_PATH || '/api/transcribe';
}

function transcribeUrl() {
  const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
  return `${protocol}://${window.location.host}${transcribePath()}`;
}

export async function openAudioSource(source, onEvent) {
  if (!navigator.mediaDevices || !window.AudioContext) {
    throw new Error('Open HireLens on localhost or HTTPS in a browser with audio capture.');
  }
  let stream;
  let context;
  let input;
  let node;
  let socket;
  let stopTimer;
  let stopping = false;
  let released = false;
  let reconnectTimer;
  let connectGeneration = 0;

  const stopCapture = () => {
    if (released) return;
    released = true;
    clearTimeout(reconnectTimer);
    stream?.getTracks().forEach(track => track.stop());
    input?.disconnect();
    node?.disconnect();
    if (context && context.state !== 'closed') void context.close().catch(() => {});
  };

  const queued = [];
  const queueChunk = data => {
    if (socket?.readyState === WebSocket.CONNECTING && queued.length < 100) queued.push(data);
    if (socket?.readyState === WebSocket.OPEN && socket.bufferedAmount < 320_000) socket.send(data);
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
    node.port.onmessage = ({ data }) => queueChunk(data);
    input.connect(node);

    const begin = new Promise((resolve, reject) => {
      let settled = false;
      let upstreamError = false;
      let generation = 0;

      const attachSocket = () => {
        if (released || stopping) return;
        generation = ++connectGeneration;
        const activeGeneration = generation;
        socket = new WebSocket(transcribeUrl());

        const timeout = setTimeout(() => {
          if (!settled && activeGeneration === generation) {
            reject(new Error('Timed out connecting to Gemini.'));
          }
        }, 17_000);

        socket.onopen = () => queued.splice(0).forEach(data => socket.send(data));

        socket.onmessage = event => {
          const { type, text } = JSON.parse(event.data);
          if (type === 'ready' && !settled && activeGeneration === generation) {
            clearTimeout(timeout);
            settled = true;
            resolve();
          }
          if (type === 'error' && activeGeneration === generation) {
            upstreamError = true;
            clearTimeout(timeout);
            if (!settled) reject(new Error(text));
          }
          if (activeGeneration === generation) onEvent(type, text);
        };

        socket.onclose = async () => {
          clearTimeout(timeout);
          if (released || stopping || activeGeneration !== generation) return;
          if (!settled) {
            let message = `${paths[source]} could not connect to live transcription.`;
            try {
              const me = await fetch('/api/auth/me');
              if (!me.ok) message = 'Sign in to use live transcription.';
              else {
                const probe = await fetch(transcribePath(), { headers: { accept: 'application/json' } });
                if (probe.status === 426) {
                  const body = await probe.json().catch(() => ({}));
                  message = body.hint || body.error || message;
                }
              }
            } catch { /* ignore */ }
            reject(new Error(message));
            return;
          }
          if (!upstreamError) {
            onEvent('closed', `${paths[source]} reconnecting…`);
            clearTimeout(reconnectTimer);
            reconnectTimer = setTimeout(() => attachSocket(), 600);
          } else {
            stopCapture();
            onEvent('closed', `${paths[source]} disconnected.`);
          }
        };
      };

      attachSocket();
    });

    function stop() {
      if (stopping) return;
      stopping = true;
      clearTimeout(reconnectTimer);
      stopCapture();
      if (socket?.readyState === WebSocket.OPEN) {
        socket.send('end');
        stopTimer = setTimeout(() => socket.close(), 3200);
      } else socket?.close();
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