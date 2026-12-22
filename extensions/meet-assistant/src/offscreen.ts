// Offscreen audio processor for Google Meet Assistant.
// Keeps tab audio audible to the user (no mic loopback/echo).
// Supports Deepgram live streaming AND optional Whisper chunk fallback (zero audio stored).

let tabStream: MediaStream | null = null
let micStream: MediaStream | null = null
let audioCtx: AudioContext | null = null
let tabWs: WebSocket | null = null
let micWs: WebSocket | null = null
let tabRecorder: MediaRecorder | null = null
let chunkTimer: number | null = null
let paused = false

function floatToInt16PCM(input: Float32Array): ArrayBuffer {
  const buffer = new ArrayBuffer(input.length * 2)
  const view = new DataView(buffer)
  for (let i = 0; i < input.length; i++) {
    const s = Math.max(-1, Math.min(1, input[i]))
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true)
  }
  return buffer
}

async function blobToBase64(blob: Blob): Promise<string> {
  const buf = await blob.arrayBuffer()
  const bytes = new Uint8Array(buf)
  let binary = ''
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary)
}

function connectDeepgramStream(
  wsUrl: string,
  token: string,
  speaker: 'Você' | 'Participantes'
): WebSocket {
  const ws = new WebSocket(wsUrl, ['token', token])
  ws.onmessage = (event) => {
    try {
      const payload = JSON.parse(String(event.data || '{}')) as {
        is_final?: boolean
        channel?: { alternatives?: Array<{ transcript?: string }> }
      }
      const text = payload.channel?.alternatives?.[0]?.transcript?.trim()
      if (text && payload.is_final) {
        chrome.runtime
          .sendMessage({
            type: 'FLOWIK_MEET_TRANSCRIPT',
            speaker,
            source: 'deepgram',
            text,
            ts: new Date().toISOString(),
          })
          .catch(() => undefined)
      }
    } catch {
      // ignore malformed frame
    }
  }
  return ws
}

async function startWhisperChunks(
  stream: MediaStream,
  apiBaseUrl: string,
  deviceToken: string
) {
  if (!MediaRecorder.isTypeSupported('audio/webm;codecs=opus') && !MediaRecorder.isTypeSupported('audio/webm')) {
    return
  }
  const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
    ? 'audio/webm;codecs=opus'
    : 'audio/webm'

  const sendChunk = async (blob: Blob) => {
    if (paused || blob.size < 2500) return
    try {
      const b64 = await blobToBase64(blob)
      const res = await fetch(`${apiBaseUrl.replace(/\/+$/, '')}/meet-stt-token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-extension-token': deviceToken,
        },
        body: JSON.stringify({
          action: 'transcribe_chunk',
          audio_base64: b64,
          mime_type: mimeType,
        }),
      })
      if (!res.ok) return
      const json = (await res.json().catch(() => ({}))) as { text?: string }
      const txt = String(json.text || '').trim()
      if (txt.length >= 2) {
        chrome.runtime
          .sendMessage({
            type: 'FLOWIK_MEET_TRANSCRIPT',
            speaker: 'Participantes',
            source: 'whisper',
            text: txt,
            ts: new Date().toISOString(),
          })
          .catch(() => undefined)
      }
    } catch {
      // silent retry on next chunk
    }
  }

  const recordCycle = () => {
    if (!tabStream) return
    try {
      const rec = new MediaRecorder(stream, { mimeType })
      tabRecorder = rec
      const parts: Blob[] = []
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) parts.push(ev.data)
      }
      rec.onstop = () => {
        const merged = new Blob(parts, { type: mimeType })
        void sendChunk(merged)
      }
      rec.start()
      window.setTimeout(() => {
        if (rec.state === 'recording') rec.stop()
      }, 4800)
    } catch {
      // ignore recorder failure
    }
  }

  recordCycle()
  chunkTimer = window.setInterval(recordCycle, 5000)
}

async function beginCapture(payload: {
  streamId: string
  micDeviceId?: string
  apiBaseUrl?: string
  deviceToken?: string
  stt?: {
    provider?: string
    token?: string | null
    ws_url?: string | null
    whisper_available?: boolean
  }
}) {
  stopCapture()
  paused = false

  tabStream = await navigator.mediaDevices.getUserMedia({
    audio: {
      mandatory: {
        chromeMediaSource: 'tab',
        chromeMediaSourceId: payload.streamId,
      },
    } as unknown as MediaTrackConstraints,
    video: false,
  })

  // Keep meeting tab audio audible to the user
  audioCtx = new AudioContext({ sampleRate: 16000 })
  const tabSource = audioCtx.createMediaStreamSource(tabStream)
  tabSource.connect(audioCtx.destination)

  const stt = payload.stt
  if (stt?.provider === 'deepgram' && stt.token && stt.ws_url) {
    // Capture selected microphone (internal or external) without echoing back to speakers
    micStream = await navigator.mediaDevices
      .getUserMedia({
        audio: {
          deviceId: payload.micDeviceId ? { exact: payload.micDeviceId } : undefined,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      })
      .catch(() => null)

    const silentGain = audioCtx.createGain()
    silentGain.gain.value = 0
    silentGain.connect(audioCtx.destination)

    tabWs = connectDeepgramStream(stt.ws_url, stt.token, 'Participantes')
    const tabProc = audioCtx.createScriptProcessor(4096, 1, 1)
    tabSource.connect(tabProc)
    tabProc.connect(silentGain)
    tabProc.onaudioprocess = (ev) => {
      if (paused || !tabWs || tabWs.readyState !== WebSocket.OPEN) return
      tabWs.send(floatToInt16PCM(ev.inputBuffer.getChannelData(0)))
    }

    if (micStream) {
      micWs = connectDeepgramStream(stt.ws_url, stt.token, 'Você')
      const micSource = audioCtx.createMediaStreamSource(micStream)
      const micProc = audioCtx.createScriptProcessor(4096, 1, 1)
      micSource.connect(micProc)
      micProc.connect(silentGain)
      micProc.onaudioprocess = (ev) => {
        if (paused || !micWs || micWs.readyState !== WebSocket.OPEN) return
        micWs.send(floatToInt16PCM(ev.inputBuffer.getChannelData(0)))
      }
    }
  } else if (stt?.whisper_available && payload.apiBaseUrl && payload.deviceToken) {
    await startWhisperChunks(tabStream, payload.apiBaseUrl, payload.deviceToken)
  }
}

function stopCapture() {
  if (chunkTimer !== null) {
    window.clearInterval(chunkTimer)
    chunkTimer = null
  }
  if (tabRecorder && tabRecorder.state === 'recording') {
    try {
      tabRecorder.stop()
    } catch {
      // ignore
    }
  }
  tabRecorder = null
  tabWs?.close()
  micWs?.close()
  tabWs = null
  micWs = null
  tabStream?.getTracks().forEach((t) => t.stop())
  micStream?.getTracks().forEach((t) => t.stop())
  tabStream = null
  micStream = null
  if (audioCtx) {
    void audioCtx.close().catch(() => undefined)
    audioCtx = null
  }
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === 'FLOWIK_OFFSCREEN_BEGIN') {
    void beginCapture(msg).catch(() => undefined)
  } else if (msg?.type === 'FLOWIK_MEET_PAUSE_CAPTURE') {
    paused = Boolean(msg.paused)
  } else if (msg?.type === 'FLOWIK_MEET_STOP_CAPTURE') {
    stopCapture()
  }
})
