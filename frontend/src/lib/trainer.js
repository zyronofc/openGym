// The strict trainer in a running workout: what it hears, and what it says back. Pure; the voice
// is lib/ear.js, the screen components/Trainer.jsx.
//
// It argues with excuses. It never argues with pain: that ends the pushing for the exercise at
// once, whatever the level, and the warning signs of something serious end the workout. And "enough"
// said often enough is enough (PUSHBACKS).
import { modeOf } from './history.ts'
import { isQuestion, readyAnswer, NO_AI } from './fitness-answers.js'
import { isWarmupRow } from './workout-model.ts'

export const PUSHBACKS = { gentle: 1, annoying: 2, savage: 3 }
export const TRAINER_DEFAULT = { on: true, voice: true, listen: 'after', speed: 1 }
export const trainerOf = S => ({ ...TRAINER_DEFAULT, ...(S?.nag?.cfg?.trainer || {}) })
export const freshTalk = () => ({ quits: 0, tired: 0, hurt: [], stop: false, deal: null, held: false, n: 0 })

/* ------------------------------------------------------------------------- the workout now -- */

/**
 * Where the workout stands: { name, workout, done, total, left, exLeft, next } with next
 * { idx, i, no, of, reps, w, sec, mode, warmup, sides }, or null when every set is done.
 * `cur` is the exercise on screen, `hurt` the entry indexes that are off limits.
 */
export function sceneOf(A, { cur = 0, nameOf = id => id, unit = 'kg', hurt = [] } = {}) {
  const entries = Array.isArray(A?.entries) ? A.entries : []
  const rowsLeft = e => (e?.sets || []).filter(s => !s.done).length
  const all = entries.flatMap(e => e?.sets || [])
  const order = [cur, ...entries.keys()].filter((x, k, l) => l.indexOf(x) === k && !hurt.includes(x))
  // The one on screen first, then the ones after it, then what was passed over.
  const idx = order.find(x => x >= cur && rowsLeft(entries[x])) ?? order.find(x => rowsLeft(entries[x]))
  const open = entries.filter((e, k) => !hurt.includes(k))
  const scene = {
    workout: A?.name || 'Workout', unit, total: all.length, done: all.filter(s => s.done).length,
    left: open.reduce((n, e) => n + rowsLeft(e), 0), exLeft: open.filter(rowsLeft).length, next: null, name: null,
  }
  if (idx == null) return scene
  const e = entries[idx]
  const i = e.sets.findIndex(s => !s.done)
  const s = e.sets[i]
  const mode = modeOf(e.target || {})
  scene.name = nameOf(e.id)
  scene.next = {
    idx, i, no: i + 1, of: e.sets.length, mode, warmup: isWarmupRow(s), sides: !!s.sides,
    reps: Number(s.r) || Number(e.target?.reps) || 0, w: Number(s.w) || 0, sec: Number(s.sec) || Number(e.target?.sec) || 0,
  }
  scene.exSets = e.sets.length - i
  return scene
}
const sets = n => (n === 1 ? 'one set' : `${n} sets`)
/** "8 reps at 40 kilos" */
export function askOf(scene) {
  const n = scene.next
  if (!n) return ''
  if (n.mode === 'cardio') return 'keep a steady pace'
  if (n.mode === 'time') return n.sec ? `hold for ${n.sec} seconds` : 'hold it as long as your form is good'
  const w = n.w ? ` at ${n.w} ${scene.unit === 'lb' ? 'pounds' : 'kilos'}` : ''
  return n.reps ? `${n.reps} ${n.reps === 1 ? 'rep' : 'reps'}${w}` : `a clean set${w}`
}

/* ----------------------------------------------------------------------- what was said -- */

const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30 }
const numIn = t => { const d = /\b(\d{1,3})\b/.exec(t); if (d) return +d[1]; const w = t.split(' ').find(x => NUM[x]); return w ? NUM[w] : null }

