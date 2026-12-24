// The strict trainer on the workout screen (lib/trainer.js decides, lib/ear.js speaks and hears).
// It talks when a workout starts, after every set, when the rest is over and when nothing happens;
// it answers what you say, and the buttons say the same things for a gym that is too loud.
import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { exOr } from '../lib/exercises.ts'
import { exerciseNameText } from '../lib/format.ts'
import { addWater, cfgOf, nagDay } from '../lib/nag.js'
import { dayFood, proteinGoal } from '../lib/nag-food.js'
import { aboutMe, answer, freshTalk, holdFinish, intentOf, isEcho, remark, sceneOf, trainerOf } from '../lib/trainer.js'
import { deafen, listen, micState, onEar, quiet, say, wake } from '../lib/ear.js'
import NagFace from './NagFace.jsx'
import Icon from './Icon.jsx'
import { Button, TextField } from './ui.jsx'

const store = () => useStore.getState()
const live = () => store().S.active
const working = A => !!A && !A.backfill && !A.editingWorkoutId
// One conversation per workout, kept while its screen is closed (minimized, a look at Stats).
let talkId = null, talk = freshTalk(), greeted = false, history = [], idle = 0, lastAt = 0
const talkFor = id => { if (talkId !== id) { talkId = id; talk = freshTalk(); greeted = false; history = []; idle = 0 } return talk }

const sceneNow = () => sceneOf(live(), { cur: live()?.cur || 0, unit: store().S.unit || 'kg', hurt: talk.hurt, nameOf: id => exerciseNameText(exOr(id)) || 'this exercise' })
const aboutNow = sc => { const st = store().S; const iso = nagDay(cfgOf(st)); return aboutMe(st, { scene: sc, food: dayFood(st, iso), proteinGoal: proteinGoal(st) }) }
const levelNow = () => cfgOf(store().S)?.level || 'annoying'
export const trainerOn = S => !!cfgOf(S) && trainerOf(S).on

let hold = null
/** The workout screen's Finish asks here first: true keeps the workout open, once. */
export function trainerHolds() { return hold ? hold() : false }

