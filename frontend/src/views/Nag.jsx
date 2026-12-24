// The Nag tab: what it wants from you now, how today is going, and everything it has on you.
import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { activitiesOn, activityName } from '../lib/activities.js'
import { fmtDate, fmtNum } from '../lib/format.ts'
import { MOBILE } from '../lib/mobile.js'
import { enableRead, healthStatus, loadHealth, onHealthChange } from '../lib/health-sync.js'
import { askExact, askNotifications, nagPermissions, syncNags, tasksOn, testNag } from '../lib/nag-phone.js'
import { dropMealPhoto } from '../lib/nag-photos.js'
import { DEFAULT_CFG, GOALS, LEVELS, WATER_MAX, WATER_MIN, addWater, cfgOf, clearMeal, currentQuestion, dayOf, nagDay, nextQuestion, pausedNow, scoreOf, shiftDay, undoWater } from '../lib/nag.js'
import NagAsk, { MealPhoto, mealSheet } from '../components/NagAsk.jsx'
import { DayFood, MealFood } from '../components/FoodCard.jsx'
import { totalOf } from '../lib/nag-food.js'
import { aiSetup, connectAi, KEY_URL } from '../lib/nag-ai.js'
import { trainerOf } from '../lib/trainer.js'
import { micState, say, wake } from '../lib/ear.js'
import AskTrainer from '../components/AskTrainer.jsx'
import NagFace from '../components/NagFace.jsx'
import { useNow } from '../components/NagPop.jsx'
import Icon from '../components/Icon.jsx'
import { Button, Row, Section, Segmented, Stepper, Switch, TextField } from '../components/ui.jsx'
import '../nag.css'

const clock = ms => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
const update = fn => useStore.getState().update(fn)
const toast = m => useUI.getState().toast(m)

export default function Nag() {
  const S = useStore(s => s.S)
  const loc = useLocation()
  const cfg = cfgOf(S)
  if (!cfg || loc.pathname === '/nag/setup') return <Setup cfg={cfg} />
  return <Today S={S} cfg={cfg} />
}

/* ----------------------------------------------------------------------------- today -- */

function Today({ S, cfg }) {
  const nav = useNavigate()
  const loc = useLocation()
  const now = useNow(10000)
  const real = Math.max(now, Date.now())
  const today = nagDay(cfg, real)
  const [shown, setShown] = useState(null)
  const iso = shown || today
  const isToday = iso === today
  const tasks = useMemo(() => tasksOn(S, iso), [S, iso])
  const todayTasks = isToday ? tasks : tasksOn(S, today)
  const task = currentQuestion(todayTasks, S, today, real)
  const next = nextQuestion(todayTasks, real)
  const day = dayOf(S, iso)
  const score = scoreOf(tasks, isToday ? real : Infinity)
  const vitals = useVitals()
  const steps = vitals?.days?.[iso]?.steps
  const paused = pausedNow(cfg, real) || !cfg.on

  // A tapped meal notification lands here with the meal it asked about.
  useEffect(() => {
    const q = new URLSearchParams(loc.search)
    const m = cfg.meals.find(x => x.id === q.get('meal'))
    if (!m) return
    nav('/nag', { replace: true })
    mealSheet(q.get('day') || today, m.id, m.label)
  }, [loc.search]) // eslint-disable-line react-hooks/exhaustive-deps

  return <div className="narrow nag">
    <div className="hdr">
      <div><h1>Nag</h1><div className="sub">{paused ? 'Paused' : LEVELS[cfg.level].sub}</div></div>
      <button className="iconbtn" onClick={() => nav('/nag/setup')} aria-label="Nag settings"><Icon name="slider" /></button>
    </div>

    <div className="card nag-now">
      {paused ? <div className="nag-calm"><NagFace size={84} /><div><div className="nag-ask-t">{cfg.on ? `Quiet until ${new Date(cfg.pausedUntil).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}` : 'Nagging is off'}</div>
        <Button size="sm" variant="tinted" onClick={() => { update(s => { s.nag.cfg = { ...s.nag.cfg, on: true, pausedUntil: 0 } }); toast('I’m back.') }}>Start nagging again</Button></div></div>
        : task ? <NagAsk task={task} iso={today} now={real} />
          : <div className="nag-calm"><NagFace size={84} /><div><div className="nag-ask-t">Nothing to complain about.</div>
            <div className="nag-ask-b">{next ? `Next: ${next.label.toLowerCase()} at ${clock(next.at)}.` : 'That’s everything for today.'}</div></div></div>}
    </div>
    <PermissionLine />
    <AskTrainer />

    <div className="nag-daybar">
      <button className="iconbtn" aria-label="Previous day" onClick={() => setShown(shiftDay(iso, -1))}><Icon name="chevronLeft" /></button>
      <div className="nag-day">{isToday ? 'Today' : fmtDate(iso, true)}{score != null && <span className="muted"> · {score}% done</span>}</div>
      <button className="iconbtn" aria-label="Next day" disabled={isToday} onClick={() => setShown(shiftDay(iso, 1) >= today ? null : shiftDay(iso, 1))}><Icon name="chevronRight" /></button>
    </div>

    {cfg.water.on && <div className="card">
      <div className="nag-line"><span className="nag-line-t">Water</span><span className="muted">{day.water.length} of {cfg.water.target} glasses</span></div>
      <div className="nag-glasses" aria-hidden="true">{Array.from({ length: Math.max(cfg.water.target, day.water.length) }, (_, i) => <span key={i} className={i < day.water.length ? 'full' : ''} />)}</div>
      {isToday && <div className="nag-btns">
        <Button icon="plus" variant="tinted" onClick={() => update(s => addWater(s, today))}>Add a glass</Button>
        <Button disabled={!day.water.length} onClick={() => update(s => undoWater(s, today))}>Take one back</Button>
      </div>}
    </div>}

    <div className="card">
      <div className="nag-line"><span className="nag-line-t">Meals</span></div>
      <div className="nag-meals">{cfg.meals.filter(m => m.on !== false || day.meals[m.id]).map(m => <Meal key={m.id} m={m} log={day.meals[m.id]} iso={iso} canLog={iso >= shiftDay(today, -1)} />)}</div>
    </div>

    <DayFood iso={iso} />
    <Moves steps={steps} goal={cfg.steps} sleepMin={vitals?.days?.[iso]?.sleepMin} connected={!!vitals} />
    <Log S={S} iso={iso} day={day} tasks={tasks} cfg={cfg} />
    <Week S={S} today={today} now={real} onPick={d => setShown(d === today ? null : d)} shown={iso} />
  </div>
}

