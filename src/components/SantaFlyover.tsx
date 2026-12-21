import { useState } from 'react'
import { todayIso } from '../lib/format'
import { seasonOf } from '../lib/season'

const SEEN_KEY = 'guias.santaFlew'

// The banner runs from x 392 to 576 (two curves meeting at 484) and from y 46 to 84. Going from one shape to the other
// makes it wave; the top and bottom edges bend together, like cloth.
const LEFT = 392
const HALF = 92
const TOP = 46
const BOTTOM = 84
const BEND = 8
const banner = (sign: number) =>
  `M${LEFT} ${TOP} q${HALF / 2} ${-sign * BEND} ${HALF} 0 t${HALF} 0 V${BOTTOM} ` +
  `q${-HALF / 2} ${sign * BEND} ${-HALF} 0 t${-HALF} 0 z`
const BANNER_UP = banner(1)
const BANNER_DOWN = banner(-1)
const WAVE_S = 1.4

const BULB_COLORS = ['#ff4d4d', '#ffd54a', '#4ade80', '#60a5fa']

/** The reindeer are drawn 5% smaller than first designed, so Santa stands out (asked on 21/12/2026). */
const DEER_SCALE = 0.95
const deerTransform = (x: number) => `translate(${x} 24) translate(62 50) scale(${DEER_SCALE}) translate(-62 -50)`
/** Where a point of a reindeer's own drawing lands on the picture. */
const onDeer = (x: number, [px, py]: Point): Point => [x + 62 + (px - 62) * DEER_SCALE, 24 + 50 + (py - 50) * DEER_SCALE]

type Point = [number, number]
type Segment = { from: Point; c1: Point; c2: Point; to: Point; bulbs: number; behind?: boolean }

const RIGHT = LEFT + 2 * HALF
const FIRST_ANTLER = onDeer(0, [80, -20])
const SECOND_ANTLER = onDeer(118, [48, -6])

/**
 * The torn-off string of lights (asked on 21/12/2026): caught on the first reindeer's antler and on the second's, from
 * there it comes down gently and passes under the sleigh (so Santa stays in sight), then wraps around the banner the
 * way a real string would: across the front only at the two ends, where there are no letters, hanging in loops under
 * the cloth along the bottom, and the loose end dangling behind. `behind` parts are drawn before the banner, hidden by it.
 */
const WIRE: Segment[] = [
  { from: FIRST_ANTLER, c1: [98, 42], c2: [140, 44], to: SECOND_ANTLER, bulbs: 3 },
  { from: SECOND_ANTLER, c1: [196, 30], c2: [222, 94], to: [262, 108], bulbs: 3 },
  { from: [262, 108], c1: [298, 119], c2: [336, 117], to: [366, 102], bulbs: 4 },
  { from: [366, 102], c1: [382, 94], c2: [387, 90], to: [LEFT - 1, BOTTOM + 1], bulbs: 0 },
  // Across the front of the left end, then over the top and down behind it.
  { from: [LEFT - 1, BOTTOM + 1], c1: [LEFT + 3, 70], c2: [LEFT + 11, 54], to: [LEFT + 22, TOP - 2], bulbs: 1 },
  { from: [LEFT + 22, TOP - 2], c1: [LEFT + 30, 40], c2: [LEFT + 32, 70], to: [LEFT + 26, BOTTOM - 2], bulbs: 0, behind: true },
  // Loops hanging under the banner.
  { from: [LEFT + 26, BOTTOM - 2], c1: [LEFT + 38, 104], c2: [LEFT + 62, 104], to: [LEFT + 74, BOTTOM - 2], bulbs: 2, behind: true },
  { from: [LEFT + 74, BOTTOM - 2], c1: [LEFT + 86, 106], c2: [LEFT + 110, 106], to: [LEFT + 122, BOTTOM - 2], bulbs: 2, behind: true },
  { from: [LEFT + 122, BOTTOM - 2], c1: [LEFT + 134, 104], c2: [LEFT + 156, 104], to: [RIGHT - 20, BOTTOM - 2], bulbs: 2, behind: true },
  // Across the front of the right end, then the loose end hanging off it.
  { from: [RIGHT - 21, BOTTOM + 1], c1: [RIGHT - 17, 70], c2: [RIGHT - 9, 54], to: [RIGHT + 2, TOP - 2], bulbs: 1 },
  { from: [RIGHT + 2, TOP - 2], c1: [RIGHT + 20, 38], c2: [RIGHT + 30, 70], to: [RIGHT + 22, 100], bulbs: 2 },
  { from: [RIGHT + 22, 100], c1: [RIGHT + 18, 110], c2: [RIGHT + 24, 116], to: [RIGHT + 30, 112], bulbs: 0 },
]

