// What a meal had in it. Stored on the meal's log (S.nag.days[iso].meals[id].food):
//   { by: 'ai' | 'list' | 'me', items: [{ name, portion, kcal, protein, carbs, fat, fiber, sugar?, sodium? }], sure?, note? }
// Always estimates, and always editable. There is a protein goal and no calorie limit on purpose:
// this app nags people to eat.
import { create } from 'zustand'
import { useStore } from '../store/useStore.js'
import { cfgOf, dayOf, draftDay } from './nag.js'
import { foodsIn } from './foods.js'
import { mealPhotoBase64 } from './nag-photos.js'

export const FIELDS = [['kcal', 'Calories', 'kcal'], ['protein', 'Protein', 'g'], ['carbs', 'Carbs', 'g'], ['fat', 'Fat', 'g'], ['fiber', 'Fibre', 'g'], ['sugar', 'Sugar', 'g'], ['sodium', 'Sodium', 'mg']]
const MAX = { kcal: 5000, protein: 400, carbs: 800, fat: 400, fiber: 200, sugar: 600, sodium: 20000 }
const num = (v, k) => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? Math.min(MAX[k], k === 'kcal' || k === 'sodium' ? Math.round(n) : Math.round(n * 10) / 10) : null }
const str = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n)

/** An answer from outside made safe: only known fields, sane numbers, at most 15 foods. */
export function cleanItems(items) {
  return (Array.isArray(items) ? items : []).slice(0, 15).map(x => {
    const o = { name: str(x?.name, 60), portion: str(x?.portion, 60) }
    for (const [k] of FIELDS) { const n = num(x?.[k], k); if (n != null) o[k] = n }
    return o
  }).filter(o => o.name && o.kcal != null)
}
/** Sums over items; a field nobody gave is left out. Half of it eaten counts half, none nothing. */
export function totalOf(items, ate) {
  const part = ate === 'none' ? 0 : ate === 'some' ? 0.5 : 1
  const out = {}
  for (const [k] of FIELDS) { const v = (items || []).filter(i => i[k] != null); if (v.length) out[k] = num(v.reduce((n, i) => n + i[k], 0) * part, k) }
  return out
}
export function dayFood(S, iso) {
  const logs = Object.values(dayOf(S, iso).meals).filter(m => m && !m.skipped)
  const known = logs.filter(m => m.food?.items?.length)
  const t = {}
  for (const m of known) for (const [k, v] of Object.entries(totalOf(m.food.items, m.ate))) t[k] = num((t[k] || 0) + v, k)
  return { total: t, known: known.length, open: logs.length - known.length }
}
/** Protein a day in grams from the last weigh-in and the goal; null without a weight. */
export function proteinGoal(S) {
  const cfg = cfgOf(S)
  if (cfg?.protein > 0) return Math.min(300, Math.round(cfg.protein))
  const w = Number([...(S.bodyweight || [])].sort((a, b) => (a.d < b.d ? 1 : -1))[0]?.w)
  if (!(w > 0)) return null
  const kg = Math.min(130, S.unit === 'lb' ? w * 0.4536 : w)
  return Math.round(kg * (cfg?.goal === 'fit' ? 1.4 : 1.6) / 5) * 5
}
/** What it says about a meal it has just counted. */
export function foodLine(S, iso, total) {
  const goal = proteinGoal(S), had = dayFood(S, iso).total.protein || 0
  const head = `About ${total.kcal} kcal, ${total.protein ?? 0} g protein.`
  if (!goal) return head + ' Weigh in once and I’ll set you a protein goal.'
  return head + (had >= goal ? ' Protein goal reached. I’m impressed.' : ` ${Math.round(goal - had)} g of protein to go today.`)
}

/** { '<iso>/<meal>': 'busy' | '<what went wrong>' }: never stored, a restart simply asks again. */
export const useFoodJobs = create(() => ({}))
const jobKey = (iso, meal) => iso + '/' + meal
const setJob = (iso, meal, v) => useFoodJobs.setState(s => { const n = { ...s }; if (v) n[jobKey(iso, meal)] = v; else delete n[jobKey(iso, meal)]; return n }, true)

export function putFood(iso, meal, food) {
  useStore.getState().update(s => { const d = draftDay(s, iso); if (d.meals[meal]) d.meals = { ...d.meals, [meal]: { ...d.meals[meal], food } } })
}
/**
 * Counts a logged meal: the connected AI for a photo or words, else the built-in list for words.
 * Resolves with the food, or null when nothing could count it (the reason is in useFoodJobs).
 */
export async function countMeal(iso, meal) {
  const log = () => dayOf(useStore.getState().S, iso).meals[meal]
  const was = log()
  if (!was || was.skipped) return null
  setJob(iso, meal, 'busy')
  try {
    const { aiSetup, readFood } = await import('./nag-ai.js')
    const list = was.what ? foodsIn(was.what) : { items: [], unknown: [] }
    let food = null
    if (await aiSetup()) {
      try {
        const image = was.photo ? await mealPhotoBase64(was.photo) : null
        if (!image && !was.what) throw new Error('The picture could not be opened.')
        const r = await readFood({ image, text: was.what })
        const items = cleanItems(r.items)
        if (!items.length) throw new Error('I can’t see any food in that.')
        food = { by: 'ai', items, sure: ['high', 'medium', 'low'].includes(r.sure) ? r.sure : 'medium', ...(str(r.note, 200) ? { note: str(r.note, 200) } : {}) }
      } catch (e) { if (!list.items.length) throw e }
    }
    if (!food && list.items.length) food = { by: 'list', items: cleanItems(list.items), sure: 'medium', ...(list.unknown.length ? { note: 'Not counted: ' + str(list.unknown.join(', '), 150) } : {}) }
    // The meal was replaced or deleted while this was being counted.
    if (log()?.at !== was.at) { setJob(iso, meal, null); return null }
    if (!food) { setJob(iso, meal, was.what ? 'I don’t know that food. Type it in simpler words, or enter the numbers.' : 'none'); return null }
    putFood(iso, meal, food)
    setJob(iso, meal, null)
    return food
  } catch (e) {
    if (e?.busy) again.set(jobKey(iso, meal), was.at)
    setJob(iso, meal, String(e?.message || e) + (e?.busy ? ' I’ll try again by myself while the app is open.' : ''))
    return null
  }
}

// Pictures the AI was too busy for, or that the app was closed on: counted later without asking.
const again = new Map(), tries = new Map()
export async function countWaiting(isos, count = countMeal) {
  const { aiSetup } = await import('./nag-ai.js')
  if (!await aiSetup()) return
  for (const iso of isos) for (const [meal, m] of Object.entries(dayOf(useStore.getState().S, iso).meals)) {
    const k = jobKey(iso, meal), job = useFoodJobs.getState()[k], id = k + m?.at
    if (!m || m.skipped || m.food || !m.photo || (job && again.get(k) !== m.at) || job === 'busy' || (tries.get(id) || 0) >= 8) continue
    tries.set(id, (tries.get(id) || 0) + 1)
    again.delete(k)
    if (!await count(iso, meal)) return      // still busy: the next one waits for the next round
  }
}