const ATE = { all: 'Ate it all', some: 'Ate some of it', none: 'Didn’t eat it' }
function Meal({ m, log, iso, canLog }) {
  const open = () => {
    if (!log) { if (canLog) mealSheet(iso, m.id, m.label); return }
    useUI.getState().openSheet(close => <div className="nag-sheet">
      {log.photo && <MealPhoto id={log.photo} alt={m.label} className="big" />}
      <h3>{m.label}</h3>
      <p className="muted">{log.skipped ? 'Skipped' : [log.what, `Logged at ${clock(log.at)}`, ATE[log.ate]].filter(Boolean).join(' · ')}</p>
      <MealFood iso={iso} meal={m.id} />
      <div className="nag-btns col">
        <Button icon="camera" onClick={() => { close(); mealSheet(iso, m.id, m.label) }}>{log.photo ? 'Replace it' : 'Log it again'}</Button>
        <Button variant="ghost" className="danger" onClick={() => { update(s => clearMeal(s, iso, m.id)); if (log.photo) dropMealPhoto(log.photo); close() }}>Delete this entry</Button>
      </div>
    </div>)
  }
  return <button type="button" className={'nag-meal' + (log && !log.skipped ? ' on' : '')} onClick={open} disabled={!log && !canLog}>
    {log?.photo ? <MealPhoto id={log.photo} alt="" /> : <span className="nag-photo none"><Icon name={log ? (log.skipped ? 'xmark' : 'check') : 'camera'} /></span>}
    <span className="nag-meal-t">{m.label}</span>
    <span className="nag-meal-s">{log ? (log.skipped ? 'Skipped' : log.food ? totalOf(log.food.items, log.ate).kcal + ' kcal' : ATE[log.ate] || 'Eaten?') : m.time}</span>
  </button>
}

