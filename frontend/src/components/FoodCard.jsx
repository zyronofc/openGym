// What a meal had in it (lib/nag-food.js): the numbers on a meal, the editor behind them, and the
// day's total. Estimates throughout, and every number can be corrected.
import { useState } from 'react'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { dayOf, draftDay } from '../lib/nag.js'
import { FIELDS, cleanItems, countMeal, dayFood, foodLine, proteinGoal, putFood, totalOf, useFoodJobs } from '../lib/nag-food.js'
import { Button, TextField } from './ui.jsx'

const S = () => useStore.getState().S
const MACROS = [['protein', 'Protein'], ['carbs', 'Carbs'], ['fat', 'Fat'], ['fiber', 'Fibre']]

/** Counts a meal and says what it found. */
export async function countAndSay(iso, meal) {
  const food = await countMeal(iso, meal)
  if (food) useUI.getState().toast(foodLine(S(), iso, totalOf(food.items)))
  return food
}

export function Macros({ total }) {
  return <div className="nag-macros">{MACROS.filter(([k]) => total[k] != null).map(([k, label]) => <span key={k}><b>{total[k]} g</b>{label}</span>)}</div>
}

const nav = path => { useUI.getState().closeAll(); window.location.hash = '#' + path }
/** On an open meal: the count, what is being done about it, or how to get one. */
export function MealFood({ iso, meal }) {
  const log = useStore(s => dayOf(s.S, iso).meals[meal])
  const job = useFoodJobs(s => s[iso + '/' + meal])
  const [words, setWords] = useState('')
  if (!log || log.skipped) return null
  const total = log.food ? totalOf(log.food.items) : null
  const describe = () => {
    const what = words.trim()
    if (!what) return
    useStore.getState().update(s => { const d = draftDay(s, iso); d.meals = { ...d.meals, [meal]: { ...d.meals[meal], what } } })
    setWords('')
    countAndSay(iso, meal)
  }
  if (job === 'busy') return <p className="muted" role="status">Counting what’s on the plate</p>
  return <div className="nag-food">
    {total && <>
      <div className="nag-kcal">{total.kcal} kcal</div>
      <Macros total={total} />
      <ul className="nag-items">{log.food.items.map((i, k) => <li key={k}><span>{i.name}<small>{i.portion}</small></span><b>{i.kcal}</b></li>)}</ul>
      <p className="small muted">{[log.food.by === 'me' ? 'Your own numbers.' : log.food.sure === 'low' ? 'A rough guess. Check the portions.' : 'An estimate. Fix a portion if it looks wrong.', total.sugar != null && `Sugar ${total.sugar} g.`, total.sodium != null && `Sodium ${total.sodium} mg.`, log.food.note].filter(Boolean).join(' ')}</p>
      <Button size="sm" icon="pencil" onClick={() => editFood(iso, meal)}>Fix the numbers</Button>
    </>}
    {!total && <>
      {job && job !== 'none' && <p className="small" role="alert">{job}</p>}
      <p className="small muted">{job === 'none' ? 'Tell me what it is and I’ll count it. To count from the picture, connect an AI.' : 'Not counted yet.'}</p>
      <TextField value={words} onChange={e => setWords(e.target.value)} placeholder="2 roti, dal, curd" aria-label="What is in this meal" />
      <div className="nag-btns">
        <Button variant="primary" disabled={!words.trim()} onClick={describe}>Count it</Button>
        {job === 'none' ? <Button onClick={() => nav('/nag/setup')}>Connect AI</Button> : <Button onClick={() => countAndSay(iso, meal)}>Try again</Button>}
      </div>
      <Button variant="ghost" className="dim" onClick={() => editFood(iso, meal)}>Enter the numbers myself</Button>
    </>}
  </div>
}

function FoodEditor({ iso, meal, close }) {
  const log = dayOf(S(), iso).meals[meal]
  const [items, setItems] = useState(() => (log?.food?.items || [{ name: log?.what || 'Meal', portion: '', kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }]).map(x => ({ ...x })))
  const set = (k, p) => setItems(l => l.map((x, i) => (i === k ? { ...x, ...p } : x)))
  const scale = (k, f) => set(k, Object.fromEntries(FIELDS.filter(([n]) => items[k][n] != null).map(([n]) => [n, n === 'kcal' || n === 'sodium' ? Math.round(items[k][n] * f) : Math.round(items[k][n] * f * 10) / 10])))
  const save = () => { const clean = cleanItems(items); if (clean.length) putFood(iso, meal, { ...(log?.food || {}), by: 'me', items: clean, note: '' }); else useStore.getState().update(s => { const d = draftDay(s, iso); const { food: _, ...m } = d.meals[meal]; d.meals = { ...d.meals, [meal]: m } }); close() }
  return <div className="nag-edit">
    <h3>Fix the numbers</h3>
    {items.map((x, k) => <fieldset key={k}>
      <div className="nag-edit-h"><TextField value={x.name} aria-label="Food" onChange={e => set(k, { name: e.target.value })} /><button type="button" className="lk" onClick={() => setItems(l => l.filter((_, i) => i !== k))}>Remove</button></div>
      {x.portion && <div className="small muted">{x.portion}</div>}
      <div className="nag-edit-s">{[[0.5, 'Half'], [0.75, 'Less'], [1.25, 'More'], [2, 'Double']].map(([f, l]) => <button key={l} type="button" onClick={() => scale(k, f)}>{l}</button>)}</div>
      <div className="nag-edit-n">{FIELDS.slice(0, 5).map(([n, label, unit]) => <label key={n}><span>{label}, {unit}</span><input type="number" inputMode="decimal" min="0" value={x[n] ?? ''} onChange={e => set(k, { [n]: e.target.value === '' ? undefined : Number(e.target.value) })} /></label>)}</div>
    </fieldset>)}
    <div className="nag-btns"><Button onClick={() => setItems(l => [...l, { name: '', portion: '', kcal: 0 }])}>Add a food</Button><Button variant="primary" onClick={save}>Save</Button></div>
  </div>
}
export const editFood = (iso, meal) => useUI.getState().openSheet(close => <FoodEditor iso={iso} meal={meal} close={close} />)

/** The day so far. */
export function DayFood({ iso }) {
  const st = useStore(s => s.S)
  const d = dayFood(st, iso)
  if (!d.known) return null
  const goal = proteinGoal(st)
  const p = d.total.protein || 0
  return <div className="card">
    <div className="nag-line"><span className="nag-line-t">Eaten</span><span className="muted">about {d.total.kcal} kcal</span></div>
    <Macros total={d.total} />
    {goal && <><div className="nag-line" style={{ marginTop: 14 }}><span className="small">Protein goal</span><span className="small muted">{Math.round(p)} of {goal} g</span></div>
      <div className="nag-bar" style={{ marginTop: 6 }}><span style={{ width: Math.min(100, (p / goal) * 100) + '%' }} /></div></>}
    {d.open > 0 && <p className="small muted" style={{ marginTop: 10 }}>{d.open === 1 ? 'One meal is' : `${d.open} meals are`} not counted yet.</p>}
  </div>
}
