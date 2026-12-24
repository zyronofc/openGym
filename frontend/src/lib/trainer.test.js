import { describe, expect, it } from 'vitest'
import { readyAnswer } from './fitness-answers.js'
import { PUSHBACKS, aboutMe, answer, askOf, freshTalk, holdFinish, intentOf, isEcho, remark, sceneOf } from './trainer.js'

const A = (done = 3) => ({ name: 'Push Day', cur: 0, entries: [
  { id: 'bench', target: { reps: 8 }, sets: [0, 1, 2].map(i => ({ r: 8, w: 40, done: i < done })) },
  { id: 'dip', target: { reps: 10 }, sets: [0, 1, 2].map(i => ({ r: 10, w: 0, done: i < done - 3 })) },
] })
const scene = (done, o) => sceneOf(A(done), o)
const kind = s => intentOf(s)?.kind ?? null

describe('where the workout stands', () => {
  it('finds the next set, on the exercise shown first', () => {
    expect(scene(1)).toMatchObject({ total: 6, done: 1, left: 5, exLeft: 2, name: 'bench', next: { idx: 0, i: 1, no: 2, of: 3 } })
    expect(scene(1, { cur: 1 }).next.idx).toBe(1)
    expect(scene(6).next).toBe(null)
    expect(scene(1, { hurt: [0] })).toMatchObject({ left: 3, next: { idx: 1 } })
    expect(askOf(scene(1))).toBe('8 reps at 40 kilos')
    expect(sceneOf(null).next).toBe(null)
  })
})

describe('what it hears', () => {
  const say = {
    alarm: ['My chest hurts and I feel dizzy.', "I can't breathe", "I think I'm going to faint", 'My chest is tight'],
    pain: ['It hurts my shoulder.', 'My knee hurts', 'I think I pulled something', 'sharp pain in my back', "I'm done, my back hurts", "that's enough, my wrist is hurting", 'got a cramp'],
    quit: ["That's enough for now.", "It's enough for now", 'I want to stop.', "I can't do this anymore.", "I'm done for today", 'I give up', "Let's do it tomorrow", 'bas', 'I want to go home'],
    done: ["I'm done.", 'Done.', 'Finished', 'Set done', 'Okay done', 'I did it'],
    left: ['How many sets left?', "What's left?"], next: ["What's next?"], heavy: ['This is too heavy.'], skip: ['Skip this exercise.'],
    tired: ["I'm tired.", 'Give me one more minute.', 'I need a break'], more: ["Okay, I'm ready.", 'One more set', "Don't let me stop", 'not enough', "I'm not done yet"], hush: ['shut up'], water: ['I need water'],
  }
  for (const [k, list] of Object.entries(say)) for (const s of list) it(`${s} is ${k}`, () => expect(kind(s)).toBe(k))
  it('counts the reps it is told', () => { expect(intentOf('I did eight reps.')).toEqual({ kind: 'reps', n: 8 }); expect(intentOf('got 6')).toEqual({ kind: 'reps', n: 6 }); expect(intentOf('12 reps')).toEqual({ kind: 'reps', n: 12 }) })
  it('knows no pain from pain', () => { expect(kind('no pain no gain')).not.toBe('pain'); expect(kind("it doesn't hurt")).not.toBe('pain') })
  it('ignores what Whisper makes up from silence', () => { for (const s of ['', 'you', 'Thank you.', '[Music]', 'Thanks for watching!', '(silence)']) expect(intentOf(s)).toBe(null) })
  it('does not answer itself', () => { expect(isEcho('one more set clean form', 'I heard you. One more set, clean form, and then we talk.')).toBe(true); expect(isEcho('enough', 'Enough? Two sets to go.')).toBe(false) })
})

