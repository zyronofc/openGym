// Everyday food, per usual serving, for typing a meal without any AI:
// [names, serving, kcal, protein, carbs, fat, fibre]. Rounded averages of home-cooked portions;
// a real plate can easily be a quarter off, and the screen says so.
export const FOODS = [
  ['roti|chapati|chapatis|phulka|fulka', '1 roti, 40 g', 110, 3.5, 20, 2, 3], ['paratha|parantha', '1 plain, 80 g', 260, 5, 36, 10, 4], ['aloo paratha', '1, 120 g', 300, 6, 45, 11, 5],
  ['naan', '1, 90 g', 270, 8, 46, 6, 2], ['puri|poori', '1, 25 g', 100, 1.5, 11, 5.5, 1], ['bread|toast|bread slice', '1 slice, 30 g', 80, 2.7, 15, 1, 1.2], ['pav|bun', '1, 50 g', 140, 4.5, 26, 2, 1.2],
  ['rice|white rice|steamed rice|chawal', '1 cup, 160 g', 205, 4.3, 45, 0.4, 0.6], ['brown rice', '1 cup, 195 g', 215, 5, 45, 1.8, 3.5], ['jeera rice', '1 cup, 170 g', 260, 4.5, 46, 6, 1], ['curd rice', '1 bowl, 250 g', 270, 8, 42, 7, 1],
  ['chicken biryani|biryani', '1 plate, 300 g', 480, 25, 55, 17, 3], ['veg biryani|vegetable biryani|pulao|pulav', '1 plate, 300 g', 400, 9, 64, 12, 6], ['khichdi', '1 bowl, 250 g', 260, 9, 42, 6, 5], ['fried rice', '1 plate, 250 g', 400, 9, 62, 13, 3],
  ['dal|daal|dal tadka|dal fry|lentils', '1 bowl, 200 g', 180, 10, 24, 5, 7], ['dal makhani', '1 bowl, 200 g', 280, 11, 28, 14, 8], ['sambar|sambhar', '1 bowl, 200 g', 130, 6, 19, 3.5, 5], ['rasam', '1 bowl, 200 g', 50, 2, 8, 1.5, 1],
  ['rajma', '1 bowl, 200 g', 230, 12, 33, 6, 10], ['chole|chana masala|chickpeas|chhole', '1 bowl, 200 g', 270, 12, 36, 9, 10], ['sprouts|moong sprouts', '1 bowl, 100 g', 60, 5, 9, 0.5, 3], ['roasted chana|chana', '1 handful, 30 g', 110, 6, 17, 2, 5],
  ['sabzi|sabji|mixed veg|vegetables|vegetable curry|bhindi|gobi|aloo gobi', '1 bowl, 150 g', 130, 3.5, 14, 7, 5], ['palak paneer', '1 bowl, 200 g', 290, 15, 11, 21, 4], ['paneer butter masala|paneer curry|shahi paneer|matar paneer', '1 bowl, 200 g', 360, 15, 14, 28, 3], ['paneer', '100 g', 290, 19, 4, 22, 0], ['aloo|potato|potatoes|boiled potato', '1 medium, 150 g', 130, 3, 30, 0.2, 3],
  ['egg|eggs|boiled egg|boiled eggs', '1 large', 75, 6.3, 0.5, 5, 0], ['omelette|omelet|fried egg', '2 eggs', 190, 13, 1.5, 15, 0], ['egg white|egg whites', '1', 17, 3.6, 0.2, 0, 0], ['egg curry', '2 eggs with gravy', 260, 14, 8, 19, 2],
  ['chicken curry|chicken gravy', '1 bowl, 200 g', 270, 26, 8, 15, 2], ['butter chicken', '1 bowl, 200 g', 370, 25, 11, 25, 2], ['chicken breast|grilled chicken|chicken', '100 g cooked', 165, 31, 0, 3.6, 0], ['tandoori chicken|chicken tikka', '2 pieces, 150 g', 230, 32, 5, 9, 1], ['mutton curry|mutton', '1 bowl, 200 g', 350, 27, 7, 24, 1],
  ['fish curry', '1 bowl, 200 g', 250, 24, 7, 14, 1], ['fish|grilled fish|fried fish', '1 piece, 100 g', 180, 22, 3, 9, 0], ['prawns|shrimp', '100 g', 100, 23, 0.5, 0.8, 0], ['soya chunks|soy chunks|soya', '50 g dry', 170, 26, 16, 0.3, 6], ['tofu', '100 g', 120, 13, 3, 7, 1],
  ['curd|dahi|yogurt|yoghurt', '1 cup, 200 g', 125, 7, 10, 6.5, 0], ['raita', '1 bowl, 150 g', 90, 4.5, 8, 4.5, 0.5], ['greek yogurt|greek yoghurt', '1 cup, 170 g', 120, 17, 7, 2.5, 0], ['milk|doodh', '1 glass, 250 ml', 155, 8, 12, 8, 0], ['buttermilk|chaas|chhachh', '1 glass, 250 ml', 45, 2.5, 5, 1.5, 0], ['lassi|sweet lassi', '1 glass, 250 ml', 220, 7, 34, 6, 0], ['whey|protein shake|whey protein|protein powder', '1 scoop, 30 g', 120, 24, 3, 1.5, 0],
  ['idli|idly|idlis', '1, 45 g', 60, 2, 12, 0.3, 0.8], ['dosa|plain dosa', '1, 100 g', 170, 4, 28, 4.5, 1.5], ['masala dosa', '1, 200 g', 330, 7, 50, 11, 4], ['uttapam', '1, 150 g', 230, 6, 37, 6, 3], ['vada|medu vada', '1, 50 g', 140, 4.5, 14, 7.5, 2], ['upma', '1 bowl, 200 g', 230, 6, 36, 7, 3], ['poha', '1 bowl, 200 g', 270, 5, 46, 7, 3], ['besan chilla|chilla|cheela', '1, 80 g', 140, 7, 16, 5, 3], ['chutney|coconut chutney', '2 spoons, 30 g', 60, 1, 3, 5, 1.5],
  ['oats|oatmeal|porridge', '40 g dry', 155, 5.5, 27, 3, 4], ['cornflakes|cereal|muesli', '1 bowl, 40 g', 150, 3, 33, 0.8, 2], ['peanut butter', '1 tbsp, 16 g', 95, 4, 3.5, 8, 1], ['butter|ghee|makhan', '1 tsp, 5 g', 40, 0, 0, 4.5, 0],
  ['banana|bananas|kela', '1 medium', 105, 1.3, 27, 0.4, 3], ['apple|apples', '1 medium', 95, 0.5, 25, 0.3, 4.4], ['orange|oranges', '1 medium', 62, 1.2, 15, 0.2, 3], ['mango|mangoes', '1 cup, 165 g', 100, 1.4, 25, 0.6, 2.6], ['papaya|watermelon|fruit|fruits|fruit salad', '1 cup, 150 g', 65, 1, 16, 0.3, 2], ['dates|date|khajur', '1', 23, 0.2, 6, 0, 0.6],
  ['almonds|badam', '10', 70, 2.6, 2.5, 6, 1.5], ['nuts|mixed nuts|cashews|kaju|walnuts', '1 handful, 30 g', 180, 5, 8, 15, 2.5], ['peanuts|moongphali', '1 handful, 30 g', 170, 7.5, 5, 14, 2.5], ['salad|green salad|cucumber', '1 bowl, 150 g', 30, 1.5, 6, 0.2, 2], ['soup|tomato soup|veg soup', '1 bowl, 250 ml', 90, 2.5, 14, 3, 2],
  ['samosa|samosas', '1, 80 g', 260, 4, 28, 15, 2.5], ['pakora|pakoda|bhajiya', '4, 80 g', 240, 6, 22, 14, 3], ['vada pav', '1', 290, 7, 42, 11, 4], ['pav bhaji', '1 plate', 400, 10, 60, 14, 8], ['pani puri|golgappa', '6', 180, 4, 30, 5, 3], ['maggi|noodles|instant noodles', '1 pack, 70 g', 310, 7, 45, 12, 2], ['chowmein|hakka noodles', '1 plate, 250 g', 420, 10, 60, 15, 4], ['momos|momo', '6', 250, 9, 38, 7, 2],
  ['pizza', '1 slice', 280, 12, 33, 11, 2], ['burger|veg burger', '1', 380, 12, 45, 17, 3], ['chicken burger', '1', 430, 22, 42, 19, 2], ['sandwich|veg sandwich', '1', 250, 8, 36, 8, 4], ['chicken sandwich', '1', 340, 22, 34, 12, 3], ['wrap|roll|chicken roll|kathi roll', '1', 400, 18, 42, 17, 3], ['fries|french fries', '1 medium, 115 g', 360, 4, 47, 17, 4], ['pasta', '1 plate, 250 g', 400, 13, 62, 11, 4], ['chips|namkeen|bhujia', '1 handful, 30 g', 160, 2, 15, 10, 1.3],
  ['tea|chai', '1 cup, milk and sugar', 80, 2, 11, 3, 0], ['coffee|latte|cappuccino', '1 cup, milk and sugar', 90, 3, 11, 3.5, 0], ['black coffee|green tea|black tea', '1 cup', 3, 0.2, 0, 0, 0], ['juice|orange juice', '1 glass, 250 ml', 115, 1.5, 27, 0.3, 0.5], ['cola|coke|pepsi|soft drink|cold drink', '1 can, 330 ml', 140, 0, 35, 0, 0], ['coconut water|nariyal pani', '1 glass, 250 ml', 45, 1, 10, 0.4, 1], ['biscuit|biscuits|cookies', '2', 100, 1.3, 14, 4.5, 0.5], ['chocolate', '1 small bar, 25 g', 135, 1.8, 15, 7.5, 0.8], ['gulab jamun|jalebi|mithai|sweet', '1', 150, 2, 24, 5.5, 0.2], ['kheer|ice cream', '1 bowl, 120 g', 230, 5, 32, 9, 0.4],
].map(([names, portion, kcal, protein, carbs, fat, fiber]) => ({ names: names.split('|'), portion, kcal, protein, carbs, fat, fiber }))