export default function Trainer({ actions }) {
  const S = useStore(s => s.S)
  const cfg = trainerOf(S)
  const A = S.active
  const on = working(A) && trainerOn(S)
  const timer = useUI(s => s.timer)
  const hold_ = useUI(s => !!s.work)
  const [line, setLine] = useState('')
  const [heard, setHeard] = useState('')
  const [ear, setEar] = useState('off')
  const [hears, setHears] = useState(false)
  const [offer, setOffer] = useState(null)
  const [typed, setTyped] = useState(null)
  const act = useRef(actions)
  act.current = actions
  const said = useRef('')
  const me = useRef({})

  const openMic = async (keep = false) => {
    if (document.hidden) return
    listen({ maxMs: 7000, keep })
  }
  const speak = async (text, { listenAfter = false } = {}) => {
    if (!text) return
    said.current = text
    lastAt = Date.now()
    setLine(text)
    history.push({ trainer: text }); history = history.slice(-8)
    const c = trainerOf(store().S)
    if (!c.voice) return
    const whole = await say(text, store().S, c.speed)
    if (whole && c.listen === 'after' && listenAfter && working(live())) openMic()
  }

  const run = r => {
    talk = r.talk
    const ui = useUI.getState()
    setOffer(r.action === 'finish' ? 'finish' : r.offer || null)
    if (r.action === 'rest' || r.action === 'water') {
      // Never cuts a longer rest short.
      if ((ui.timer?.left || 0) < (r.sec || 45)) ui.startRest(r.sec || 45, sceneNow().next?.idx ?? 0, {})
      if (r.action === 'water') store().update(s => addWater(s, nagDay(cfgOf(s))))
    } else if (r.action === 'go') ui.stopRest()
    else if (r.action === 'pause') { ui.stopRest(); act.current.pause?.() }
    else if (r.action === 'skip' || r.action === 'hurt') { ui.stopRest(); const sc = r.action === 'hurt' ? sceneNow() : null; const to = sc?.next?.idx ?? act.current.nextAfter?.(); if (to != null) act.current.go?.(to) }
    else if (r.action === 'mute') store().update(s => { s.nag.cfg = { ...s.nag.cfg, trainer: { ...trainerOf(s), voice: false } } })
    else if (r.action === 'tick') { act.current.tick?.(r.n); return }
    speak(r.say, { listenAfter: r.listen || r.urgent })
  }

  const hear = async text => {
    if (!working(live()) || isEcho(text, said.current)) return
    const it = intentOf(text)
    if (!it) return
    idle = 0
    setHeard(text)
    history.push({ person: text })
    const sc = sceneNow()
    const r = answer(it, sc, talk, levelNow())
    // Small talk and arguments get a real answer when an AI is connected. What happens next (the
    // rest, the deal, letting go) stays with the rules, and pain never waits for a network.
    if (r.ask) {
      setEar('thinking'); setLine('Let me think.')
      try {
        const { aiSetup, askTrainer } = await import('../lib/nag-ai.js')
        if (await aiSetup()) r.say = await askTrainer(text, aboutNow(sc), history.slice(0, -1), { words: 55, timeoutMs: 15000 })
      } catch { /* the ready answer it had */ }
      setEar('off')
    } else if ((r.chat || it.kind === 'tired' || (it.kind === 'quit' && r.talk.deal == null)) && r.action !== 'finish') {
      setEar('thinking')
      try { const { aiSetup, trainerSays } = await import('../lib/nag-ai.js'); if (await aiSetup()) r.say = await trainerSays(text, sc, history.slice(0, -1)) } catch { /* the line it had */ }
      setEar('off')
    }
    run(r)
  }
  me.current = { hear, speak, run }

  // The voice and the ears.
  useEffect(() => {
    if (!on) return
    let alive = true
    wake().then(a => { if (alive) setHears(a.ear) })
    const off = onEar(t => me.current.hear(t), s => { if (alive) setEar(s) })
    return () => { alive = false; off(); deafen(); quiet() }
  }, [on])

  // Hello, once per workout; the microphone is asked for here, when it is clear what for.
  const id = A?.id
  useEffect(() => {
    if (!on) return
    talkFor(id)
    lastAt = Date.now()
    if (greeted) return
    greeted = true
    let gone = false
    ;(async () => {
      const a = await wake()
      if (gone) return
      if (a.ear && trainerOf(store().S).listen !== 'button' && await micState() !== 'granted') await micState(true)
      if (gone || !working(live())) return
      me.current.speak((r => { talk = r.talk; return r.say })(remark('start', sceneNow(), talk, { level: levelNow() })))
    })()
    return () => { gone = true }
  }, [on, id])

  // Always listening: the mic stays open for the whole workout, closed while it talks (native side).
  useEffect(() => {
    if (!on || cfg.listen !== 'always' || !hears) return
    let gone = false
    const start = async () => { if (!document.hidden && !gone && await micState() === 'granted') openMic(true) }
    start()
    const vis = () => { if (!document.hidden) setTimeout(start, 600) }
    document.addEventListener('visibilitychange', vis)
    return () => { gone = true; document.removeEventListener('visibilitychange', vis); deafen() }
  }, [on, cfg.listen, hears]) // eslint-disable-line react-hooks/exhaustive-deps

  // A set got done, by tap, voice or watch.
  const rows = on ? A.entries.flatMap(e => e.sets || []) : []
  const done = rows.filter(s => s.done).length
  const was = useRef(done)
  useEffect(() => {
    const before = was.current
    was.current = done
    if (!on || done <= before) return
    idle = 0
    // After the screen has started its rest.
    const h = setTimeout(() => {
      const last = live()?.entries.flatMap(e => (e.sets || []).map(s => ({ s, e }))).filter(x => x.s.done && x.s.at).sort((a, b) => b.s.at - a.s.at)[0]
      const goal = Number(last?.e.target?.reps) || 0
      const short = last && !last.s.sides && last.s.phase !== 'warmup' && goal && Number(last.s.r) > 0 ? Math.max(0, goal - Number(last.s.r)) : 0
      const r = remark('set', sceneNow(), talk, { level: levelNow(), short, sec: Math.round(useUI.getState().timer?.left || 0) })
      talk = r.talk
      setOffer(!sceneNow().next || talk.held ? 'finish' : null)
      me.current.speak(r.say, { listenAfter: r.listen })
    }, 500)
    return () => clearTimeout(h)
  }, [done, on])

  // The rest ran out.
  const resting = !!timer && !timer.ready && timer.kind !== 'switch'
  const rested = useRef(resting)
  useEffect(() => {
    const before = rested.current
    rested.current = resting
    if (!on || !before || resting || !(timer?.ready || !timer)) return
    // Stopped by hand or by the next set: nothing to announce.
    if (!timer?.ready) return
    const r = remark('rest', sceneNow(), talk, { level: levelNow() }); talk = r.talk
    me.current.speak(r.say)
  }, [resting, on]) // eslint-disable-line react-hooks/exhaustive-deps

  // Nothing is happening.
  useEffect(() => {
    if (!on) return
    const h = setInterval(() => {
      const ui = useUI.getState(), sc = sceneNow()
      if (document.hidden || (ui.timer && !ui.timer.ready) || ui.work || ui.sheets.length || act.current.paused?.() || !sc.next || sc.next.mode === 'cardio' || talk.stop) { if (!document.hidden) lastAt = Date.now(); return }
      if (idle >= 4 || Date.now() - lastAt < (levelNow() === 'gentle' ? 150000 : 90000)) return
      const r = remark('idle', sc, talk, { level: levelNow(), idle }); talk = r.talk; idle += 1
      me.current.speak(r.say, { listenAfter: r.listen })
    }, 5000)
    return () => clearInterval(h)
  }, [on])

  useEffect(() => {
    if (!on) return
    hold = () => {
      const r = holdFinish(sceneNow(), talk, levelNow())
      if (!r) return false
      setHeard('')
      me.current.run({ ...r, offer: 'finish' })
      return true
    }
    return () => { hold = null }
  }, [on])

  if (!on) return null
  const mic = async () => {
    if (ear !== 'off' && cfg.listen !== 'always') { deafen(); setEar('off'); return }
    quiet()
    if (!hears) { setTyped(typed == null ? '' : null); return }
    if (await micState() !== 'granted' && await micState(true) !== 'granted') { useUI.getState().toast('Allow the microphone for NagFit in your phone’s settings.'); return }
    openMic(cfg.listen === 'always')
  }
  const send = () => { const v = typed?.trim(); setTyped(null); if (v) hear(v) }
  const mood = talk.stop || talk.hurt.length ? 0 : Math.min(3, talk.quits + (idle > 1 ? 1 : 0))
  const say_ = { listening: 'Listening', speech: 'I hear you', thinking: 'Thinking' }[ear]
  return <section className={'card nag-trainer' + (ear !== 'off' ? ' ear' : '')} aria-label="Your trainer">
    <div className="nag-tr-top">
      <NagFace mood={mood} size={52} />
      <div className="nag-tr-say">
        <div className="nag-tr-line" aria-live="polite">{line || 'Getting my voice ready.'}</div>
        {(say_ || heard) && <div className="nag-tr-heard">{say_ || `You: ${heard}`}</div>}
      </div>
      <button type="button" className={'nag-mic' + (ear !== 'off' ? ' on' : '')} aria-pressed={ear !== 'off'} aria-label={hears ? 'Talk to your trainer' : 'Type to your trainer'} onClick={mic}><Icon name={hears ? 'mic' : 'pencil'} /></button>
    </div>
    {typed != null && <div className="nag-tr-type"><TextField autoFocus value={typed} placeholder="That’s enough for now" aria-label="Say something" onChange={e => setTyped(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') send() }} /><Button size="sm" variant="primary" onClick={send}>Say it</Button></div>}
    <div className="nag-tr-chips">
      {offer === 'finish' && <button type="button" className="go" onClick={() => { setOffer(null); act.current.finish?.() }}>Finish workout</button>}
      {!talk.stop && !hold_ && <button type="button" onClick={() => hear('Done')}>Set done</button>}
      <button type="button" onClick={() => hear("That's enough")}>That’s enough</button>
      <button type="button" onClick={() => hear('It hurts')}>It hurts</button>
      <button type="button" onClick={() => hear('How many left')}>How many left?</button>
      <button type="button" onClick={() => { const v = !cfg.voice; if (!v) quiet(); store().update(s => { s.nag.cfg = { ...s.nag.cfg, trainer: { ...trainerOf(s), voice: v } } }) }}>{cfg.voice ? 'Mute' : 'Unmute'}</button>
    </div>
  </section>
}
