// NagFit: the part that will not leave you alone (added to openGym by this fork).
//
// Everything here is pure: S.nag in, questions and notifications out. The phone side is
// lib/nag-phone.js, the screens are views/Nag.jsx and components/NagPop.jsx.
//
//   S.nag = {
//     cfg:  { on, goal, level, wake, bed, meals: [{ id, label, time, on }], water: { on, target },
//             workout: { on, time }, move: { on }, sleep: { on }, steps, pausedUntil? },
//     days: { '<iso>': { water: [ms], meals: { <mealId>: { at, photo?, what?, ate?, ateAt?, skipped? } },
//             ack: { <taskId>: { at, v } }, snooze: { <taskId>: ms }, excuses: n } }
//   }
//
// A day runs from one wake-up to the next: a glass at 00:30 for someone who goes to bed at 01:00
// still belongs to the day before.
import { isoOf } from './format.ts'

export const MIN = 60000
const DAY_MIN = 1440
export const DAYS_KEPT = 120

export const LEVELS = {
  gentle: { label: 'Gentle', sub: 'Asks, then reminds you once', repeats: 1, gap: 30, snooze: 30 },
  annoying: { label: 'Annoying', sub: 'Asks, then follows up 3 times', repeats: 3, gap: 15, snooze: 10 },
  savage: { label: 'Relentless', sub: 'Asks, then follows up 6 times', repeats: 6, gap: 10, snooze: 5 },
}
export const GOALS = [
  { value: 'fit', label: 'Get fit' },
  { value: 'lean', label: 'Lose fat' },
  { value: 'muscle', label: 'Build muscle' },
]
export const DEFAULT_CFG = {
  on: true, goal: 'fit', level: 'annoying', wake: '07:00', bed: '23:00',
  meals: [
    { id: 'breakfast', label: 'Breakfast', time: '08:30', on: true },
    { id: 'lunch', label: 'Lunch', time: '13:00', on: true },
    { id: 'snack', label: 'Evening snack', time: '17:00', on: true },
    { id: 'dinner', label: 'Dinner', time: '20:30', on: true },
  ],
  water: { on: true, target: 8 },
  workout: { on: true, time: '18:30' },
  move: { on: true },
  sleep: { on: true },
  steps: 8000,
}
export const WATER_MIN = 4
export const WATER_MAX = 14

const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v)
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n))
export const toMin = s => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || ''))
  return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null
}

/** The settings, every field present and usable whatever was stored. Null while never set up. */
export function cfgOf(S) {
  const c = S?.nag?.cfg
  if (!isMap(c)) return null
  const d = DEFAULT_CFG
  const time = (v, fb) => (toMin(v) == null ? fb : v)
  return {
    ...d, ...c,
    level: Object.hasOwn(LEVELS, c.level) ? c.level : d.level,
    wake: time(c.wake, d.wake), bed: time(c.bed, d.bed),
    meals: d.meals.map(m => {
      const own = (Array.isArray(c.meals) ? c.meals : []).find(x => x?.id === m.id) || {}
      return { ...m, ...own, time: time(own.time, m.time) }
    }),
    water: { on: c.water?.on !== false, target: clamp(Math.round(Number(c.water?.target) || d.water.target), WATER_MIN, WATER_MAX) },
    workout: { on: c.workout?.on !== false, time: time(c.workout?.time, d.workout.time) },
    move: { on: c.move?.on !== false },
    sleep: { on: c.sleep?.on !== false },
    steps: clamp(Math.round(Number(c.steps) || d.steps), 1000, 40000),
  }
}

const noon = iso => new Date(iso + 'T12:00:00')
export const shiftDay = (iso, n) => { const d = noon(iso); d.setDate(d.getDate() + n); return isoOf(d) }
// Minutes after midnight of `iso` to ms, through the calendar, so a clock change cannot shift it.
const at = (iso, min) => { const d = noon(iso); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + Math.floor(min / DAY_MIN)); d.setHours(Math.floor((min % DAY_MIN) / 60), min % 60, 0, 0); return d.getTime() }

