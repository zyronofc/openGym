// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { FOODS, foodsIn } from './foods.js'
import { cleanItems, dayFood, proteinGoal, totalOf } from './nag-food.js'
import { askJson, askTrainer, forgetModels, jsonIn, standIns, requestFor } from './nag-ai.js'
import { DEFAULT_CFG } from './nag.js'

describe('typed meals', () => {
  it('counts 2 roti, dal and curd', () => {
    const { items, unknown } = foodsIn('2 roti, dal and curd')
    expect(items.map(i => i.name)).toEqual(['Roti', 'Dal', 'Curd']); expect(unknown).toEqual([])
    expect(totalOf(items)).toMatchObject({ kcal: 220 + 180 + 125, protein: 24 })
  })
  it('takes grams, longer names first, and says what it does not know', () => {
    expect(foodsIn('200g chicken breast').items[0]).toMatchObject({ kcal: 330, protein: 62 })
    expect(foodsIn('butter chicken').items[0].kcal).toBe(370)
    expect(foodsIn('3 eggs with toast').items.map(i => i.kcal)).toEqual([225, 80])
    expect(foodsIn('zxcv stew, banana')).toMatchObject({ unknown: ['zxcv stew'], items: [{ name: 'Banana' }] })
  })
  it('has energy that fits its macros', () => { for (const f of FOODS) { const e = f.protein * 4 + f.carbs * 4 + f.fat * 9; expect(Math.abs(e - f.kcal), f.names[0]).toBeLessThan(Math.max(22, f.kcal * 0.2)) } })
})
describe('numbers from outside', () => {
  it('drops junk and clamps nonsense', () => {
    expect(cleanItems([{ name: 'Rice', kcal: '205', protein: -4, carbs: 1e9, evil: 1 }, { kcal: 5 }, null, { name: 'x', kcal: 'abc' }])).toEqual([{ name: 'Rice', portion: '', kcal: 205, carbs: 800 }])
    expect(cleanItems('no')).toEqual([])
  })
  it('counts what was eaten', () => {
    const items = [{ name: 'a', kcal: 400, protein: 20 }]
    expect(totalOf(items, 'some')).toEqual({ kcal: 200, protein: 10 }); expect(totalOf(items, 'none').kcal).toBe(0)
    const S = { nag: { cfg: DEFAULT_CFG, days: { d: { meals: { lunch: { at: 1, ate: 'some', food: { items } }, dinner: { at: 2 } } } } }, unit: 'kg', bodyweight: [{ d: '2026-01-01', w: 70 }] }
    expect(dayFood(S, 'd')).toEqual({ total: { kcal: 200, protein: 10 }, known: 1, open: 1 })
    expect(proteinGoal(S)).toBe(100); expect(proteinGoal({ ...S, bodyweight: [] })).toBe(null)
  })
})
describe('the AI request', () => {
  const q = { system: 's', prompt: 'p', image: 'QUJD' }
  it('carries the picture in each provider’s own way, and the key only in a header', () => {
    const g = requestFor({ provider: 'gemini', model: 'm' }, 'KEY', q)
    expect(g.url).toBe('https://generativelanguage.googleapis.com/v1beta/models/m:generateContent'); expect(g.body.contents[0].parts[0].inlineData.data).toBe('QUJD')
    expect(requestFor({ provider: 'anthropic', model: 'm' }, 'KEY', q).body.messages[0].content[0].source.data).toBe('QUJD')
    const o = requestFor({ provider: 'openrouter', model: 'm' }, 'KEY', q)
    expect(o.url).toBe('https://openrouter.ai/api/v1/chat/completions'); expect(o.body.messages[1].content[0].image_url.url).toBe('data:image/jpeg;base64,QUJD')
    for (const p of ['gemini', 'anthropic', 'openai', 'openrouter']) { const r = requestFor({ provider: p, model: 'm' }, 'KEY', q); expect(r.url + JSON.stringify(r.body)).not.toContain('KEY'); expect(JSON.stringify(r.headers)).toContain('KEY') }
  })
  it('reads fenced JSON and explains a refusal', async () => {
    expect(jsonIn('```json\n{"a":1}\n```')).toEqual({ a: 1 }); expect(jsonIn('sorry')).toBe(null)
    const ai = { provider: 'gemini', model: 'm' }
    await expect(askJson(q, { ai, key: 'k', wait: async () => {}, fetcher: async () => ({ ok: false, status: 429, json: async () => null }) })).rejects.toThrow('limit')
    expect(await askJson(q, { ai, key: 'k', fetcher: async () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ thought: true, text: 'hm' }, { text: '{"food":true}' }] } }] }) }) })).toEqual({ food: true })
  })
  it('answers a question, and throws rather than show an empty one', async () => {
    const reply = t => ({ ai: { provider: 'gemini', model: 'm' }, key: 'k', fetcher: async (u, i) => { reply.sent = JSON.parse(i.body); return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: t }] } }] }) } } })
    expect(await askTrainer('How much protein?', { goal: 'build muscle' }, [], { words: 55, ...reply('{"say":"About 110 grams."}') })).toBe('About 110 grams.')
    expect(reply.sent.systemInstruction.parts[0].text).toContain('At most 55 words')
    await expect(askTrainer('x', {}, [], reply('{}'))).rejects.toThrow()
  })
})

describe('an overloaded model', () => {
  const LIST = ['gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-image-preview', 'gemini-3-pro', 'gemini-embedding-2']
  const ok = d => ({ ok: true, status: 200, json: async () => d }), bad = (status, d = {}) => ({ ok: false, status, json: async () => d })
  const net = answer => { const calls = []; return { calls, fetcher: async (u, i) => { if (i.method === 'GET') return ok({ models: LIST.map(n => ({ name: 'models/' + n })) }); const m = /models\/(.+):/.exec(u)[1]; calls.push(m); return answer(m, calls.length) } } }
  const good = ok({ candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }] })
  const o = { ai: { provider: 'gemini', model: 'gemini-3.8-flash' }, key: 'k', wait: async () => {} }
  it('picks everyday text models only', () => expect(standIns(LIST, 'gemini-3.8-flash')).toEqual(['gemini-3.5-flash-lite', 'gemini-3.5-flash']))
  it('503: moves to the next model, and starts there the next time', async () => {
    forgetModels()
    const n = net(m => (m === 'gemini-3.8-flash' ? bad(503) : good))
    expect(await askJson({}, { ...o, ...n })).toEqual({ ok: true }); expect(n.calls).toEqual(['gemini-3.8-flash', 'gemini-3.5-flash-lite'])
    await askJson({}, { ...o, ...n }); expect(n.calls.at(-1)).toBe('gemini-3.5-flash-lite'); expect(n.calls).toHaveLength(3)
  })
  it('all of them busy: goes round again, then says whose fault it is', async () => {
    forgetModels()
    const n = net((m, k) => (k > 4 ? good : bad(503))); expect(await askJson({}, { ...o, ...n })).toEqual({ ok: true })
    forgetModels()
    const e = await askJson({}, { ...o, ...net(() => bad(503)) }).catch(x => x); expect(e.busy).toBe(true); expect(e.message).toMatch(/overloaded.*key is fine/)
  })
  it('a refused key is not retried', async () => {
    forgetModels()
    const n = net(() => bad(400, { error: { message: 'API key not valid.' } })); const e = await askJson({}, { ...o, ...n }).catch(x => x)
    expect(e.message).toMatch(/key was refused/); expect(e.busy).toBe(false); expect(n.calls).toHaveLength(1)
  })
})
