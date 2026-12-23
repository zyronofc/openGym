// The bell. Its brows drop and its mouth turns the longer it is ignored: mood 0 calm to 3 fuming.
const BROW = [[0, 0], [4, 2], [9, 4], [14, 6]]
const MOUTH = ['M38 62 Q50 72 62 62', 'M39 65 L61 65', 'M39 68 Q50 60 61 68', 'M36 70 Q43 60 50 67 Q57 60 64 70']
export default function NagFace({ mood = 0, size = 64, ring = false }) {
  const [tilt, drop] = BROW[mood] || BROW[0]
  return <svg className={'nag-face' + (ring ? ' ring' : '')} width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" data-mood={mood}>
    <circle cx="50" cy="12" r="6" fill="var(--nag-dark)" />
    <path d="M50 14 C27 14 22 33 21 52 C20.500 66 16 71 11 77 Q10 82 16 82 H84 Q90 82 89 77 C84 71 79.500 66 79 52 C78 33 73 14 50 14Z" fill="var(--nag)" />
    <path d="M40 86 Q50 98 60 86Z" fill="var(--nag-dark)" />
    <circle cx="39" cy="48" r="5" fill="#231300" /><circle cx="61" cy="48" r="5" fill="#231300" />
    <g stroke="#231300" strokeWidth="4.500" strokeLinecap="round" fill="none">
      <path d="M31 37 H46" transform={`translate(0 ${drop - 1}) rotate(${tilt * 1.6} 38 37)`} />
      <path d="M54 37 H69" transform={`translate(0 ${drop - 1}) rotate(${-tilt * 1.6} 62 37)`} />
      <path d={MOUTH[mood] || MOUTH[0]} />
    </g>
  </svg>
}