/** The waking hours in minutes of the day; bed is past 1440 when it falls after midnight. */
export function awake(cfg) {
  const wake = toMin(cfg.wake)
  let bed = toMin(cfg.bed)
  if (bed <= wake) bed += DAY_MIN
  // Someone who typed a two-hour day still gets a usable one.
  return { wake, bed: Math.max(bed, wake + 6 * 60) }
}
// A meal or workout time before wake-up belongs after midnight (a 00:30 snack).
const inDay = (min, wake) => (min < wake ? min + DAY_MIN : min)

/** Which nag day `now` falls in: before today's wake-up it is still yesterday's. */
export function nagDay(cfg, now = Date.now()) {
  const d = new Date(now)
  const iso = isoOf(d)
  if (!cfg) return iso
  const { wake, bed } = awake(cfg)
  const min = d.getHours() * 60 + d.getMinutes()
  return bed > DAY_MIN && min < Math.min(wake, bed - DAY_MIN) ? shiftDay(iso, -1) : iso
}

export const dayOf = (S, iso) => {
  const d = isMap(S?.nag?.days) ? S.nag.days[iso] : null
  return {
    water: Array.isArray(d?.water) ? d.water : [], meals: isMap(d?.meals) ? d.meals : {},
    ack: isMap(d?.ack) ? d.ack : {}, snooze: isMap(d?.snooze) ? d.snooze : {}, excuses: Number(d?.excuses) || 0,
  }
}

/* ------------------------------------------------------------------- the day's questions -- */

// Fixed slots, so a notification keeps its id from one planning to the next (see notifId).
const SLOT = { water: 0, meal: 20, ate: 30, move: 40, workout: 50, sleep: 51, ghost: 60 }
const MOVES = [
  '15 squats. Right where you are.', '10 push-ups. Knees are allowed.', 'Walk for 5 minutes. Phone stays in the pocket.',
  '30 seconds of plank.', '20 lunges, 10 a side.', 'Stand up and climb two floors of stairs.',
]

/**
 * Every question of a day, in time order:
 * { id, kind, slot, at, until, done, skipped, scored, label, meal?, n?, move?, plan? }
 * `plan(iso)` names the day's planned workout, false on a planned rest day, null with no plan at all.
 * `trained(iso)` says whether a workout or a sport was logged that day.
 */
export function tasksFor(S, iso, { plan = () => null, trained = () => false } = {}) {
  const cfg = cfgOf(S)
  if (!cfg) return []
  const day = dayOf(S, iso)
  const { wake, bed } = awake(cfg)
  const bedAt = at(iso, bed)
  const out = []

  if (cfg.water.on) {
    const n = cfg.water.target
    const from = wake + 30, step = (bed - 75 - from) / Math.max(1, n - 1)
    const times = Array.from({ length: n }, (_, i) => at(iso, Math.round((from + step * i) / 5) * 5))
    // One water question at a time: the next glass takes over from one that was never answered,
    // so nobody is told to catch up by drinking three at once.
    const had = glassesToSlots(day.water, times, bedAt)
    times.forEach((ms, i) => out.push({
      id: 'water' + i, kind: 'water', slot: SLOT.water + i, at: ms, until: times[i + 1] || bedAt, n: i + 1, scored: true,
      label: `Glass ${i + 1} of ${n}`, done: had[i],
    }))
  }

  const meals = cfg.meals.map((m, i) => ({ ...m, i })).filter(m => m.on !== false)
    .map(m => ({ ...m, min: inDay(toMin(m.time), wake) })).sort((a, b) => a.min - b.min)
  meals.forEach((m, k) => {
    const log = day.meals[m.id]
    const next = meals[k + 1]
    out.push({
      id: 'meal-' + m.id, kind: 'meal', slot: SLOT.meal + m.i, at: at(iso, m.min), until: next ? at(iso, next.min) : bedAt,
      meal: m.id, scored: true, label: m.label, done: !!log && !log.skipped, skipped: !!log?.skipped,
    })
    if (log && !log.skipped) out.push({
      id: 'ate-' + m.id, kind: 'ate', slot: SLOT.ate + m.i, at: log.at + 20 * MIN, until: log.at + 5 * 60 * MIN,
      meal: m.id, scored: false, label: `Finished ${m.label.toLowerCase()}?`, done: !!log.ate,
    })
  })

  if (cfg.move.on) {
    const span = bed - wake
    for (const [i, f] of [0.25, 0.5, 0.7].entries()) {
      const a = day.ack['move' + i]
      const ms = at(iso, Math.round((wake + span * f) / 5) * 5 + 10)
      out.push({
        id: 'move' + i, kind: 'move', slot: SLOT.move + i, at: ms, until: ms + 90 * MIN, scored: true,
        label: 'Get up and move', move: MOVES[(noon(iso).getDate() * 3 + i) % MOVES.length], done: a?.v === 'yes', skipped: a?.v === 'no',
      })
    }
  }

  const planned = cfg.workout.on ? plan(iso) : false
  if (planned !== false) {
    const a = day.ack.workout
    out.push({
      id: 'workout', kind: 'workout', slot: SLOT.workout, at: at(iso, inDay(toMin(cfg.workout.time), wake)), until: bedAt, scored: true,
      label: planned || 'Workout', plan: planned, done: trained(iso) || a?.v === 'yes', skipped: a?.v === 'no',
    })
  }
  if (cfg.sleep.on) out.push({
    id: 'sleep', kind: 'sleep', slot: SLOT.sleep, at: bedAt - 30 * MIN, until: bedAt + 60 * MIN, scored: false, label: 'Go to bed', done: !!day.ack.sleep,
  })
  // The day it was set up: nothing from before that is held against anyone.
  const since = Number(cfg.since) || 0
  return out.filter(t => t.until > since && (t.done || t.at > since - 45 * MIN)).sort((x, y) => x.at - y.at || x.slot - y.slot)
}