function useVitals() {
  const [h, setH] = useState(null)
  useEffect(() => { loadHealth().then(setH).catch(() => {}); return onHealthChange(setH) }, [])
  return h?.readVitals ? h.vitals || {} : null
}
function Moves({ steps, goal, sleepMin, connected }) {
  if (connected) return <div className="card">
    <div className="nag-line"><span className="nag-line-t">Steps</span><span className="muted">{steps ? `${fmtNum(steps)} of ${fmtNum(goal)}` : 'None recorded yet'}</span></div>
    <div className="nag-bar"><span style={{ width: Math.min(100, ((steps || 0) / goal) * 100) + '%' }} /></div>
    {sleepMin > 0 && <div className="small muted" style={{ marginTop: 10 }}>Slept {Math.floor(sleepMin / 60)} h {sleepMin % 60} min</div>}
  </div>
  if (!MOBILE) return null
  return <div className="card">
    <div className="nag-line"><span className="nag-line-t">Steps, sleep and sport</span></div>
    <p className="small muted" style={{ margin: '4px 0 12px' }}>Let me read them from Health Connect, where your phone or watch keeps them.</p>
    <Button variant="tinted" icon="steps" onClick={connectHealth}>Connect Health Connect</Button>
  </div>
}
async function connectHealth() {
  const st = await healthStatus()
  if (st.status !== 'available') { toast('Health Connect is not on this phone. Get it from the Play Store, then try again.'); return }
  const get = () => useStore.getState().S
  const a = await enableRead('vitals', get, { apply: update })
  if (!a.ok) { toast('Not connected. Allow steps and sleep in Health Connect.'); return }
  await enableRead('sport', get, { apply: update })
  toast('Connected. I’m watching your steps now.')
}

function Log({ S, iso, day, tasks, cfg }) {
  const rows = [
    ...day.water.map(ms => ({ ms, icon: 'dot', t: 'Drank a glass of water' })),
    ...Object.entries(day.meals).map(([id, m]) => ({ ms: m.at, icon: m.skipped ? 'xmark' : 'apple', t: (cfg.meals.find(x => x.id === id)?.label || id) + (m.skipped ? ' skipped' : m.what ? ': ' + m.what : ' logged') })),
    ...tasks.filter(t => t.kind === 'move' && t.done).map(t => ({ ms: day.ack[t.id]?.at, icon: 'figureRun', t: t.move })),
    ...(day.ack.workout?.v === 'no' ? [{ ms: day.ack.workout.at, icon: 'bed', t: 'Took a rest day' }] : []),
    ...(day.ack.sleep ? [{ ms: day.ack.sleep.at, icon: 'moon', t: 'Went to bed' }] : []),
    ...(S.workouts || []).filter(w => w.d === iso).map(w => ({ ms: Number(w.end || w.start) || 0, icon: 'dumbbell', t: w.name || 'Workout' })),
    ...activitiesOn(S, iso).map(a => ({ ms: Number(a.at) || 0, icon: 'figureRun', t: `${activityName(a)}, ${a.min} min` })),
    ...(S.bodyweight || []).filter(b => b.d === iso).map(b => ({ ms: 0, icon: 'scale', t: `Weighed in at ${fmtNum(b.w)} ${S.unit}` })),
  ].sort((a, b) => b.ms - a.ms)
  return <Section title="What you did" footer={day.excuses ? `You said “Not yet” ${day.excuses} ${day.excuses === 1 ? 'time' : 'times'}.` : undefined}>
    {rows.length ? rows.map((r, i) => <Row key={i} icon={r.icon} iconTint="var(--surface-3)" title={r.t} value={r.ms ? clock(r.ms) : undefined} className="nag-log" />)
      : <Row title="Nothing yet." subtitle="Water, meals, workouts and sport show up here." />}
  </Section>
}

function Week({ S, today, now, onPick, shown }) {
  const days = Array.from({ length: 7 }, (_, i) => shiftDay(today, i - 6))
  const has = iso => iso === today || !!S.nag?.days?.[iso]
  return <div className="card">
    <div className="nag-line"><span className="nag-line-t">Last 7 days</span></div>
    <div className="nag-week">{days.map(iso => {
      const v = has(iso) ? scoreOf(tasksOn(S, iso), iso === today ? now : Infinity) : null
      const name = new Date(iso + 'T12:00:00').toLocaleDateString([], { weekday: 'short' })
      return <button key={iso} type="button" className={iso === shown ? 'on' : ''} onClick={() => onPick(iso)} aria-label={`${fmtDate(iso, true)}: ${v == null ? 'nothing logged' : v + '%'}`}>
        <span className="n">{v == null ? '' : v}</span><span className="track"><span style={{ height: (v || 0) + '%' }} /></span><span className="d">{name}</span>
      </button>
    })}</div>
  </div>
}

function PermissionLine() {
  const [p, setP] = useState(null)
  const look = () => nagPermissions().then(setP)
  useEffect(() => { look(); document.addEventListener('visibilitychange', look); return () => document.removeEventListener('visibilitychange', look) }, [])
  if (!p || p.notifications === 'web' || (p.notifications === 'granted' && p.exact)) return null
  const off = p.notifications !== 'granted'
  return <div className="card nag-warn"><Icon name="bellSlash" /><div>
    <b>{off ? 'Notifications are off, so I can only nag you in here.' : 'Android may deliver my nags late.'}</b>
    <Button size="sm" variant="tinted" onClick={async () => {
      if (off) { if (!await askNotifications()) toast('Allow notifications for NagFit in your phone’s settings.'); await syncNags(useStore.getState().S, { full: true }) } else await askExact()
      look()
    }}>{off ? 'Allow notifications' : 'Let me be on time'}</Button>
  </div></div>
}