/** A point of a cubic curve, and the curve's direction there in degrees. */
function along({ from, c1, c2, to }: Segment, t: number): { x: number; y: number; angle: number } {
  const u = 1 - t
  const point = (i: 0 | 1) => u * u * u * from[i] + 3 * u * u * t * c1[i] + 3 * u * t * t * c2[i] + t * t * t * to[i]
  const slope = (i: 0 | 1) => 3 * u * u * (c1[i] - from[i]) + 6 * u * t * (c2[i] - c1[i]) + 3 * t * t * (to[i] - c2[i])
  return { x: point(0), y: point(1), angle: (Math.atan2(slope(1), slope(0)) * 180) / Math.PI }
}

const pathOf = (segments: Segment[]) =>
  segments.map(({ from, c1, c2, to }) => `M${from[0]} ${from[1]} C${c1[0]} ${c1[1]} ${c2[0]} ${c2[1]} ${to[0]} ${to[1]}`).join(' ')

const bulbsOf = (segments: Segment[]) =>
  segments.flatMap((segment) => Array.from({ length: segment.bulbs }, (_, index) => along(segment, (index + 0.5) / segment.bulbs)))

const BACK = WIRE.filter((segment) => segment.behind)
const FRONT = WIRE.filter((segment) => !segment.behind)

function Lights({ segments, offset }: { segments: Segment[]; offset: number }) {
  return (
    <g>
      <path className="santa-wire" d={pathOf(segments)} />
      {bulbsOf(segments).map(({ x, y, angle }, position) => {
        const index = position + offset
        const color = BULB_COLORS[index % BULB_COLORS.length]
        // The bulbs hang from the wire: mostly downward, tilted a little by the wire's slope and by chance.
        const tilt = Math.max(-35, Math.min(35, (Math.abs(angle) > 90 ? angle - Math.sign(angle) * 180 : angle) / 3))
        return (
          <g
            key={`${x}-${y}`}
            transform={`translate(${x} ${y}) rotate(${tilt + (index % 2 ? 10 : -10)})`}
            className="santa-bulb"
            style={{ animationDelay: `${-(index % 4) * 0.3}s` }}
          >
            <rect className="santa-socket" x="-2" y="1" width="4" height="4" rx="1" />
            <circle cy="9" r="7" fill={color} opacity="0.3" />
            <ellipse cy="9" rx="3.2" ry="4.6" fill={color} />
            <ellipse cx="-1" cy="7.5" rx="0.9" ry="1.5" fill="#fff" opacity="0.7" />
          </g>
        )
      })}
    </g>
  )
}

/** Shows once per browser session, in the Christmas season, unless the person asked the system for less motion. */
function shouldFly(): boolean {
  if (seasonOf(todayIso()) !== 'christmas') return false
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false
  try {
    if (sessionStorage.getItem(SEEN_KEY)) return false
    sessionStorage.setItem(SEEN_KEY, '1')
  } catch {
    // Storage blocked: fly anyway; at worst it flies again on the next visit to the calendar.
  }
  return true
}

