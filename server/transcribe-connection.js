import { connectTranscriber } from './gemini.js';

const OPEN = 1;

export function bindTranscribeSocket(client, key) {
  const send = (type, text) => {
    if (client.readyState === OPEN) client.send(JSON.stringify({ type, text }));
  };

  if (!key) {
    send('error', 'Set GEMINI_API_KEY to enable live transcription.');
    client.close();
    return;
  }

  let active;
  let draining;
  let renewal;
  let timeout;
  let ending;
  let ready = false;
  let connectedBefore = false;
  let finished = false;
  let attempts = 0;
  let pending = [];

  function connect() {
    if (finished || client.readyState !== OPEN) return;
    ready = false;
    clearTimeout(timeout);
    timeout = setTimeout(() => fail('Gemini did not open the transcription session.'), 15_000);
    const upstream = connectTranscriber(key, (type, data) => {
      if (upstream !== active) {
        if (type === 'final' && upstream === draining) send(type, data);
        return;
      }
      if (type === 'ready') {
        clearTimeout(timeout);
        ready = true;
        connectedBefore = true;
        const resumed = attempts > 0;
        attempts = 0;
        send('ready', resumed ? 'Audio reconnected.' : undefined);
        for (const chunk of pending) upstream.send(chunk);
        pending = [];
        renewal = setTimeout(rotate, 9 * 60 * 1000);
      } else if (type === 'closed') {
        if (finished) closeClient();
        else if (connectedBefore && attempts < 2) {
          attempts += 1;
          clearTimeout(renewal);
          connect();
        } else fail(`Gemini closed the audio session (${data}). Check key access and quota.`);
      } else if (type === 'renew') {
        if (!finished) rotate();
      } else if (type === 'error') {
        fail(data);
      } else {
        send(type, data);
      }
    });
    active = upstream;
  }

  function rotate() {
    clearTimeout(renewal);
    draining?.close();
    const previous = active;
    draining = previous;
    previous.finish();
    const release = setTimeout(() => {
      previous.close();
      if (draining === previous) draining = undefined;
    }, 2200);
    release.unref?.();
    connect();
  }

  function closeClient() {
    send('ended');
    client.close(1000);
  }

  function fail(message) {
    send('error', message);
    client.close(1011);
  }

  const onMessage = (data, binary) => {
    if (finished) return;
    if (!binary) {
      if (data.toString() === 'end') {
        finished = true;
        clearTimeout(renewal);
        active?.finish();
        ending = setTimeout(closeClient, 2200);
      }
      return;
    }
    if (data.length % 2 !== 0 || !data.length) return;
    if (ready) active.send(data);
    else {
      pending.push(data);
      if (pending.length > 150) pending.shift();
    }
  };

  const onClose = () => {
    clearTimeout(ending);
    clearTimeout(timeout);
    clearTimeout(renewal);
    active?.close();
    draining?.close();
  };

  if (typeof client.on === 'function') {
    client.on('error', () => {});
    client.on('close', onClose);
    client.on('message', onMessage);
  } else {
    client.onerror = () => {};
    client.onclose = onClose;
    client.onmessage = (event) => {
      const payload = event.data;
      if (typeof payload === 'string') onMessage(payload, false);
      else onMessage(Buffer.from(payload), true);
    };
  }

  connect();
}