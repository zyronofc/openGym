// The phone's side of the nagging: hands lib/nag.js's plan to Android's notifications, keeps it in
// step with what gets answered, and turns a tapped button into the answer.
import { MOBILE, onAppActive } from './mobile.js'
import { effectiveRoutineIds } from './history.ts'
import { activitiesOn } from './activities.js'
import { excusedOn } from './day-notes.js'
import { withoutAlarmPrompt } from './exact-alarm.js'
import { buildNagNotifications, tasksFor, cfgOf, isNagId, addWater, ack, answerAte, notYet, nagDay, wordsFor, LEVELS, TEST_ID } from './nag.js'

const CHANNEL = 'nagfit'
// Inside an object: a Capacitor plugin proxy answers `then`.
const ln = async () => ({ L: (await import('@capacitor/local-notifications')).LocalNotifications })

/** What lib/nag.js needs to know about the rest of the app. */
export const ctxOf = S => ({
  plan: iso => {
    const routines = Array.isArray(S.routines) ? S.routines : []
    if (!routines.length) return null
    const names = effectiveRoutineIds(S, iso, iso).map(id => routines.find(r => r.id === id)?.name).filter(Boolean)
    return names.length ? names.join(' + ') : false
  },
  trained: iso => (S.workouts || []).some(w => w.d === iso) || activitiesOn(S, iso).length > 0,
  excused: iso => excusedOn(S, iso),
})
export const tasksOn = (S, iso) => tasksFor(S, iso, ctxOf(S))

const ACTIONS = [
  { id: 'nag-water', actions: [{ id: 'yes', title: 'Drank it' }, { id: 'later', title: 'Not yet' }] },
  { id: 'nag-meal', actions: [{ id: 'photo', title: 'Send picture' }, { id: 'later', title: 'Not yet' }] },
  { id: 'nag-ate', actions: [{ id: 'all', title: 'Ate it all' }, { id: 'some', title: 'Some of it' }, { id: 'none', title: 'No' }] },
  { id: 'nag-move', actions: [{ id: 'yes', title: 'Done' }, { id: 'later', title: 'Not yet' }] },
  { id: 'nag-workout', actions: [{ id: 'go', title: 'Start now' }, { id: 'later', title: 'Not yet' }] },
  { id: 'nag-sleep', actions: [{ id: 'yes', title: 'Going to bed' }, { id: 'later', title: 'Not yet' }] },
]

let prepared = null
const prepare = L => prepared || (prepared = (async () => {
  await L.registerActionTypes({ types: ACTIONS })
  // Importance 5: rings and drops down over whatever is on the screen.
  await L.createChannel?.({ id: CHANNEL, name: 'Nagging', description: 'Water, meals, movement and workouts', importance: 5, visibility: 1, vibration: true })
})().catch(() => { prepared = null }))

let running = Promise.resolve()
let planned = null   // Map id -> "ms|title|body" of what this run handed to Android
/** Brings Android's list in line with the plan. `full` replans everything (start, back in front). */
export function syncNags(S, { full = false } = {}) {
  if (!MOBILE) return Promise.resolve()
  running = running.then(async () => {
    const { L } = await ln()
    if ((await L.checkPermissions()).display !== 'granted') return
    await prepare(L)
    const want = buildNagNotifications(S, Date.now(), ctxOf(S))
    const key = n => `${n.at}|${n.title}|${n.body}`
    const next = new Map(want.map(n => [n.id, key(n)]))
    let old = planned
    if (full || !old) old = new Map(((await L.getPending()).notifications || []).filter(n => isNagId(n.id) && n.id !== TEST_ID).map(n => [n.id, null]))
    const gone = [...old.keys()].filter(id => !next.has(id))
    if (gone.length) await L.cancel({ notifications: gone.map(id => ({ id })) })
    const fresh = want.filter(n => full || old.get(n.id) !== next.get(n.id)).map(n => ({
      id: n.id, title: n.title, body: n.body, channelId: CHANNEL,
      ...(n.kind === 'ghost' ? {} : { actionTypeId: 'nag-' + n.kind }),
      schedule: { at: new Date(n.at), allowWhileIdle: true }, extra: { nag: n.task, day: n.day, kind: n.kind },
    }))
    if (fresh.length) await L.schedule({ notifications: await withoutAlarmPrompt(L, fresh) })
    planned = next
    await clearAnswered(L, S)
  }).catch(e => { planned = null; console.warn('nag sync', e) })
  return running
}

// A question answered in one place leaves the notification shade too.
async function clearAnswered(L, S) {
  const { notifications: shown = [] } = await L.getDeliveredNotifications().catch(() => ({}))
  const cfg = cfgOf(S)
  const today = nagDay(cfg)
  const open = new Set(tasksOn(S, today).filter(t => !t.done && !t.skipped).map(t => t.id))
  const bySlot = new Map(buildSlots(S, today))
  const done = shown.filter(n => isNagId(n.id) && n.id !== TEST_ID && !open.has(bySlot.get(slotOf(n.id))))
  if (done.length) await L.removeDeliveredNotifications({ notifications: done })
}
const slotOf = id => Math.floor((id % 1000) / 10)
const buildSlots = (S, iso) => tasksOn(S, iso).map(t => [t.slot, t.id])

