import { describe, expect, it } from 'vitest'
import { DEFAULT_CFG, NAG_MAX, LEVELS, addWater, ack, answerAte, buildNagNotifications, cfgOf, currentQuestion, dayOf, logMeal, nagDay, notYet, scoreOf, skipMeal, tasksFor, undoWater, wordsFor, isNagId, MIN } from './nag.js'
import { applyTap, tasksOn } from './nag-phone.js'

const D = '2026-12-24'
const T = (h, m = 0, d = D) => new Date(`${d}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`).getTime()
const mk = (cfg = {}) => ({ nag: { cfg: { ...DEFAULT_CFG, ...cfg } }, workouts: [], routines: [] })
const get = (S, id, c) => tasksFor(S, D, c).find(t => t.id === id)

describe('the questions', () => {
  it('has none before it is set up, and survives rubbish settings', () => {
    expect(cfgOf({})).toBe(null)
    expect(tasksFor({}, D)).toEqual([])
    const c = cfgOf({ nag: { cfg: { level: 'x', wake: '99:99', meals: 'no', water: { target: 999 } } } })
    expect([c.level, c.wake, c.meals.length, c.water.target]).toEqual(['annoying', '07:00', 4, 14])
  })
  it('asks for one glass at a time and never piles them up', () => {
    const S = mk()
    const w = tasksFor(S, D).filter(t => t.kind === 'water')
    expect(w).toHaveLength(8)
    for (let ms = T(7); ms < T(23); ms += 7 * MIN) expect(w.filter(t => t.at <= ms && ms < t.until).length).toBeLessThanOrEqual(1)
    addWater(S, D, T(8))
    expect(get(S, 'water0').done).toBe(true)
    expect(get(S, 'water1').done).toBe(false)
    undoWater(S, D)
    expect(get(S, 'water0').done).toBe(false)
  })
  it('a glass answers the question it was drunk during, whatever was missed before', () => {
    const S = mk()
    const w = () => tasksFor(S, D).filter(t => t.kind === 'water')
    const fourth = w()[3]
    addWater(S, D, fourth.at + 5 * MIN)
    expect(w().map(t => t.done)).toEqual([false, false, false, true, false, false, false, false])
    addWater(S, D, fourth.at + 6 * MIN)
    expect(w()[4].done).toBe(true)
  })
  it('does not blame anyone for the hours before it was set up', () => {
    const S = mk({ since: T(20, 40) })
    const ids = tasksFor(S, D).map(t => t.id)
    expect(ids).toContain('meal-dinner'); expect(ids).not.toContain('meal-lunch'); expect(ids).not.toContain('water0')
    expect(tasksFor(S, '2026-12-25').length).toBeGreaterThan(10)
  })
  it('a meal picture brings "Did you eat that?" twenty minutes later', () => {
    const S = mk({ water: { on: false } })
    expect(currentQuestion(tasksFor(S, D), S, D, T(13, 5)).id).toBe('meal-lunch')
    logMeal(S, D, 'lunch', { photo: 'p1' }, T(13, 10))
    expect(currentQuestion(tasksFor(S, D), S, D, T(13, 20))?.id).not.toBe('ate-lunch')
    expect(currentQuestion(tasksFor(S, D), S, D, T(13, 31)).id).toBe('ate-lunch')
    answerAte(S, D, 'lunch', 'all', T(13, 32))
    expect(currentQuestion(tasksFor(S, D), S, D, T(13, 35))).toBe(null)
    expect(dayOf(S, D).meals.lunch).toMatchObject({ photo: 'p1', ate: 'all' })
  })
  it('leaves a planned rest day and a done workout alone', () => {
    const S = mk()
    expect(get(S, 'workout', { plan: () => false })).toBe(undefined)
    expect(get(S, 'workout', { plan: () => 'Leg Day' }).label).toBe('Leg Day')
    expect(get(S, 'workout', { trained: () => true }).done).toBe(true)
  })
  it('"Not yet" holds a question back, then it returns', () => {
    const S = mk({ water: { on: false } })
    notYet(S, D, 'meal-lunch', T(13, 5))
    expect(currentQuestion(tasksFor(S, D), S, D, T(13, 10))).toBe(null)
    expect(currentQuestion(tasksFor(S, D), S, D, T(13, 16)).id).toBe('meal-lunch')
    expect(dayOf(S, D).excuses).toBe(1)
  })
  it('a bedtime after midnight keeps the small hours in the day before', () => {
    const c = cfgOf(mk({ wake: '09:00', bed: '01:30' }))
    expect(nagDay(c, T(0, 45, '2026-12-25'))).toBe(D)
    expect(nagDay(c, T(2, 0, '2026-12-25'))).toBe('2026-12-25')
    expect(nagDay(cfgOf(mk()), T(0, 45, '2026-12-25'))).toBe('2026-12-25')
  })
  it('scores what was due', () => {
    const S = mk({ meals: DEFAULT_CFG.meals.map(m => ({ ...m, on: m.id === 'lunch' })), water: { on: false }, move: { on: false } })
    expect(scoreOf(tasksFor(S, D), T(8))).toBe(null)
    expect(scoreOf(tasksFor(S, D), T(14))).toBe(0)
    logMeal(S, D, 'lunch', { what: 'dal' }, T(14))
    expect(scoreOf(tasksFor(S, D), T(14, 1))).toBe(100)
    expect(scoreOf(tasksFor(S, D), Infinity)).toBe(50)
  })
})

