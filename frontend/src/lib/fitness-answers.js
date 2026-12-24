// Fitness questions the trainer can answer with no AI connected: the common ones, short enough to
// be spoken. General guidance for healthy adults (WHO activity guidelines, ISSN position stands on
// protein and creatine, ACSM on strength training); anything medical is sent to a doctor.
const A = [
  [/\bprotein\b.*\b(when|before|after|timing)\b|\b(when|before|after)\b.*\bprotein\b/, 'The day’s total matters far more than the minute. Spread it over three or four meals, and have one of them within a few hours of training.'],
  [/\bprotein\b/, 'For building or keeping muscle, about 1.4 to 2 grams per kilo of body weight a day. At 70 kilos that is roughly 100 to 140 grams. Dal, paneer, curd, eggs, chicken, fish and soya get you there. With kidney disease, ask your doctor first.'],
  [/\bcreatine\b/, 'Creatine monohydrate, 3 to 5 grams a day, any time of day. It is well studied and helps strength for most people. No loading needed. With kidney problems, pregnancy or regular medicines, ask your doctor first.'],
  [/\b(steroids?|sarms?|trenbolone|testosterone|tren|hgh|peptides?)\b/, 'No. I don’t help with those. The risks to your heart, liver and hormones are real. Train, eat, sleep, repeat. If you already take something, talk to a doctor about it honestly.'],
  [/\b(eat|food|meal|snack)\b.*\bbefore\b|\bbefore\b.*\b(eat|food|meal|workout snack)\b|\bpre workout\b/, 'A normal meal two to three hours before, or something small like a banana or toast about an hour before. Training hungry is allowed if it feels fine.'],
  [/\b(eat|food|meal|snack)\b.*\bafter\b|\bafter\b.*\b(eat|food|meal|workout snack)\b|\bpost workout\b/, 'A normal meal with 20 to 40 grams of protein and some carbs. Rice and dal with curd or eggs does the job. No need to run to the kitchen.'],
  [/\b(belly|stomach|tummy|love handles|spot reduc\w*|six pack|abs show)\b/, 'You can’t choose where fat goes from. Crunches build the muscle under it, that’s all. Strength training, daily steps, enough protein and patience do the rest.'],
  [/\b(lose|losing|burn|cut|reduce)\b.*\b(fat|weight|kilos?|kgs?)\b|\bfat loss\b|\bweight loss\b/, 'Slow and boring wins. Eat a little less than you burn, not a lot less. Keep the protein up, lift two to four times a week, and walk every day. About half a kilo a week is plenty. Faster costs you muscle.'],
  [/\b(gain|build|grow|put on)\b.*\b(muscle|mass|size|weight|biceps|chest|legs)\b|\bmuscle (gain|growth)\b|\bbulk/, 'Train each muscle about twice a week, ten or so hard sets in total, and add a little weight or a rep when you can. Eat slightly more than you burn, with enough protein. Then sleep.'],
  [/\b(how long|how much|time)\b.*\brest\b.*\bset|\brest between\b|\bhow long\b.*\brest\b/, 'Two to three minutes for the big lifts, one to two for the small ones. If your reps collapse, rest longer. If you’re scrolling, rest shorter.'],
  [/\b(rest days?|days? off|every day|everyday|days a week|times a week|how often)\b/, 'Two to four strength sessions a week is right for most people. Give a muscle about two days before you hit it hard again. Walking is fine every day.'],
  [/\b(sore|soreness|doms|aching)\b/, 'Dull soreness a day or two after training is normal and goes away in a few days. Move lightly, sleep, eat. Sharp pain, swelling or very dark urine is not soreness. Get that checked.'],
  [/\bwarm ?up\b/, 'Five minutes to get warm, then two or three lighter sets of your first lift, going up in weight and down in reps.'],
  [/\bstretch/, 'Moving stretches before lifting, long holds after. Long holds right before a heavy set can cost you a little strength.'],
  [/\b(sleep|slept)\b/, 'Seven hours or more. That is when you recover. One bad night is no reason to skip, just go a little lighter.'],
  [/\b(cardio|running|treadmill|cycling)\b/, 'Aim for 150 to 300 minutes of moderate cardio a week, brisk walking counts. On the same day, lift first if strength is the goal.'],
  [/\b(water|hydrat\w*)\b/, 'Drink when you’re thirsty, and a bit more when it’s hot or you sweat a lot. Pale yellow is what you want to see. If a doctor limits your fluids, follow that.'],
  [/\b(how many|what|which|best) reps\b|\breps? (range|should)\b|\bsets and reps\b/, 'Anything from 5 to 30 reps builds muscle if the last ones are hard. Use 5 to 8 for the big lifts and 8 to 15 for the rest. Stop with one or two clean reps left in you.'],
  [/\b(more weight|increase|heavier|progress|add weight|overload|plateau|stuck)\b/, 'When you hit the top of your reps on every set with clean form, add the smallest plate next time. Stuck for weeks? Eat, sleep, and take an easy week.'],
  [/\bsquats?\b/, 'Feet about shoulder width, brace your belly, sit down between your hips, knees going the way your toes point, whole foot on the floor. Go as low as you can keep your back flat, then drive up.'],
  [/\bdeadlifts?\b/, 'Bar over the middle of your foot. Hips back, flat back, arms straight. Take the slack out of the bar, then push the floor away and keep it close to your legs. If your back rounds, the weight is too much.'],
  [/\bbench( press)?\b/, 'Shoulder blades pulled back and down, feet planted. Lower the bar to your lower chest with elbows about 45 to 70 degrees out, touch, press. Heavy? Use the safety pins or a spotter.'],
  [/\bpush ?ups?\b/, 'Hands a little wider than your shoulders, body in one straight line, chest down to the floor, elbows not flared all the way out. Too hard? Hands on a bench.'],
  [/\b(pull|chin) ?ups?\b/, 'Start hanging, pull your elbows to your ribs, chin over the bar, down slowly. Can’t do one yet? Use a band, or jump up and take five seconds to come down.'],
  [/\bplanks?\b/, 'Elbows under your shoulders, squeeze your glutes, ribs down, straight line. When your hips sag, the set is over.'],
  [/\b(motivat\w*|lazy|dont feel like|no mood)\b/, 'Motivation is late most days. Put your shoes on and do the first set. If you still want to leave after that, we’ll talk.'],
]
const MED = /\b(medicines?|medication|diabet\w*|blood pressure|bp|heart (disease|condition|problem)|pregnan\w*|surgery|hernia|slipped disc|thyroid|asthma|insulin|tablets?|dose|injur\w*|fractur\w*|chest pain)\b/
const plain = s => String(s || '').toLowerCase().replace(/[’'`]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()

/** Whether this is a question, not chatter. */
export const isQuestion = s => /\?\s*$/.test(String(s)) || /^(hey |ok |okay |coach |so |and |but |bro |sir )*(how|what|whats|why|when|which|who|where|should|shall|can|could|do|does|did|is|are|am|will|would|tell me|explain|suggest)\b/.test(plain(s))
/** A ready answer, or null. */
export function readyAnswer(q) {
  const t = plain(q)
  if (MED.test(t)) return 'That one is for your doctor or a physiotherapist, not for me. Tell them what you train, and I’ll work with whatever they allow.'
  return A.find(([re]) => re.test(t))?.[1] || null
}
export const NO_AI = 'I only know the common questions by heart. Connect an AI in Nag settings and ask me anything about training.'