/** Lower case, no punctuation, no apostrophes. */
export const plain = s => String(s || '').toLowerCase().replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').replace(/[’'`]/g, '').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim()

const RULES = [
  // Something that is not tiredness. Checked before anything else.
  ['alarm', /\b(chest (pain|hurts|is tight|feels tight|tightness)|pain in my chest|tight chest|cant breathe|cannot breathe|cant catch my breath|dizzy|diziness|dizziness|faint|fainting|passing out|pass out|blacking out|black out|blurry|heart is racing|numb|vomit|throw up|going to be sick|chakkar)\b/],
  ['pain', /\b(hurts?|hurting|pains?|painful|injur(y|ed)|pulled (a |my |something)|strained|sprained|twisted my|popped|snapped|something tore|cramp(s|ed|ing)?|dard)\b/],
  ['hush', /\b(shut up|be quiet|stop talking|quiet please|chup)\b/],
  ['next', /\b(whats next|what is next|next set|which exercise|what now|what do i do|what should i do)\b/],
  ['left', /\bhow (many|much)( more)?( sets| reps| exercises| longer)?( are| is| do i have)?( left| more| remaining| to go)\b|^how (many|much)( more| longer)?$|\b(whats left|what is left|sets (are )?left)\b/],
  ['heavy', /\b(too heavy|so heavy|too much weight|lighter|drop the weight|less weight|bhari)\b/],
  ['light', /\b(too light|too easy|so easy|more weight|heavier)\b/],
  ['more', /\b(one more( set| rep| time| round)?$|one more (set|rep|round)|another (one|set)|lets go(?! home)|lets do (it|this)(?! (tomorrow|later|another))|i can do (it|this)|im ready|ready|bring it|keep going|not done yet|chalo)\b/],
  ['quit', /\b(enough|(im |i am )?done (for (today|now|the day)|with (this|it|the workout))|(i )?(want|wanna|need|have) to (stop|quit|go home|leave)|i quit|quit|give up|giving up|no more|stop|end (the |this )?workout|finish (the |this )?workout|cant (do|go) (this |it |any )?(anymore|any more|on|further)|i cant|cant do (it|this)|go home|another day|tomorrow|bas|bus karo|nahi hoga|nahi ho raha)\b/],
  ['skip', /\b(skip|dont want to do (this|it)|hate this|not this one)\b/],
  ['reps', /\b(did|got|made|finished|only|managed)\b.*\b(\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty)\b|^\D*\b(\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty)\b reps?( done)?$/],
  ['done', /^(ok |okay |yes |yeah |and )?(im |i am |its |all |set |thats )?(done|finished|complete|completed|ho gaya|hogaya|did it|got it done|got it|i did it)( with (the |that |this )?set| the set| that set| sir| coach| bro)?$|\b(finished|done with|completed) (the |that |this )?set\b|\bset (is )?(done|finished|complete)\b/],
  ['tired', /\b(tired|exhausted|dead|dying|wiped|no energy|need (a |some )?(more )?(rest|break|minute|time)|one minute|wait|give me (a|one|some)|hold on|thak|thaka|thak gaya|hard|tough|difficult)\b/],
  ['water', /\b(water|thirsty|drink|paani|pani)\b/],
  ['thanks', /\b(thank you coach|thanks coach|thanks bro|good job|i love you|youre the best)\b/],
]
// What Whisper writes when nobody said anything.
const GHOST = /^(you|thank you|thanks|thank you for watching|thanks for watching|bye|okay|ok|so|uh|um|hmm|the|please subscribe|subscribe|music|silence|blank audio)?$/

/** { kind, n? } of a sentence; null for noise. */
export function intentOf(said) {
  const t = plain(said)
  if (GHOST.test(t)) return null
  const calm = t.replace(/\bno pain(s)? no gain(s)?\b|\b(no|not|without|isnt|doesnt|dont|arent|didnt) (any |much |really |in |have |feel |feeling )*(pain|painful|hurt|hurting|dizzy|cramps?)\b/g, ' ')
  // "Not enough", "not done yet", "don't stop": the opposite of quitting.
  if (/\b(not enough|dont (let me )?(stop|quit)|wont (stop|quit)|not (stopping|quitting|giving up)|never (stop|quit|give up))\b/.test(calm)) return { kind: 'more' }
  const hit = RULES.find(([, re]) => re.test(calm))
  // A real question goes before the loose matches ("how long should I rest", "is water enough?"),
  // but never before pain, and not before "can I stop now?".
  if (isQuestion(said) && t.split(' ').length > 3 && (!hit || (!['alarm', 'pain', 'left', 'next', 'hush', 'done', 'reps'].includes(hit[0]) && !/\b(can|could|may) (i|we) (please )?(stop|quit|go|leave|finish|skip|rest|have|get)\b/.test(t)))) return { kind: 'ask', said }
  if (!hit) return { kind: 'chat' }
  const n = hit[0] === 'reps' ? numIn(calm) : null
  return n ? { kind: 'reps', n } : { kind: hit[0] }
}

/** Whether `heard` is only the trainer's own last line coming back through the mic. */
export function isEcho(heard, line) {
  const h = plain(heard).split(' ').filter(Boolean), l = new Set(plain(line).split(' '))
  return h.length >= 4 && h.filter(w => l.has(w)).length / h.length >= 0.8
}

/* ---------------------------------------------------------------------------- what to say -- */

const pick = (list, n) => list[Math.abs(n) % list.length]
const again = sc => (sc.next ? `${sc.name}. Set ${sc.next.no} of ${sc.next.of}. ${cap(askOf(sc))}.` : '')
const cap = s => s.charAt(0).toUpperCase() + s.slice(1)

/** Why "I'm done" gets no for an answer, sterner each time. */
const PUSH = [
  sc => [
    `No. You have ${sets(sc.left)} left, and you walked in here to do all of them. Thirty seconds, then we go.`,
    `Enough? That's your head talking, not your muscles. ${cap(sets(sc.left))} to go. Breathe, then pick it up.`,
    `We don't stop at ${sc.done} of ${sc.total}. Shake it out. You're going again in thirty seconds.`,
  ],
  sc => [
    `Deal. Give me one more set. Just one. ${sc.name}, ${askOf(sc)}. After that you can ask me again.`,
    `I heard you the first time. One more set, clean form, and then we talk. ${cap(askOf(sc))}.`,
  ],
  sc => [
    `Last time I ask. Tomorrow you will be glad you did this set, or annoyed that you didn't. Drop the weight if you have to. One set.`,
    `Look at what you've done: ${sets(sc.done)}. You're one set away from leaving proud. Go lighter and give me one.`,
  ],
]