// Each glass answers the question it was drunk during. One more in the same stretch counts for the
// next one, and with none left ahead, for one that was missed.
function glassesToSlots(glasses, times, end) {
  const had = times.map(() => false)
  for (const ms of [...glasses].sort((a, b) => a - b)) {
    let i = times.findIndex((at, k) => !had[k] && at <= ms && ms < (times[k + 1] || end))
    if (i < 0) i = times.findIndex((at, k) => !had[k] && at > ms)
    if (i < 0) i = had.indexOf(false)
    if (i >= 0) had[i] = true
  }
  return had
}

const open = t => !t.done && !t.skipped
const PRIORITY = ['ate', 'meal', 'workout', 'water', 'move', 'sleep']

export const pausedNow = (cfg, now = Date.now()) => Number(cfg?.pausedUntil) > now

/** The one question to ask right now, or null. */
export function currentQuestion(tasks, S, iso, now = Date.now()) {
  const cfg = cfgOf(S)
  if (!cfg?.on || pausedNow(cfg, now)) return null
  const { snooze } = dayOf(S, iso)
  return tasks.filter(t => open(t) && t.at <= now && now < t.until && !(Number(snooze[t.id]) > now))
    .sort((a, b) => PRIORITY.indexOf(a.kind) - PRIORITY.indexOf(b.kind) || b.at - a.at)[0] || null
}
export const nextQuestion = (tasks, now = Date.now()) => tasks.find(t => open(t) && t.at > now) || null

/** Percent of what was due by `now` that got done, or null before anything was. */
export function scoreOf(tasks, now = Date.now()) {
  const due = tasks.filter(t => t.scored && (t.done || t.at <= now))
  return due.length ? Math.round((due.filter(t => t.done).length / due.length) * 100) : null
}

/** 0 calm to 3 fuming: how many follow-ups a question is into. */
export const moodOf = (task, level, now = Date.now()) => {
  if (!task) return 0
  const L = LEVELS[level] || LEVELS.annoying
  return clamp(Math.floor((now - task.at) / (L.gap * MIN)), 0, 3)
}

/* ------------------------------------------------------------------------------- the words -- */