/** A leg swinging from the shoulder (or hip) at `x`, `y`; `begin` sets its place in the gallop. */
function Leg({ d, x, y, begin, swing }: { d: string; x: number; y: number; begin: string; swing: number }) {
  return (
    <g>
      <animateTransform
        attributeName="transform"
        type="rotate"
        values={`${-swing} ${x} ${y}; ${swing} ${x} ${y}; ${-swing} ${x} ${y}`}
        dur="0.6s"
        begin={begin}
        repeatCount="indefinite"
      />
      <path className="santa-leg" d={d} />
      <path className="santa-hoof" d={d} pathLength={100} />
    </g>
  )
}

/** A harness band, red with a gold edge and gold studs, `length` long, turned `angle` degrees around its middle. */
function Band({ x, y, length, angle }: { x: number; y: number; length: number; angle: number }) {
  const studs = Math.floor(length / 6)
  return (
    <g transform={`rotate(${angle} ${x} ${y})`}>
      <rect x={x - length / 2} y={y - 3.5} width={length} height="7" rx="1.5" fill="#d8352a" stroke="#f0b13a" strokeWidth="1.3" />
      {Array.from({ length: studs }, (_, index) => (
        <circle key={index} cx={x - length / 2 + (index + 0.5) * (length / studs)} cy={y} r="1.5" fill="#f5c542" />
      ))}
    </g>
  )
}

/**
 * One reindeer leaping to the left (redrawn on 21/12/2026 in the style of a picture the user sent, without copying
 * it): slender body, long neck, small head with a fine muzzle, big antlers swept back, front legs folded, hind legs
 * stretched, dark hooves, light spots on the rump and red harness bands with gold studs. `lead` shifts its step so the
 * two don't move in unison.
 */
function Reindeer({ x, delay, lead }: { x: number; delay: string; lead: number }) {
  const step = (offset: number) => `${-lead - offset}s`
  return (
    <g transform={deerTransform(x)}>
      <g className="santa-bob" style={{ animationDelay: delay }}>
        {/* The far legs, darker, behind the body. */}
        <g className="santa-far">
          <Leg d="M50 64 C44 70 36 74 30 76 C30 80 32 84 36 87" x={50} y={64} begin={step(0.1)} swing={10} />
          <Leg d="M84 68 C92 76 100 80 107 83 C111 85 114 88 117 92" x={84} y={68} begin={step(0.4)} swing={10} />
        </g>
        <path
          className="santa-antler"
          d="M30 10 C36 0 48 -6 62 -8 C70 -9 76 -12 80 -20 M44 -4 C44 -10 46 -14 50 -18 M54 -7 C55 -13 57 -17 61 -20 M66 -9 C68 -14 70 -17 74 -18 M33 5 C29 1 25 -1 21 -1"
        />
        <path d="M94 48 C98 41 104 41 105 45 C102 49 98 50 94 48 Z" fill="url(#santa-fur-light)" />
        <path
          d="M10 20 C14 15 20 12 26 11 C31 10 35 12 37 16 C40 24 44 34 52 42 C62 46 78 44 90 47 C98 49 102 56 100 63 C98 69 92 72 84 72 C72 74 58 74 48 70 C42 67 38 62 36 56 C33 48 30 38 28 30 C24 27 18 27 14 25 C11 24 9 22 10 20 Z"
          fill="url(#santa-fur)"
        />
        <path d="M50 69 C60 73 74 73 84 71 C74 75 58 75 50 69 Z" fill="#f3e6d3" opacity="0.6" />
        <path d="M33 13 C38 6 44 6 45 8 C42 12 38 14 33 14 Z" fill="url(#santa-fur-light)" />
        <path d="M35 12.5 C39 8.5 42 8 43.5 8.8 C41 11.5 38 12.8 35 13 Z" fill="#f2c3b0" />
        <circle cx="23.5" cy="16.5" r="1.9" fill="#2b1a0e" />
        <circle cx="24.1" cy="15.9" r="0.65" fill="#fff" />
        <circle cx="10.5" cy="20.5" r="2.8" fill="url(#santa-nose)" className="santa-nose" />
        <path d="M12 24 C14 25.5 17 26 19 25" fill="none" stroke="#6b4a2c" strokeWidth="0.9" strokeLinecap="round" />
        <g fill="#fbeee0" opacity="0.85">
          <circle cx="80" cy="52" r="1.6" />
          <circle cx="86" cy="50" r="1.3" />
          <circle cx="84" cy="57" r="1.5" />
          <circle cx="91" cy="55" r="1.2" />
          <circle cx="78" cy="59" r="1.1" />
        </g>
        <Band x={44} y={48} length={22} angle={-30} />
        <Band x={62} y={59} length={30} angle={76} />
        {/* The near legs, in front. */}
        <Leg d="M44 62 C38 66 30 68 24 68 C23 72 25 77 29 81" x={44} y={62} begin={`${-lead}s`} swing={12} />
        <Leg d="M88 66 C96 72 104 76 112 78 C116 80 120 84 123 88" x={88} y={66} begin={`${-lead - 0.3}s`} swing={12} />
      </g>
    </g>
  )
}