const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, half: 0.5, ek: 1, do: 2, teen: 3, char: 4 }
const BY_NAME = FOODS.flatMap(f => f.names.map(n => [n, f])).sort((a, b) => b[0].length - a[0].length)
const cap = s => s.charAt(0).toUpperCase() + s.slice(1)
const round1 = n => Math.round(n * 10) / 10

/** "2 roti, dal and curd" as food items, and what it did not know: { items, unknown }. */
export function foodsIn(text) {
  const items = [], unknown = []
  for (const raw of String(text || '').toLowerCase().split(/,|\+|&|\n|;|\band\b|\bwith\b|\baur\b/)) {
    let part = raw.replace(/[^a-z0-9./ ]+/g, ' ').replace(/(\d)([a-z])/g, '$1 $2').replace(/\s+/g, ' ').trim()
    if (!part) continue
    const q = /^(\d+(?:\.\d+)?|1\/2|a|an|one|two|three|four|five|six|half|ek|do|teen|char)\b\s*/.exec(part)
    const n = q ? (q[1] === '1/2' ? 0.5 : NUM[q[1]] ?? Number(q[1])) : 1
    if (q) part = part.slice(q[0].length)
    const grams = /^(g|gm|gms|grams?|ml)\b/.exec(part)
    const hit = BY_NAME.find(([name]) => new RegExp(`\\b${name}s?\\b`).test(part))
    if (!hit) { unknown.push(raw.trim()); continue }
    const f = hit[1]
    const size = Number((/(\d+) ?(?:g|ml)\b/.exec(f.portion) || [])[1])
    const k = grams ? (size ? n / size : 1) : Math.min(20, n || 1)
    items.push({
      name: cap(hit[0]), portion: grams ? `${n} ${grams[1][0] === 'm' ? 'ml' : 'g'}` : k === 1 ? f.portion : `${n} × ${f.portion}`,
      kcal: Math.round(f.kcal * k), protein: round1(f.protein * k), carbs: round1(f.carbs * k), fat: round1(f.fat * k), fiber: round1(f.fiber * k),
    })
  }
  return { items, unknown }
}