/**
 * The answer to an intent: { say, talk, action?, listen? }. Actions: tick { n? }, rest { sec },
 * pause, finish, skip, water, mute. `talk` is the conversation so far (freshTalk) and is returned
 * changed, never mutated. `listen` keeps the mic open for an answer.
 */
export function answer(intent, scene, talk, level = 'annoying') {
  const t = { ...talk, n: talk.n + 1 }
  const n = t.n
  const max = PUSHBACKS[level] ?? 2
  const out = (say, more = {}) => ({ say, talk: t, ...more })
  const over = !scene.next
  switch (intent.kind) {
    case 'alarm':
      t.stop = true
      return out('Stop now. Put the weight down and sit or lie down. If it does not pass in a few minutes, or you have chest pain or trouble breathing, call emergency services, 112 in India, and tell someone near you. The workout is over for today.', { action: 'pause', urgent: true })
    case 'pain':
      t.hurt = scene.next && !t.hurt.includes(scene.next.idx) ? [...t.hurt, scene.next.idx] : t.hurt
      t.quits = 0
      return out(`Stop. Put it down. Pain is not weakness, and I don't push through it.${scene.name ? ` No more ${scene.name} today.` : ''} If it's sharp, swelling or still there tomorrow, get it checked. Do you want to finish here?`, { action: 'hurt', offer: 'finish', listen: true })
    case 'hush': return out('Fine. I’ll watch.', { action: 'mute' })
    case 'quit':
      if (over || t.stop || t.hurt.length) return out('Good call. Save it and go rest.', { action: 'finish' })
      if (t.held) return out('A deal is a deal. You did the extra set. Finish it here, and eat something with protein.', { action: 'finish' })
      t.quits += 1
      if (t.quits > max) return out(`Alright. You did ${sets(scene.done)}, and that counts. Save it. Next time we do all ${scene.total}.`, { action: 'finish' })
      if (t.quits >= 2) t.deal = scene.done + 1
      return out(pick(PUSH[Math.min(t.quits, PUSH.length) - 1](scene), n), { action: 'rest', sec: 30, listen: true })
    case 'tired':
      t.tired += 1
      if (over) return out('You’re finished. Now you’re allowed to be tired.')
      if (t.tired > 2) return out(`Then go lighter. Take off ten percent and give me the reps with good form. ${cap(sets(scene.left))} left.`, { action: 'rest', sec: 60 })
      return out(pick([`Tired is the point. Sixty seconds. Slow breaths, in through the nose. Then ${askOf(scene)}.`, 'You get one minute. Not two. Walk around, don’t sit down.', 'Good. That means it’s working. One minute, then we go.'], n), { action: 'rest', sec: 60 })
    case 'more': return over ? out('That was the last one. Save the workout.') : out(pick([`That's what I want to hear. ${again(scene)}`, `Good. Now prove it. ${again(scene)}`], n), { action: 'go' })
    case 'next': return over ? out('Nothing. You did it all. Save the workout.') : out(again(scene))
    case 'left': return over ? out('Zero. You did every single one.') : out(`${cap(sets(scene.left))}, ${scene.exLeft === 1 ? 'one exercise' : scene.exLeft + ' exercises'}. Next is ${scene.name}, ${askOf(scene)}.`)
    case 'heavy': return over ? out('Then it’s good that you’re done.') : out('Then take some weight off. About ten percent. Good reps beat heavy ones. But you still owe me the set.', { listen: true })
    case 'light': return over ? out('Next time, more weight.') : out('Then add a little weight and make it count. Keep the form.')
    case 'skip':
      if (over) return out('There’s nothing left to skip.')
      t.quits += 1
      return t.quits > max ? out(`OK. Leave ${scene.name}. Do the next one properly.`, { action: 'skip' }) : out(`Nobody skips ${scene.name} because it's fun. ${cap(sets(scene.exSets))} of it. Start.`, { listen: true })
    case 'water': return out('Drink. A few sips, not the whole bottle. Then back to work.', { action: 'water' })
    case 'reps':
    case 'done':
      if (over) return out('You’re already done. Save the workout.')
      if (scene.next.sides) return out('Good. Tick each side on the screen for me.')
      return { say: '', talk: t, action: 'tick', ...(intent.n ? { n: intent.n } : {}) }
    // Answered in full, then back to work. An AI, when connected, answers instead (Trainer.jsx).
    case 'ask': return out(`${readyAnswer(intent.said) || NO_AI}${over ? '' : ' Now, the next set.'}`, { ask: true, listen: true })
    case 'thanks': return out('Thank me after the last set.')
    default: return out(over ? 'Save the workout, then we can chat.' : pick([`Talk less, lift more. ${again(scene)}`, `Tell me after the set. ${again(scene)}`], n), { chat: true })
  }
}