/** Whether notifications are allowed, and whether Android lets them ring on the minute. */
export async function nagPermissions() {
  if (!MOBILE) return { notifications: 'web', exact: true }
  try {
    const { L } = await ln()
    const notifications = (await L.checkPermissions()).display
    const exact = (await L.checkExactNotificationSetting().catch(() => ({ exact_alarm: 'granted' }))).exact_alarm === 'granted'
    return { notifications, exact }
  } catch { return { notifications: 'denied', exact: false } }
}
export async function askNotifications() {
  if (!MOBILE) return false
  const { L } = await ln()
  return (await L.requestPermissions()).display === 'granted'
}
export async function askExact() { if (MOBILE) { const { L } = await ln(); await L.changeExactNotificationSetting().catch(() => {}) } }

/** One nag, ten seconds from now, so you can lock the phone and see that it gets through. */
export async function testNag(level) {
  if (!MOBILE) return false
  const { L } = await ln()
  if ((await L.requestPermissions()).display !== 'granted') return false
  await prepare(L)
  const [title, body] = wordsFor({ kind: 'water', label: '' }, LEVELS[level]?.repeats > 1 ? 1 : 0, level)
  const n = { id: TEST_ID, title, body, channelId: CHANNEL, actionTypeId: 'nag-water', schedule: { at: new Date(Date.now() + 10000), allowWhileIdle: true }, extra: { nag: 'test', kind: 'test' } }
  await L.schedule({ notifications: await withoutAlarmPrompt(L, [n]) })
  return true
}

/* -------------------------------------------------------------------- a tapped notification -- */

/**
 * What a tapped notification or button does to the log. Pure but for `update`; returns where to go:
 * { path, say? }.
 */
export function applyTap({ kind, nag, day, action }, update, S) {
  const known = action !== 'tap'
  if (kind === 'test') return { path: '/nag', say: 'That’s how it will sound. Get used to it.' }
  if (kind === 'ghost' || !nag || !day) return { path: '/nag' }
  if (known && action === 'later') { update(s => notYet(s, day, nag)); return { path: '/nag', say: 'Fine. I’ll be back.' } }
  if (kind === 'water' && action === 'yes') {
    // Tapped twice, or already logged in the app: this glass counts once.
    if (!tasksOn(S, day).find(t => t.id === nag)?.done) update(s => addWater(s, day))
    return { path: '/nag', say: 'Good. One glass logged.' }
  }
  if (kind === 'meal') return { path: `/nag?meal=${nag.replace('meal-', '')}&day=${day}` }
  if (kind === 'ate' && ['all', 'some', 'none'].includes(action)) { update(s => answerAte(s, day, nag.replace('ate-', ''), action)); return { path: '/nag', say: ATE_SAY[action] } }
  if ((kind === 'move' || kind === 'sleep') && action === 'yes') { update(s => ack(s, day, nag, 'yes')); return { path: '/nag', say: kind === 'move' ? 'Nice. Noted.' : 'Good night. Phone down.' } }
  if (kind === 'workout' && action === 'go') return { path: '/workout' }
  return { path: '/nag' }
}
export const ATE_SAY = { all: 'Good. Fuel’s in.', some: 'Some is better than none.', none: 'Then have something else. You need fuel.' }

let deps = null
const waiting = []
const deliver = tap => { if (deps) { const st = deps.get(); const r = applyTap(tap, st.update, st.S); deps.go(r.path); if (r.say) deps.say(r.say) } else waiting.push(tap) }
/** Called first thing at start: the tap that opened the app goes to whichever listener is first. */
export function listenForTaps() {
  if (!MOBILE) return
  ln().then(({ L }) => L.addListener('localNotificationActionPerformed', e => {
    const x = e?.notification?.extra
    if (!isNagId(e?.notification?.id) || e.actionId === 'dismiss') return
    deliver({ kind: x?.kind, nag: x?.nag, day: x?.day, action: e.actionId })
  })).catch(() => {})
}

/** Runs the nagging for as long as the app is open: `get` the store, `go` to a path, `say` a toast. */
export function startNags(d, subscribe) {
  deps = d
  waiting.splice(0).forEach(deliver)
  let timer = null
  const S = () => d.get().S
  const soon = () => { clearTimeout(timer); timer = setTimeout(() => syncNags(S()), 700) }
  syncNags(S(), { full: true })
  onAppActive(() => syncNags(S(), { full: true }))
  const off = subscribe((st, prev) => {
    const a = st.S, b = prev.S
    if (a !== b && (a.nag !== b?.nag || a.workouts !== b?.workouts || a.routines !== b?.routines || a.week !== b?.week || a.dayPlan !== b?.dayPlan || a.activities !== b?.activities || a.dayNotes !== b?.dayNotes)) soon()
  })
  return () => { off(); clearTimeout(timer); deps = null }
}
