// Offscreen audio processor for Google Meet Assistant.
// Captures tab audio (routed back to speakers so user stays audible) + microphone.
// ZERO audio is ever stored locally or uploaded to Flowik servers.

let tabStream: MediaStream | null = null
let micStream: MediaStream | null = null
let audioCtx: AudioContext | null = null
let tabWs: WebSocket | null = null
let micWs: WebSocket | null = null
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
        chrome.runtime.sendMessage({
          type: 'FLOWIK_MEET_TRANSCRIPT',
          speaker,
          text,
          ts: new Date().toISOString(),
        }).catch(() => undefined)
      }
    } catch {
      // ignore malformed frame
    }
  }
  return ws
}

async function beginCapture(
  streamId: string,
  stt?: { provider?: string; token?: string | null; ws_url?: string | null }
) {
  stopCapture()
  paused = false

  tabStream = await navigator.mediaDevices.getUserMedia({
    audio: {
      mandatory: {
        chromeMediaSource: 'tab',
        chromeMediaSourceId: streamId,
      },
    } as unknown as MediaTrackConstraints,
    video: false,
  })

  micStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false }).catch(() => null)

  audioCtx = new AudioContext({ sampleRate: 16000 })

  // Keep meeting tab audio audible to the user
  const tabSource = audioCtx.createMediaStreamSource(tabStream)
  tabSource.connect(audioCtx.destination)

  if (stt?.provider === 'deepgram' && stt.token && stt.ws_url) {
    tabWs = connectDeepgramStream(stt.ws_url, stt.token, 'Participantes')
    const tabProc = audioCtx.createScriptProcessor(4096, 1, 1)
    tabSource.connect(tabProc)
    tabProc.connect(audioCtx.destination)
    tabProc.onaudioprocess = (ev) => {
      if (paused || !tabWs || tabWs.readyState !== WebSocket.OPEN) return
      tabWs.send(floatToInt16PCM(ev.inputBuffer.getChannelData(0)))
    }

    if (micStream) {
      micWs = connectDeepgramStream(stt.ws_url, stt.token, 'Você')
      const micSource = audioCtx.createMediaStreamSource(micStream)
      const micProc = audioCtx.createScriptProcessor(4096, 1, 1)
      micSource.connect(micProc)
      micProc.connect(audioCtx.destination)
      micProc.onaudioprocess = (ev) => {
        if (paused || !micWs || micWs.readyState !== WebSocket.OPEN) return
        micWs.send(floatToInt16PCM(ev.inputBuffer.getChannelData(0)))
      }
    }
  }
}

function stopCapture() {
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
    void beginCapture(msg.streamId, msg.stt)
  } else if (msg?.type === 'FLOWIK_MEET_PAUSE_CAPTURE') {
    paused = Boolean(msg.paused)
  } else if (msg?.type === 'FLOWIK_MEET_STOP_CAPTURE') {
    stopCapture()
  }
})