// It goes after excuses, never after bodies, and it always wants you to eat. Index = follow-up.
const LINES = {
  water: [
    ['Did you drink water?', 'One glass. Then tap "Drank it".'],
    ['Water. Still waiting.', 'It has been a while and the glass is still full, isn’t it?'],
    ['Hello? Water?', 'You had time to ignore me. You have time to drink.'],
    ['I can do this all day.', 'You can end it with one glass of water.'],
    ['The tap is right there.', 'Walk. Fill. Drink. Tap. Four steps.'],
    ['Guess who.', 'Still me. Still water.'],
    ['Fine. Last time for this glass.', 'The next one is already on its way.'],
  ],
  meal: [
    ['{m} time. What are you eating?', 'Send me a picture of it.'],
    ['Where is my {l} picture?', 'Point the camera at the plate. Two seconds.'],
    ['Did you eat {l} or not?', 'If yes, show me. If no, go and eat.'],
    ['No picture, no peace.', 'I still have no idea what you had for {l}.'],
    ['Skipping {l} is not a fitness plan.', 'Eat something decent and send the picture.'],
    ['I am still thinking about your {l}.', 'Are you? Picture, please.'],
    ['Last call for {l}.', 'Show me the plate, or tell me what happened.'],
  ],
  ate: [
    ['Did you eat that?', 'You sent me the {l} picture. Did it get eaten?'],
    ['So? How was {l}?', 'All of it, some of it, or did it just pose for the photo?'],
    ['Still no word about {l}.', 'One tap and I will drop it.'],
    ['You are leaving me on read over {l}.', 'Did you eat it?'],
  ],
  move: [
    ['Get up.', '{move}'],
    ['You are still sitting, aren’t you?', '{move}'],
    ['It takes one minute.', '{move}'],
    ['The chair will survive without you.', '{move}'],
  ],
  workout: [
    ['Workout time.', '{plan} Go.'],
    ['Did you start your workout?', 'Because I can see that you didn’t.'],
    ['Shoes on. Now.', 'Do the first set. You can complain after it.'],
    ['Still nothing logged.', 'Ten minutes counts. Zero does not.'],
    ['What is today’s excuse?', 'I have heard that one. Start the workout.'],
    ['You wanted to get fit.', 'This is the part where you do it.'],
    ['Last push for today.', 'One exercise. Just one. Open the app.'],
  ],
  sleep: [
    ['Put the phone down.', 'Sleep is when the training pays off. Bed in 30 minutes.'],
    ['Why are you still up?', 'Bed. The phone can stay awake without you.'],
    ['Go. To. Sleep.', 'I start again in the morning.'],
  ],
}
const GENTLE = {
  water: [['Time for some water?', 'Tap when you’ve had a glass.'], ['A little water reminder', 'Whenever you’re ready.']],
  meal: [['{m} time', 'Send a picture of what you’re having.'], ['How’s {l} going?', 'A quick picture is all I need.']],
  ate: [['Did you finish {l}?', 'Just checking.'], ['One quick question about {l}', 'Did you eat it?']],
  move: [['Quick stretch of the legs?', '{move}'], ['A minute to move', '{move}']],
  workout: [['Workout time', '{plan}'], ['Still up for a workout?', 'Even ten minutes counts.']],
  sleep: [['Winding down?', 'Bedtime is in 30 minutes.'], ['Sleep well', 'It helps more than you think.']],
}
/** [title, body] of a question's k-th asking. */
export function wordsFor(task, k, level) {
  const set = (level === 'gentle' ? GENTLE : LINES)[task.kind]
  const [title, body] = set[Math.min(k, set.length - 1)]
  const name = task.kind === 'meal' ? task.label : task.kind === 'ate' ? task.label.replace(/^Finished |\?$/g, '') : ''
  const fill = s => s.replaceAll('{m}', name).replaceAll('{l}', name.toLowerCase()).replaceAll('{move}', task.move || '')
    .replaceAll('{plan}', task.plan ? `${task.plan} is on the plan.` : 'Anything that makes you sweat.')
  return [fill(title), fill(body)]
}

/* -------------------------------------------------------------------------- notifications -- */

export const NAG_ID_BASE = 10_000_000
export const NAG_MAX = 320          // Android refuses an app's 501st alarm; the rest of the app has its own
export const NAG_FULL_DAYS = 4
export const NAG_GHOST_DAYS = 14
export const TEST_ID = NAG_ID_BASE - 1
export const isNagId = id => Number(id) >= TEST_ID && Number(id) < NAG_ID_BASE + 1_000_000
const dayNo = iso => Math.round(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000)
const notifId = (iso, slot, k) => NAG_ID_BASE + (dayNo(iso) % 1000) * 1000 + slot * 10 + k

