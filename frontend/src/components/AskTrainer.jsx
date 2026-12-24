// Ask the trainer anything about fitness, typed or spoken (the Nag tab). An AI answers when one is
// connected; without it, the common questions have ready answers (lib/fitness-answers.js).
import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { cfgOf, nagDay } from '../lib/nag.js'
import { dayFood, proteinGoal } from '../lib/nag-food.js'
import { NO_AI, readyAnswer } from '../lib/fitness-answers.js'
import { aboutMe, intentOf, trainerOf } from '../lib/trainer.js'
import { deafen, listen, micState, onEar, quiet, say, wake } from '../lib/ear.js'
import { MOBILE } from '../lib/mobile.js'
import Icon from './Icon.jsx'
import { Button, TextField } from './ui.jsx'

const S = () => useStore.getState().S
let kept = []   // the conversation, for as long as the app is open

export default function AskTrainer() {
  const [chat, setChat] = useState(kept)
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const [ear, setEar] = useState('off')
  const mine = useRef(false)
  const add = m => { kept = [...kept, m].slice(-12); setChat(kept) }

  const ask = async (text, aloud) => {
    const said = String(text || '').trim()
    if (!said || busy) return
    setQ('')
    const before = kept.map(m => ({ [m.me ? 'person' : 'trainer']: m.t }))
    add({ me: true, t: said })
    let a
    // The warning signs of an emergency never wait for a network.
    if (intentOf(said)?.kind === 'alarm') a = 'If you have this right now: stop, sit down, and call emergency services, 112 in India. If it happened before and passed, see a doctor before you train again.'
    else {
      setBusy(true)
      try {
        const { aiSetup, askTrainer } = await import('../lib/nag-ai.js')
        const st = S()
        a = await aiSetup() ? await askTrainer(said, aboutMe(st, { food: dayFood(st, nagDay(cfgOf(st))), proteinGoal: proteinGoal(st) }), before) : readyAnswer(said) || NO_AI
      } catch (e) { a = readyAnswer(said) || e.message }
      setBusy(false)
    }
    add({ t: a })
    if (aloud && trainerOf(S()).voice) say(a, S(), trainerOf(S()).speed)
  }
  const latest = useRef(ask)
  latest.current = ask
  useEffect(() => {
    const off = onEar(t => { if (mine.current && intentOf(t)) { mine.current = false; latest.current(t, true) } }, s => { if (mine.current || s === 'off') setEar(s) })
    return () => { off(); if (mine.current) deafen(); quiet() }
  }, [])

  const mic = async () => {
    if (ear !== 'off') { mine.current = false; deafen(); setEar('off'); return }
    quiet()
    setEar('thinking')
    const a = await wake()
    setEar('off')
    if (!a.ear) { useUI.getState().toast('This phone can’t run the listening. Type your question.'); return }
    if (await micState() !== 'granted' && await micState(true) !== 'granted') { useUI.getState().toast('Allow the microphone for NagFit in your phone’s settings.'); return }
    mine.current = true
    listen({ maxMs: 9000 })
  }
  const send = () => ask(q, false)
  return <div className="card">
    <div className="nag-line"><span className="nag-line-t">Ask your trainer</span></div>
    {chat.length > 0 ? <div className="nag-chat" aria-live="polite">{chat.slice(-6).map((m, i) => <p key={i} className={m.me ? 'me' : 'he'}>{m.t}</p>)}{busy && <p className="he muted">Thinking</p>}</div>
      : <div className="nag-tr-chips">{['How much protein do I need?', 'How long should I rest between sets?', 'How do I lose belly fat?'].map(x => <button key={x} type="button" onClick={() => ask(x)}>{x}</button>)}</div>}
    <div className="nag-ask-row">
      <TextField value={q} placeholder={{ listening: 'Listening', speech: 'I hear you', thinking: 'One moment' }[ear] || 'Ask about training or food'} aria-label="Your question" enterKeyHint="send" onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') send() }} />
      {q.trim() || !MOBILE ? <Button size="sm" variant="primary" disabled={busy || !q.trim()} style={{ width: 'auto' }} onClick={send}>Ask</Button>
        : <button type="button" className={'nag-mic' + (ear !== 'off' ? ' on' : '')} aria-label="Ask out loud" onClick={mic}><Icon name="mic" /></button>}
    </div>
  </div>
}
