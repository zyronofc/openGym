// One question with its answers, the same wherever it is asked: the Nag tab and the card that
// follows you around the rest of the app (components/NagPop.jsx).
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { ack, addWater, answerAte, cfgOf, dayOf, logMeal, moodOf, notYet, skipMeal, wordsFor, LEVELS, MIN } from '../lib/nag.js'
import { ATE_SAY } from '../lib/nag-phone.js'
import { saveMealPhoto, mealPhotoUrl, dropMealPhoto } from '../lib/nag-photos.js'
import { startPickerSheet } from './StartSheets.jsx'
import { useSheetKeyboard } from '../lib/use-sheet-keyboard.js'
import { countAndSay } from './FoodCard.jsx'
import NagFace from './NagFace.jsx'
import { Button, TextField } from './ui.jsx'

const update = fn => useStore.getState().update(fn)
const say = (msg, o) => useUI.getState().toast(msg, o)
const S = () => useStore.getState().S
const pick = list => list[Math.floor(Math.random() * list.length)]

export function MealPhoto({ id, alt, className = '' }) {
  const [url, setUrl] = useState(null)
  useEffect(() => { let on = true; mealPhotoUrl(id).then(u => { if (on) setUrl(u || '') }); return () => { on = false } }, [id])
  return url ? <img className={'nag-photo ' + className} src={url} alt={alt} onError={() => setUrl('')} /> : <span className={'nag-photo ' + className} role="img" aria-label={url === '' ? 'Picture missing' : 'Loading picture'} />
}

/** The camera and the gallery behind two buttons; `children(openCamera, openGallery, busy)`. */
export function MealPicker({ iso, meal, label, onDone, children }) {
  const cam = useRef(null), lib = useRef(null)
  const [busy, setBusy] = useState(false)
  const onFile = async e => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setBusy(true)
    try {
      const photo = await saveMealPhoto(file)
      const old = dayOf(S(), iso).meals[meal]?.photo
      update(s => logMeal(s, iso, meal, { photo }))
      if (old) dropMealPhoto(old)
      say(pick([`${label} logged. Now eat it. I’ll check.`, `Got it. I’ll ask if you finished ${label.toLowerCase()} in 20 minutes.`]))
      onDone?.()
      countAndSay(iso, meal)
    } catch { say('That picture could not be opened. Try another one.') } finally { setBusy(false) }
  }
  return <>
    <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={onFile} data-nag-camera />
    <input ref={lib} type="file" accept="image/*" hidden onChange={onFile} />
    {children(() => cam.current?.click(), () => lib.current?.click(), busy)}
  </>
}

function TypeMeal({ iso, meal, label, close }) {
  const [v, setV] = useState('')
  const field = useRef(null)
  useSheetKeyboard(field)
  const save = () => { if (!v.trim()) return; update(s => logMeal(s, iso, meal, { what: v.trim() })); say('Logged. A picture next time.'); close(); countAndSay(iso, meal) }
  return <div>
    <h3>What did you have for {label.toLowerCase()}?</h3>
    <TextField ref={field} value={v} onChange={e => setV(e.target.value)} placeholder="2 rotis, dal, curd" aria-label="What you ate" />
    <div className="nag-btns" style={{ marginTop: 14 }}>
      <Button variant="primary" disabled={!v.trim()} onClick={save}>Log it</Button>
      <Button onClick={close}>Cancel</Button>
    </div>
  </div>
}
export const typeMeal = (iso, meal, label) => useUI.getState().openSheet(close => <TypeMeal iso={iso} meal={meal} label={label} close={close} />)