/**
 * Santa's sleigh crossing the top of the calendar once, in December (asked by the user on 21/12/2026): shaded with
 * light and shadow for some volume, galloping reindeer drawn with curves, and a "Feliz Natal!" banner pulled behind,
 * with a string of Christmas lights torn off on the way, caught on the antlers, dragged under the sleigh and wrapped around the banner. An original drawing, not a downloaded GIF: no rights to worry about, sharp on any
 * screen, and it never blocks a click.
 */
export function SantaFlyover() {
  const [flying, setFlying] = useState(shouldFly)
  if (!flying) return null
  return (
    <div className="santa-flyover" aria-hidden="true">
      <div className="santa-track" onAnimationEnd={(event) => event.target === event.currentTarget && setFlying(false)}>
                  <svg width="620" height="140" viewBox="0 0 620 140">
            <defs>
              <radialGradient id="santa-fur" cx="35%" cy="30%" r="80%">
                <stop offset="0" stopColor="#dcb487" />
                <stop offset="0.55" stopColor="#bb8f5f" />
                <stop offset="1" stopColor="#8a6440" />
              </radialGradient>
              <radialGradient id="santa-fur-light" cx="35%" cy="30%" r="80%">
                <stop offset="0" stopColor="#e2bf95" />
                <stop offset="1" stopColor="#a67c50" />
              </radialGradient>
              <radialGradient id="santa-nose" cx="35%" cy="35%" r="70%">
                <stop offset="0" stopColor="#ffb3a8" />
                <stop offset="0.45" stopColor="#ff3b30" />
                <stop offset="1" stopColor="#a3120c" />
              </radialGradient>
              <linearGradient id="santa-gold" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#fff2b0" />
                <stop offset="0.45" stopColor="#e9b93a" />
                <stop offset="1" stopColor="#9c7414" />
              </linearGradient>
              <linearGradient id="santa-sleigh" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#ff6a5c" />
                <stop offset="0.35" stopColor="#d42b22" />
                <stop offset="1" stopColor="#7d1410" />
              </linearGradient>
              <radialGradient id="santa-suit" cx="35%" cy="30%" r="75%">
                <stop offset="0" stopColor="#ff7a6e" />
                <stop offset="0.5" stopColor="#d42b22" />
                <stop offset="1" stopColor="#8c1712" />
              </radialGradient>
              <radialGradient id="santa-skin" cx="40%" cy="35%" r="70%">
                <stop offset="0" stopColor="#ffe2cc" />
                <stop offset="1" stopColor="#e9a882" />
              </radialGradient>
              <radialGradient id="santa-sack" cx="35%" cy="30%" r="80%">
                <stop offset="0" stopColor="#b07a45" />
                <stop offset="1" stopColor="#5a3416" />
              </radialGradient>
              <linearGradient id="santa-cloth" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#fffdf7" />
                <stop offset="0.6" stopColor="#fbf1dc" />
                <stop offset="1" stopColor="#e9d6ae" />
              </linearGradient>
            </defs>

            {/* The lights hanging behind the banner, then the "Feliz Natal!" banner pulled by the sleigh, waving, then the
                lights in front (drawn before the reindeer and the sleigh, so they pass behind them). */}
            <Lights segments={BACK} offset={1} />
            <path className="santa-rope" d={`M352 66 Q370 76 ${LEFT} 64`} />
            <path className="santa-banner" d={BANNER_UP}>
              <animate attributeName="d" values={`${BANNER_UP};${BANNER_DOWN};${BANNER_UP}`} dur={`${WAVE_S}s`} repeatCount="indefinite" />
            </path>
            <text className="santa-banner-text" x={LEFT + HALF} y={(TOP + BOTTOM) / 2} textAnchor="middle" dominantBaseline="central">
              Feliz Natal!
            </text>
            <Lights segments={FRONT} offset={0} />

            {/* Reins from Santa's hands to the reindeer. */}
            <path className="santa-rein" d="M276 54 Q224 62 162 70 Q104 66 46 71" />
            <Reindeer x={0} delay="0s" lead={0} />
            <Reindeer x={118} delay="-0.3s" lead={0.15} />

            <g className="santa-bob" style={{ animationDelay: '-0.6s' }}>
              {/* Sack of gifts behind Santa. */}
              <path d="M318 40 q4 -14 18 -10 q14 2 10 18 q-2 16 -16 16 q-16 -2 -12 -24 z" fill="url(#santa-sack)" />
              <rect x="322" y="22" width="12" height="12" rx="1.5" fill="#2e8b57" />
              <rect x="327" y="22" width="2.5" height="12" fill="url(#santa-gold)" />
              <rect x="334" y="27" width="11" height="10" rx="1.5" fill="#d93a2e" />
              <rect x="338.5" y="27" width="2.2" height="10" fill="url(#santa-gold)" />
              {/* Santa. */}
              <circle cx="296" cy="50" r="17" fill="url(#santa-suit)" />
              <rect x="279" y="56" width="34" height="5" fill="#2b1a0e" />
              <rect x="293" y="55.5" width="6" height="6" rx="1" fill="url(#santa-gold)" />
              <path d="M282 52 q-8 0 -8 4" className="santa-arm" />
              <circle cx="288" cy="28" r="9" fill="url(#santa-skin)" />
              <circle cx="283" cy="31" r="2.2" fill="#ff9c8a" opacity="0.6" />
              <path d="M279 30 q0 14 9 15 q9 -1 9 -15 q-4 4 -9 4 q-5 0 -9 -4 z" fill="url(#santa-cloth)" />
              <path d="M279 24 q6 -16 22 -10 l-4 10 z" fill="url(#santa-suit)" />
              <circle cx="303" cy="14" r="3.8" fill="url(#santa-cloth)" />
              <rect x="278" y="22" width="20" height="4.5" rx="2.2" fill="url(#santa-cloth)" />
              <circle cx="285" cy="28" r="1.2" fill="#2b1a0e" />
              {/* Sleigh, with a shine along the top. */}
              <path d="M262 62 h70 q14 0 16 -22 l10 2 q-2 34 -26 38 h-62 q-10 0 -8 -18 z" fill="url(#santa-sleigh)" />
              <path d="M268 67 h60" stroke="#fff" strokeOpacity="0.35" strokeWidth="2" strokeLinecap="round" />
              <path d="M262 62 h70 q14 0 16 -22" fill="none" stroke="url(#santa-gold)" strokeWidth="3.4" />
              <path className="santa-runner" d="M252 98 h92 q14 0 14 -12 M276 80 v18 M326 80 v18" />
            </g>

            {/* Gold sparkles left behind. */}
            <g className="santa-sparkles">
              <circle cx="590" cy="58" r="2.2" />
              <circle cx="600" cy="74" r="1.8" />
              <circle cx="610" cy="54" r="1.4" />
              <circle cx="616" cy="68" r="1.2" />
            </g>
          </svg>
      </div>
    </div>
  )
}