/** Something happened: 'start', 'set' (one got done), 'rest' (over), 'idle', 'end'. */
export function remark(event, scene, talk, { level = 'annoying', short = 0, sec = 0, idle = 0 } = {}) {
  const t = { ...talk, n: talk.n + 1 }
  const n = t.n
  if (t.stop) return { say: '', talk: t }
  const nx = scene.next
  if (event === 'start') return { say: `${scene.workout}. ${cap(sets(scene.left))}, and we do all of them. First up: ${again(scene)}`, talk: t }
  if (event === 'set') {
    t.tired = 0
    if (t.deal != null && scene.done >= t.deal) { t.deal = null; t.held = true }
    if (!nx) return { say: pick([`That's it. Every set done. ${scene.total} of ${scene.total}. That is how it's done. Save it, and go eat.`, `Finished. All ${scene.total} sets. I have nothing to complain about, and I looked.`], n), talk: t }
    const shy = short > 0 ? pick([`${short} short. I saw that. Next one, all of them. `, `You left ${short} on the floor. Get them back next set. `], n)
      : pick(['Good set. ', 'That’s one more. ', 'Clean. ', 'Yes. Like that. '], n)
    if (t.held) return { say: `${shy}You kept the deal. Say enough and we finish here, or give me the other ${scene.left}.`, talk: t, listen: true }
    t.quits = Math.max(0, t.quits - 1)
    const rest = sec > 0 ? `Rest ${sec >= 90 ? Math.round(sec / 30) / 2 + ' minutes' : sec + ' seconds'}. ` : ''
    const coming = nx.i === 0 ? `Then ${scene.name}, ${askOf(scene)}.` : scene.left === 1 ? 'Then the last one.' : nx.no === nx.of ? 'Then the last set of this.' : `${cap(sets(scene.left))} to go.`
    return { say: shy + rest + coming, talk: t, listen: true }
  }
  if (!nx) return { say: '', talk: t }
  if (event === 'rest') return { say: pick([`Rest is over. ${again(scene)} Go.`, `Time. ${again(scene)}`, `Up. ${again(scene)} Full range, no cheating.`], n), talk: t }
  if (event === 'idle') {
    const l = level === 'gentle' ? [`Ready when you are. ${cap(askOf(scene))}.`, 'Still with me?']
      : ['I don’t hear any lifting.', `Are you on your phone? ${cap(sets(scene.left))} left. Move.`, `That rest was over a while ago. ${scene.name}. Now.`, 'Talk to me. Are you done with the set, or are you hiding?']
    return { say: l[Math.min(idle, l.length - 1)], talk: t, listen: true }
  }
  return { say: '', talk: t }
}