describe('the notifications', () => {
  for (const level of Object.keys(LEVELS)) it(`${level}: unique ids, in the future, awake hours, within Android's limit`, () => {
    const now = T(6)
    const n = buildNagNotifications(mk({ level, water: { on: true, target: 14 } }), now)
    expect(n.length).toBeGreaterThan(50)
    expect(n.length).toBeLessThanOrEqual(NAG_MAX)
    expect(new Set(n.map(x => x.id)).size).toBe(n.length)
    for (const x of n) {
      expect(x.at).toBeGreaterThan(now)
      expect(isNagId(x.id)).toBe(true)
      expect(x.id).toBeLessThan(2 ** 31)
      expect(x.title + x.body).not.toMatch(/[{}]|undefined|null/)
      const h = new Date(x.at).getHours()
      expect(h >= 7).toBe(true)
    }
  })
  it('stops for a question once it is answered, and only for that one', () => {
    const S = mk()
    const of = id => buildNagNotifications(S, T(12)).filter(n => n.day === D && n.task === id).length
    expect(of('meal-lunch')).toBe(4)
    skipMeal(S, D, 'lunch', T(12, 30))
    expect(of('meal-lunch')).toBe(0)
    expect(of('meal-dinner')).toBe(4)
  })
  it('a snooze moves the follow-ups, even the last one', () => {
    const S = mk({ water: { on: false } })
    notYet(S, D, 'meal-lunch', T(13, 50))
    const n = buildNagNotifications(S, T(13, 50)).filter(x => x.day === D && x.task === 'meal-lunch')
    expect(n.map(x => x.at)).toEqual([T(14)])
  })
  it('is silent while paused, switched off or excused', () => {
    expect(buildNagNotifications(mk({ on: false }), T(6))).toEqual([])
    const until = T(9, 0, '2026-12-26')
    expect(buildNagNotifications(mk({ pausedUntil: until }), T(6)).every(n => n.at > until)).toBe(true)
    expect(buildNagNotifications(mk(), T(6), { excused: iso => iso === D }).some(n => n.day === D)).toBe(false)
  })
  it('gets more annoyed with every follow-up', () => {
    const t = { kind: 'meal', label: 'Lunch' }
    expect(new Set([0, 1, 2, 3, 4, 5, 6].map(k => wordsFor(t, k, 'savage')[0])).size).toBe(7)
    expect(wordsFor({ kind: 'ate', label: 'Finished lunch?' }, 0, 'annoying')[1]).toContain('the lunch picture')
  })
})

describe('a tapped notification', () => {
  const run = (S, tap) => applyTap({ day: D, ...tap }, fn => fn(S), S)
  it('logs a glass once however often it is tapped', () => {
    const S = mk()
    const now = Date.now
    Date.now = () => T(8)
    try { run(S, { kind: 'water', nag: 'water0', action: 'yes' }); run(S, { kind: 'water', nag: 'water0', action: 'yes' }) } finally { Date.now = now }
    expect(dayOf(S, D).water).toHaveLength(1)
  })
  it('opens the camera sheet for a meal and takes the other answers', () => {
    const S = mk()
    expect(run(S, { kind: 'meal', nag: 'meal-lunch', action: 'photo' }).path).toBe(`/nag?meal=lunch&day=${D}`)
    run(S, { kind: 'move', nag: 'move0', action: 'yes' })
    expect(tasksOn(S, D).find(t => t.id === 'move0').done).toBe(true)
    run(S, { kind: 'workout', nag: 'workout', action: 'later' })
    expect(dayOf(S, D).excuses).toBe(1)
    ack(S, D, 'workout', 'no'); expect(tasksOn(S, D).find(t => t.id === 'workout').skipped).toBe(true)
  })
})