/* ----------------------------------------------------------------------------- setup -- */

function Setup({ cfg }) {
  const nav = useNavigate()
  const first = !cfg
  const [c, setC] = useState(() => cfg || cfgOf({ nag: { cfg: DEFAULT_CFG } }))
  const [busy, setBusy] = useState(false)
  const set = p => setC(x => ({ ...x, ...p }))
  const meal = (id, p) => set({ meals: c.meals.map(m => (m.id === id ? { ...m, ...p } : m)) })
  const time = (value, label, on) => <input type="time" className="timef" value={value} aria-label={label} onChange={e => e.target.value && on(e.target.value)} />
  const save = async () => {
    setBusy(true)
    update(s => { s.nag = { ...(s.nag || {}), cfg: { ...c, on: first ? true : c.on, ...(first ? { since: Date.now() } : {}) } } })
    if (first) {
      const ok = !MOBILE || await askNotifications().catch(() => false)
      if (ok && !(await nagPermissions()).exact) await askExact()
      toast(ok ? 'You asked for this.' : 'Notifications are off. I’ll nag you inside the app.')
    } else toast('Saved.')
    await syncNags(useStore.getState().S, { full: true })
    nav('/nag', { replace: true })
    window.scrollTo(0, 0)
  }
  const tr = trainerOf({ nag: { cfg: c } })
  const train = p => set({ trainer: { ...tr, ...p } })
  const [trying, setTrying] = useState(false)
  const pause = h => { update(s => { s.nag.cfg = { ...s.nag.cfg, pausedUntil: Date.now() + h * 3600e3 } }); toast('Quiet for now. Rest up.'); nav('/nag', { replace: true }) }

  return <div className="narrow nag nag-setup">
    {first ? <div className="nag-hello"><NagFace mood={2} size={120} ring /><h1>I’m going to be annoying.</h1><p className="muted">Water, food, movement, workouts. I ask, and I keep asking until you answer.</p></div>
      : <div className="hdr"><div><h1>Nag settings</h1></div><button className="iconbtn" data-back="/nag" onClick={() => nav('/nag', { replace: true })} aria-label="Close without saving"><Icon name="xmark" /></button></div>}

    <Section title="Goal"><div className="nag-pad"><Segmented options={GOALS} value={c.goal} onChange={goal => set({ goal, steps: goal === 'muscle' ? 7000 : goal === 'lean' ? 10000 : 8000 })} /></div></Section>
    <Section title="How annoying?">
      {Object.entries(LEVELS).map(([id, l]) => <Row key={id} title={l.label} subtitle={`${l.sub}, ${l.gap} minutes apart`} accessory={c.level === id ? 'check' : 'none'} onClick={() => set({ level: id })} />)}
    </Section>
    <Section title="Your day" footer="I stay quiet while you sleep.">
      <Row title="Wake up">{time(c.wake, 'Wake up', wake => set({ wake }))}</Row>
      <Row title="Go to bed">{time(c.bed, 'Go to bed', bed => set({ bed }))}</Row>
      <Row title="Tell me to go to bed"><Switch checked={c.sleep.on} onChange={on => set({ sleep: { on } })} /></Row>
    </Section>
    <Section title="Meals" footer="At each time I ask for a picture. 20 minutes after it, I ask if you ate it.">
      {c.meals.map(m => <Row key={m.id} title={m.label}>{m.on !== false && time(m.time, m.label, v => meal(m.id, { time: v }))}<Switch checked={m.on !== false} onChange={on => meal(m.id, { on })} /></Row>)}
    </Section>
    <Section title="Water" footer="A glass is about 250 ml. If a doctor has told you to limit fluids, go by that.">
      <Row title="Ask me about water"><Switch checked={c.water.on} onChange={on => set({ water: { ...c.water, on } })} /></Row>
      {c.water.on && <Row title="Glasses a day"><Stepper value={c.water.target} min={WATER_MIN} max={WATER_MAX} decimal={false} onChange={target => set({ water: { ...c.water, target } })} ariaLabel="Glasses a day" /></Row>}
    </Section>
    <Section title="Trainer in your workouts" footer="He argues when you want to stop, and never about pain. The voice and the listening run on this phone: nothing you say is recorded or sent as audio.">
      <Row title="Strict trainer"><Switch checked={tr.on} onChange={on => train({ on })} /></Row>
      {tr.on && <Row title="Speak out loud"><Switch checked={tr.voice} onChange={voice => train({ voice })} /></Row>}
      {tr.on && <div className="nag-pad"><div className="small muted" style={{ marginBottom: 8 }}>When to listen</div>
        <Segmented options={[{ value: 'after', label: 'After he talks' }, { value: 'always', label: 'Always' }, { value: 'button', label: 'Mic button' }]} value={tr.listen} onChange={listen => train({ listen })} /></div>}
      {tr.on && MOBILE && <Row icon="speaker" title={trying ? 'Loading the voice' : 'Hear him'} onClick={async () => { if (trying) return; setTrying(true); const a = await wake(); setTrying(false); say('Get up. You have sets to do, and I have all day.', useStore.getState().S, tr.speed); if (!a.voice) toast('This phone can’t run the trainer’s own voice, so it uses the phone’s.'); if (a.ear) micState(true) }} />}
    </Section>
    <AiSection />
    <Section title="Movement" footer="With a weekly plan, I only ask on the days that have a workout.">
      <Row title="Workout">{c.workout.on && time(c.workout.time, 'Workout', v => set({ workout: { ...c.workout, time: v } }))}<Switch checked={c.workout.on} onChange={on => set({ workout: { ...c.workout, on } })} /></Row>
      <Row title="Get up and move" subtitle="Three times a day"><Switch checked={c.move.on} onChange={on => set({ move: { on } })} /></Row>
      <Row title="Step goal"><Stepper value={c.steps} min={2000} max={30000} step={1000} decimal={false} onChange={steps => set({ steps })} ariaLabel="Step goal" /></Row>
    </Section>

    {!first && <Section title="Take a break" footer="Being sick is a real excuse.">
      <Row icon="pause" title="Quiet for 3 hours" onClick={() => pause(3)} />
      <Row icon="bed" title="Quiet for 2 days" onClick={() => pause(48)} />
      <Row icon="bellSlash" title="Nagging on"><Switch checked={c.on} onChange={on => set({ on })} /></Row>
    </Section>}
    {!first && MOBILE && <Section footer="Lock your phone and wait. If nothing comes, set NagFit’s battery use to Unrestricted in your phone’s settings.">
      <Row icon="bell" title="Send a test nag in 10 seconds" onClick={async () => toast(await testNag(c.level) ? 'Lock your phone. 10 seconds.' : 'Notifications are off for NagFit.')} />
    </Section>}
    <Button variant="primary" className="nag-save" disabled={busy} onClick={save}>{first ? 'Start nagging me' : 'Save'}</Button>
  </div>
}