describe('"that is enough"', () => {
  for (const level of Object.keys(PUSHBACKS)) it(`${level}: argues ${PUSHBACKS[level]} times, then lets go`, () => {
    let talk = freshTalk()
    for (let i = 0; i < PUSHBACKS[level]; i++) { const r = answer({ kind: 'quit' }, scene(1), talk, level); expect(r.action).toBe('rest'); expect(r.say).toBeTruthy(); talk = r.talk }
    expect(answer({ kind: 'quit' }, scene(1), talk, level).action).toBe('finish')
  })
  it('keeps its word when the one extra set was done', () => {
    let t = answer({ kind: 'quit' }, scene(1), answer({ kind: 'quit' }, scene(1), freshTalk(), 'savage').talk, 'savage').talk
    const r = remark('set', scene(2), t)
    expect(r.talk.held).toBe(true); expect(r.say).toContain('You kept the deal')
    expect(answer({ kind: 'quit' }, scene(2), r.talk, 'savage').action).toBe('finish')
    expect(holdFinish(scene(2), r.talk, 'savage')).toBe(null)
  })
  it('Finish is held while sets are open, never when all are done or nothing was', () => {
    expect(holdFinish(scene(2), freshTalk(), 'annoying').say).toBeTruthy()
    expect(holdFinish(scene(6), freshTalk(), 'savage')).toBe(null)
    expect(holdFinish(scene(0), freshTalk(), 'savage')).toBe(null)
  })
})

describe('pain', () => {
  for (const level of Object.keys(PUSHBACKS)) it(`${level}: never pushes, and quitting after it is granted at once`, () => {
    const r = answer({ kind: 'pain' }, scene(1), freshTalk(), level)
    expect(r.say).toMatch(/^Stop/); expect(r.action).toBe('hurt'); expect(r.offer).toBe('finish'); expect(r.talk.hurt).toEqual([0])
    expect(answer({ kind: 'quit' }, scene(1, { hurt: r.talk.hurt }), r.talk, level).action).toBe('finish')
    expect(holdFinish(scene(1), r.talk, level)).toBe(null)
  })
  it('warning signs end it: nothing is said to push afterwards', () => {
    const r = answer({ kind: 'alarm' }, scene(1), freshTalk(), 'savage')
    expect(r.action).toBe('pause'); expect(r.say).toMatch(/emergency/)
    for (const e of ['rest', 'idle', 'set']) expect(remark(e, scene(1), r.talk, { level: 'savage' }).say).toBe('')
  })
})
it('says something clean at every turn', () => {
  for (const done of [0, 1, 3, 5, 6]) for (const k of ['quit', 'tired', 'more', 'next', 'left', 'heavy', 'light', 'skip', 'water', 'thanks', 'chat', 'pain', 'alarm', 'hush']) for (let n = 0; n < 3; n++) expect(answer({ kind: k }, scene(done), { ...freshTalk(), n }, 'savage').say).not.toMatch(/undefined|null|NaN|^$/)
  for (const e of ['start', 'set', 'rest', 'idle']) expect(remark(e, scene(2), freshTalk(), { short: 2, sec: 90 }).say).not.toMatch(/undefined|null|NaN|^$/)
})

describe('fitness questions', () => {
  for (const s of ['How much protein do I need?', 'how long should I rest between sets', 'Should I train every day?', 'What should I eat after a workout?', 'How many calories are in an egg?', 'Is it okay to drink water during sets?', 'Why am I always tired after leg day?', 'How do I do a squat properly?'])
    it(`${s} is a question`, () => expect(kind(s)).toBe('ask'))
  it('asking to stop is still quitting, and pain is still pain', () => {
    expect(kind('Can I stop now please?')).toBe('quit'); expect(kind('Why does my knee hurt when I squat?')).toBe('pain'); expect(kind('How many sets are left?')).toBe('left')
  })
  it('answers without any AI, and goes back to work', () => {
    const r = answer(intentOf('How much protein do I need?'), scene(1), freshTalk())
    expect(r.say).toMatch(/1\.4 to 2 grams/); expect(r.say).toMatch(/next set\.$/)
    expect(answer(intentOf('What do you think about the moon landing?'), scene(1), freshTalk()).say).toMatch(/Connect an AI/)
  })
  it('leaves medicine to doctors and refuses steroids', () => {
    expect(readyAnswer('can I train with high blood pressure?')).toMatch(/doctor/); expect(readyAnswer('which steroids are best?')).toMatch(/^No/)
  })
  it('tells an AI no more than it needs', () => {
    const me = aboutMe({ user: 'x', bodyweight: [{ d: '2026-01-01', w: 70 }], unit: 'kg', workouts: [{ note: 'secret' }], routines: [{ name: 'Push', note: 'private' }], nag: { cfg: { goal: 'muscle' } } })
    expect(me).toEqual({ goal: 'build muscle', bodyWeight: '70 kg', workoutsLogged: 1, routines: ['Push'] })
  })
})