/** The sheet behind a meal: picture, words or skipped. */
export function mealSheet(iso, meal, label) {
  useUI.getState().openSheet(close => <div className="nag-sheet">
    <NagFace mood={1} size={72} />
    <h3>What are you having for {label.toLowerCase()}?</h3>
    <MealPicker iso={iso} meal={meal} label={label} onDone={close}>{(camera, gallery, busy) => <div className="nag-btns col">
      <Button variant="primary" icon="camera" disabled={busy} onClick={camera}>{busy ? 'Saving' : 'Take a picture'}</Button>
      <Button icon="image" disabled={busy} onClick={gallery}>Choose from gallery</Button>
      <Button icon="pencil" disabled={busy} onClick={() => { close(); typeMeal(iso, meal, label) }}>Type it instead</Button>
      <Button variant="ghost" className="dim" onClick={() => { update(s => skipMeal(s, iso, meal)); say('Noted. Don’t skip the next one.'); close() }}>I skipped it</Button>
    </div>}</MealPicker>
  </div>)
}

export default function NagAsk({ task, iso, now, compact = false }) {
  const nav = useNavigate()
  const st = useStore(s => s.S)
  const level = cfgOf(st)?.level
  const mood = moodOf(task, level, now)
  const L = LEVELS[level] || LEVELS.annoying
  const [title, body] = wordsFor(task, Math.max(0, Math.floor((now - task.at) / (L.gap * MIN))), level)
  const later = () => { update(s => notYet(s, iso, task.id)); say(pick([`Back in ${L.snooze} minutes.`, `Noted. You have ${L.snooze} minutes.`])) }
  const wait = <Button onClick={later}>Not yet</Button>
  const yes = (label, fn, icon) => <Button variant="primary" icon={icon} onClick={fn}>{label}</Button>
  const label = task.label
  const buttons = {
    water: () => <>{yes('Drank it', () => { update(s => addWater(s, iso)); say(pick(['Good.', 'One down.', 'See? Easy.']), { action: 'Undo', onAction: () => update(s => { const d = dayOf(s, iso); s.nag.days[iso] = { ...d, water: d.water.slice(0, -1) } }) }) }, 'check')}{wait}</>,
    meal: () => <MealPicker iso={iso} meal={task.meal} label={label}>{(camera, _g, busy) => <>
      <Button variant="primary" icon="camera" disabled={busy} onClick={camera}>{busy ? 'Saving' : 'Send picture'}</Button>{wait}
      {!compact && <Button variant="ghost" className="dim" onClick={() => mealSheet(iso, task.meal, label)}>Other ways to answer</Button>}
    </>}</MealPicker>,
    ate: () => ['all', 'some', 'none'].map((v, i) => <Button key={v} variant={i ? 'plain' : 'primary'} onClick={() => { update(s => answerAte(s, iso, task.meal, v)); say(ATE_SAY[v]) }}>{['Ate it all', 'Some of it', 'No'][i]}</Button>),
    move: () => <>{yes('Done', () => { update(s => ack(s, iso, task.id, 'yes')); say('Nice. Noted.') }, 'check')}{wait}</>,
    workout: () => <>{yes('Start now', () => (st.active ? nav('/workout') : startPickerSheet()), 'play')}{wait}
      {!compact && <Button variant="ghost" className="dim" onClick={() => { update(s => ack(s, iso, 'workout', 'no')); say('Rest day. You get one of those.') }}>Rest day</Button>}</>,
    sleep: () => <>{yes('Going to bed', () => { update(s => ack(s, iso, task.id, 'yes')); say('Good night. Phone down.') }, 'moon')}{wait}</>,
  }
  const photo = task.kind === 'ate' ? dayOf(st, iso).meals[task.meal]?.photo : null
  return <div className={'nag-ask' + (compact ? ' compact' : '')} data-kind={task.kind}>
    <div className="nag-ask-top">
      <NagFace mood={mood} size={compact ? 46 : 84} ring key={task.id + mood} />
      <div className="nag-ask-say"><div className="nag-ask-t">{title}</div><div className="nag-ask-b">{body}</div></div>
      {photo && <MealPhoto id={photo} alt={label} />}
    </div>
    <div className="nag-btns">{buttons[task.kind]?.()}</div>
  </div>
}