/**
 * Everything the phone should ring for from `now` on, soonest first. The next days are planned in
 * full, because the phone cannot run the app to plan more; after that, one a day, so an app left
 * unopened for two weeks still speaks up.
 */
export function buildNagNotifications(S, now = Date.now(), { plan, trained, excused = () => false } = {}) {
  const cfg = cfgOf(S)
  if (!cfg?.on) return []
  const L = LEVELS[cfg.level]
  const from = Math.max(now, Number(cfg.pausedUntil) || 0)
  const today = nagDay(cfg, now)
  const out = []
  const push = (iso, task, k, ms, [title, body]) => {
    if (ms > from) out.push({ id: notifId(iso, task.slot, k), at: ms, title, body, kind: task.kind, task: task.id, day: iso })
  }
  for (let i = 0; i < NAG_FULL_DAYS; i++) {
    const iso = shiftDay(today, i)
    if (excused(iso)) continue
    const { snooze } = dayOf(S, iso)
    for (const t of tasksFor(S, iso, { plan, trained })) {
      if (!open(t)) continue
      const max = t.kind === 'move' ? Math.min(2, L.repeats) : t.kind === 'sleep' ? Math.min(2, L.repeats) : t.kind === 'ate' ? Math.min(3, L.repeats) : L.repeats
      for (let k = 0; k <= max; k++) {
        let ms = t.at + k * L.gap * MIN
        // "Not yet" holds this question back until its snooze is over, then it picks up again.
        if (Number(snooze[t.id]) > ms) { if (k < max && Number(snooze[t.id]) > ms + L.gap * MIN) continue; ms = Number(snooze[t.id]) }
        if (ms >= t.until) break
        push(iso, t, k, ms, wordsFor(t, k, cfg.level))
      }
    }
  }
  const { wake } = awake(cfg)
  for (let i = NAG_FULL_DAYS; i < NAG_GHOST_DAYS; i++) {
    const iso = shiftDay(today, i)
    push(iso, { id: 'ghost', slot: SLOT.ghost, kind: 'ghost' }, 0, at(iso, wake + 180),
      ['You have been ignoring me for days.', 'Open the app and tell me how you’re doing. I’ll start fresh.'])
  }
  return out.sort((a, b) => a.at - b.at).slice(0, NAG_MAX)
}

/* ------------------------------------------------------------------ writes (on a store draft) -- */

export function draftDay(s, iso) {
  if (!isMap(s.nag)) s.nag = {}
  if (!isMap(s.nag.days)) s.nag.days = {}
  const d = (s.nag.days[iso] = dayOf(s, iso))
  const oldest = shiftDay(iso, -DAYS_KEPT)
  for (const k of Object.keys(s.nag.days)) if (k < oldest) delete s.nag.days[k]
  return d
}
export const addWater = (s, iso, now = Date.now()) => { const d = draftDay(s, iso); d.water = [...d.water, now] }
export const undoWater = (s, iso) => { const d = draftDay(s, iso); d.water = d.water.slice(0, -1) }
export function logMeal(s, iso, id, { photo, what } = {}, now = Date.now()) {
  const d = draftDay(s, iso)
  d.meals = { ...d.meals, [id]: { at: now, ...(photo ? { photo } : {}), ...(what ? { what: String(what).slice(0, 200) } : {}) } }
}
export const skipMeal = (s, iso, id, now = Date.now()) => { const d = draftDay(s, iso); d.meals = { ...d.meals, [id]: { at: now, skipped: true } } }
export function answerAte(s, iso, id, ate, now = Date.now()) {
  const d = draftDay(s, iso)
  if (d.meals[id]) d.meals = { ...d.meals, [id]: { ...d.meals[id], ate, ateAt: now } }
}
export const clearMeal = (s, iso, id) => { const d = draftDay(s, iso); const m = { ...d.meals }; delete m[id]; d.meals = m }
export const ack = (s, iso, id, v, now = Date.now()) => { const d = draftDay(s, iso); d.ack = { ...d.ack, [id]: { at: now, v } } }
export function notYet(s, iso, id, now = Date.now()) {
  const d = draftDay(s, iso)
  d.snooze = { ...d.snooze, [id]: now + LEVELS[cfgOf(s)?.level || 'annoying'].snooze * MIN }
  d.excuses += 1
}