/** Finish tapped with sets open: the one time it talks back, or null when it lets go. */
export function holdFinish(scene, talk, level) {
  if (!scene.next || talk.stop || talk.hurt.length || talk.held || talk.quits > (PUSHBACKS[level] ?? 2) || !scene.done) return null
  return answer({ kind: 'quit' }, scene, talk, level)
}

/** The little an AI is told about the person with a question: no name, no notes, no history. */
export function aboutMe(S, { scene = null, food = null, proteinGoal = null } = {}) {
  const w = [...(S.bodyweight || [])].sort((a, b) => (a.d < b.d ? 1 : -1))[0]
  const goal = { fit: 'get fitter', lean: 'lose fat', muscle: 'build muscle' }[S.nag?.cfg?.goal]
  return {
    ...(goal ? { goal } : {}), ...(w?.w > 0 ? { bodyWeight: `${w.w} ${S.unit || 'kg'}` } : {}),
    workoutsLogged: (S.workouts || []).length, routines: (S.routines || []).slice(0, 7).map(r => r.name),
    ...(food?.known ? { eatenToday: food.total } : {}), ...(proteinGoal ? { proteinGoal } : {}),
    ...(scene?.next ? { inWorkout: { exercise: scene.name, setsLeft: scene.left, reps: scene.next.reps, weight: scene.next.w } } : {}),
  }
}
