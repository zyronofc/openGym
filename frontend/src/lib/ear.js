// The trainer's voice and ears: the NagEar plugin (scripts/nagfit/voice), which runs Whisper and a
// Piper voice on the phone. Where it cannot run (a browser, a 32-bit phone) the app's ordinary
// voice speaks and nothing listens; the trainer is then answered with the buttons.
import { MOBILE } from './mobile.js'
import { speak, hush as hushOld, voiceOpts } from './speech.js'

let plug = null
const ear = () => plug || (plug = import('@capacitor/core').then(({ registerPlugin }) => ({ E: registerPlugin('NagEar') })))
let ready = null
let able = { ear: false, voice: false }

/** Loads the models once; resolves { ear, voice }. */
export function wake() {
  if (!MOBILE) return Promise.resolve(able)
  return ready || (ready = ear().then(({ E }) => E.prepare()).then(r => (able = { ear: !!r?.ear, voice: !!r?.voice })).catch(() => { ready = null; return able }))
}
export const canHear = () => able.ear
export async function micState(ask = false) {
  if (!MOBILE) return 'denied'
  try { const { E } = await ear(); return (await (ask ? E.requestPermissions({ permissions: ['mic'] }) : E.checkPermissions())).mic } catch { return 'denied' }
}
// Roughly how long the phone's own voice takes: it does not say when it is finished.
const guess = (text, rate) => 700 + String(text).split(/\s+/).length * 370 / (rate || 1)
let turn = 0
/** Says it; resolves true when it has been said to the end. */
export async function say(text, S, speed = 1) {
  const mine = ++turn
  if (!text) return true
  if (able.voice) { try { const { E } = await ear(); return !!(await E.say({ text, speed })).done } catch { /* the other voice, then */ } }
  const o = voiceOpts(S)
  if (!await speak(text, { ...o, queue: false })) return true
  await new Promise(r => setTimeout(r, guess(text, o.rate)))
  return mine === turn
}
export function quiet() { turn++; if (able.voice) ear().then(({ E }) => E.hush()).catch(() => {}); else hushOld() }
export async function listen(o) { if (!able.ear) return false; try { const { E } = await ear(); await E.listen(o || {}); return true } catch { return false } }
export function deafen() { if (able.ear) ear().then(({ E }) => E.stop()).catch(() => {}) }
/** onHeard(text), onState('listening' | 'speech' | 'thinking' | 'off'); returns the way to stop. */
export function onEar(onHeard, onState) {
  if (!MOBILE) return () => {}
  let off = false
  const hs = []
  ear().then(async ({ E }) => {
    hs.push(await E.addListener('heard', e => { if (!off) onHeard(String(e?.text || '')) }))
    hs.push(await E.addListener('ear', e => { if (!off) onState(e?.state || 'off') }))
    if (off) hs.forEach(h => h.remove())
  }).catch(() => {})
  return () => { off = true; hs.forEach(h => h.remove()) }
}