// Counting food from a picture takes an AI, and the person brings the key.
function AiSection() {
  const [ai, setAi] = useState(undefined)
  const [key, setKey] = useState('')
  const [state, setState] = useState('')
  useEffect(() => { aiSetup().then(setAi).catch(() => setAi(null)) }, [])
  if (!MOBILE || ai === undefined) return null
  if (ai) return <Section title="Food and conversation" footer="Meal pictures, and what you say to the trainer as text, go to this AI. Change or remove it in Settings, Coach."><Row icon="check" title={`Connected to ${ai.label}`} subtitle={ai.model} /></Section>
  const connect = async () => {
    setState('busy')
    try { const a = await connectAi(key); setKey(''); setState(''); setAi(a); toast(a.busy ? 'Key saved. Google is overloaded right now, so I’ll keep trying.' : 'Connected. Send me a meal picture.') } catch (e) { setState(e.message) }
  }
  return <Section title="Food and conversation" footer="With Google’s free tier, Google may use what you send to improve its products. Meal pictures, and what you say to the trainer as text, go to the AI whose key you add.">
    <div className="nag-pad">
      <p style={{ margin: '0 0 10px' }}>To count calories from a picture and answer any fitness question, I need an AI key. Google gives one for free. Without it I count typed meals from a list and know the common questions.</p>
      <TextField value={key} type="password" autoComplete="off" onChange={e => setKey(e.target.value)} placeholder="Paste your key" aria-label="AI key" />
      {state && state !== 'busy' && <p className="small" role="alert" style={{ margin: '8px 0 0' }}>{state}</p>}
      <div className="nag-btns"><Button variant="primary" disabled={!key.trim() || state === 'busy'} onClick={connect}>{state === 'busy' ? 'Checking' : 'Connect'}</Button><Button onClick={() => window.open(KEY_URL, '_blank')}>Get a free key</Button></div>
    </div>
  </Section>
}
