import { useEffect, useRef, useState } from 'react'
import { todayIso } from '../lib/format'
import { isFireworksTime, newYearOf } from '../lib/season'

const SEEN_KEY = 'guias.fireworksSeen'
/** Whole show, in seconds: fireworks, the finale, the "Feliz 2027!" written in sparks and the sky fading out. */
const SHOW_S = 6.6
const GRAVITY = 70

type Kind = 'peony' | 'ring' | 'willow' | 'palm' | 'crackle'
type Launch = { at: number; x: number; y: number; kind: Kind; colors: string[] }

const GOLD = '#ffd36b'
const RED = '#ff5a5f'
const PINK = '#ff7ad9'
const BLUE = '#6ab8ff'
const GREEN = '#6cf2a6'
const VIOLET = '#b48cff'
const WHITE = '#fff6dc'

/**
 * The show (asked on 26/12/2026, in the style of a theme park's night show; no castle or anything of theirs): a few
 * single shells, building up, a finale with many at once, then a last shell over the middle whose sparks write the
 * greeting. `x` and `y` are fractions of the sky; `at` is when the rocket leaves the ground.
 */
const SCRIPT: Launch[] = [
  { at: 0.1, x: 0.24, y: 0.34, kind: 'peony', colors: [RED, GOLD] },
  { at: 0.35, x: 0.76, y: 0.3, kind: 'ring', colors: [BLUE] },
  // Finale, going straight into the greeting (the single shells with the gold "sun" and the heart were left out on
  // 26/12/2026: the show felt long).
  ...[0.08, 0.92, 0.22, 0.78, 0.36, 0.64, 0.15, 0.85, 0.3, 0.7].map(
    (x, index): Launch => ({
      at: 0.6 + index * 0.1,
      x,
      y: 0.22 + ((index * 7) % 5) * 0.035,
      kind: (['peony', 'crackle', 'ring', 'palm'] as Kind[])[index % 4],
      colors: [[RED, GOLD], [WHITE], [BLUE, VIOLET], [GOLD], [GREEN, WHITE], [PINK]][index % 6],
    }),
  ),
  { at: 2.6, x: 0.1, y: 0.3, kind: 'willow', colors: [GOLD] },
  { at: 2.7, x: 0.9, y: 0.3, kind: 'willow', colors: [GOLD] },
]
/** The shell that writes the greeting. */
const GREETING_LAUNCH = 1.1
const GREETING_BURST = 1.9
const GREETING_FORM_S = 1.1
const GREETING_FALL = 4.9

type Spark = {
  x: number
  y: number
  vx: number
  vy: number
  age: number
  life: number
  color: string
  drag: number
  gravity: number
  width: number
  trail: number[]
  trailLength: number
  flicker: boolean
}
type Rocket = { launch: Launch; fromX: number; toX: number; toY: number; start: number; duration: number; burst: (now: number) => void }
type Letter = { x: number; y: number; tx: number; ty: number; phase: number; color: string; vx: number; vy: number; bend: number }

export function FireworksShow() {
  const [showing, setShowing] = useState(shouldShow)
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (!showing || !canvas.current) return
    return runShow(canvas.current, () => setShowing(false))
  }, [showing])

  if (!showing) return null
  return (
    <div className="fireworks-show" aria-hidden="true">
      <canvas ref={canvas} />
    </div>
  )
}

/** Once per browser session, only from January 1st to 8th and never for who asked the system for less motion. */
function shouldShow(): boolean {
  if (!isFireworksTime(todayIso())) return false
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false
  try {
    if (sessionStorage.getItem(SEEN_KEY)) return false
    sessionStorage.setItem(SEEN_KEY, '1')
  } catch {
    // no session storage: show it anyway
  }
  return true
}

function runShow(canvas: HTMLCanvasElement, done: () => void): () => void {
  const context = canvas.getContext('2d')
  if (!context) {
    done()
    return () => {}
  }
  const ctx = context
  const ratio = Math.min(window.devicePixelRatio || 1, 2)
  const width = canvas.clientWidth
  const height = canvas.clientHeight
  canvas.width = Math.round(width * ratio)
  canvas.height = Math.round(height * ratio)
  ctx.scale(ratio, ratio)
  const scale = Math.max(0.55, Math.min(1.2, width / 1100, height / 300))

  const sparks: Spark[] = []
  const rockets: Rocket[] = []
  const flashes: { x: number; y: number; at: number; color: string }[] = []
  let letters: Letter[] = []
  let greetingPoints: [number, number][] = []
  const greeting = `Feliz ${newYearOf(todayIso())}!`
  const greetingY = height * 0.4

  // The greeting's dots are read from the text drawn once, out of sight, in the system's font.
  let cancelled = false
  void (document.fonts?.load(`700 64px Manrope`) ?? Promise.resolve()).then(() => {
    if (!cancelled) greetingPoints = textPoints(greeting, width, height, greetingY)
  })

  function spark(x: number, y: number, angle: number, speed: number, color: string, extra: Partial<Spark> = {}) {
    sparks.push({
      x,
      y,
      vx: Math.cos(angle) * speed * scale,
      vy: Math.sin(angle) * speed * scale,
      age: 0,
      life: 1.4 + Math.random() * 0.5,
      color,
      drag: 1.7,
      gravity: GRAVITY,
      width: 1.8,
      trail: [],
      trailLength: 4,
      flicker: false,
      ...extra,
    })
  }

  function burst(x: number, y: number, kind: Kind, colors: string[], now: number) {
    const pick = (index: number) => colors[index % colors.length]
    flashes.push({ x, y, at: now, color: colors[0] })
    if (kind === 'peony') {
      for (let i = 0; i < 120; i++) spark(x, y, Math.random() * Math.PI * 2, 60 + Math.random() * 170, pick(i))
    } else if (kind === 'ring') {
      for (let i = 0; i < 72; i++) spark(x, y, (i / 72) * Math.PI * 2, 190, pick(0), { life: 1.5 })
      if (colors.length > 1) for (let i = 0; i < 40; i++) spark(x, y, (i / 40) * Math.PI * 2, 95, pick(1), { life: 1.3 })
    } else if (kind === 'willow') {
      for (let i = 0; i < 90; i++) {
        spark(x, y, Math.random() * Math.PI * 2, 70 + Math.random() * 120, GOLD, {
          life: 2.6 + Math.random() * 0.8,
          drag: 1.3,
          gravity: 42,
          width: 1.5,
          trailLength: 12,
        })
      }
    } else if (kind === 'palm') {
      for (let arm = 0; arm < 9; arm++) {
        const angle = (arm / 9) * Math.PI * 2 + Math.random() * 0.2
        for (let i = 0; i < 7; i++) spark(x, y, angle, 110 + i * 22, pick(arm), { width: 2.6, life: 1.8, trailLength: 7 })
      }
    } else {
      // crackle
      for (let i = 0; i < 90; i++) {
        spark(x, y, Math.random() * Math.PI * 2, 40 + Math.random() * 150, pick(i), { flicker: true, width: 1.6, life: 1.2 + Math.random() * 0.6 })
      }
    }
  }

  function launch(item: Launch, now: number, onBurst?: (at: number) => void) {
    const toX = item.x * width
    const toY = item.y * height
    rockets.push({
      launch: item,
      fromX: toX + (Math.random() - 0.5) * 60,
      toX,
      toY,
      start: now,
      duration: 0.75 + Math.random() * 0.2,
      burst: onBurst ?? ((at) => burst(toX, toY, item.kind, item.colors, at)),
    })
  }

  function writeGreeting(now: number) {
    const x = width / 2
    flashes.push({ x, y: greetingY, at: now, color: GOLD })
    // a quick gold burst around the letters as they form
    for (let i = 0; i < 70; i++) spark(x, greetingY, Math.random() * Math.PI * 2, 120 + Math.random() * 160, GOLD, { life: 1.1 })
    letters = greetingPoints.map(([tx, ty]) => ({
      x,
      y: greetingY,
      tx,
      ty,
      phase: Math.random() * Math.PI * 2,
      color: Math.random() < 0.2 ? WHITE : GOLD,
      vx: 0,
      vy: 0,
      bend: (Math.random() - 0.5) * 80,
    }))
  }

  const pending = [...SCRIPT].sort((a, b) => a.at - b.at)
  let greetingLaunched = false
  let started: number | null = null
  let last = 0
  let frame = 0

  function tick(time: number) {
    if (started === null) {
      started = time
      last = time
    }
    const now = (time - started) / 1000
    const dt = Math.min(0.05, (time - last) / 1000)
    last = time

    while (pending.length && pending[0].at <= now) launch(pending.shift()!, now)
    if (!greetingLaunched && now >= GREETING_LAUNCH) {
      greetingLaunched = true
      launch({ at: now, x: 0.5, y: greetingY / height, kind: 'peony', colors: [GOLD] }, now, writeGreeting)
      rockets[rockets.length - 1].duration = GREETING_BURST - GREETING_LAUNCH
    }

    ctx.clearRect(0, 0, width, height)
    ctx.globalCompositeOperation = 'lighter'

    // flashes of light where a shell opens
    for (let i = flashes.length - 1; i >= 0; i--) {
      const flash = flashes[i]
      const age = now - flash.at
      if (age > 0.35) {
        flashes.splice(i, 1)
        continue
      }
      const radius = 90 * scale
      const glow = ctx.createRadialGradient(flash.x, flash.y, 0, flash.x, flash.y, radius)
      glow.addColorStop(0, withAlpha(flash.color, 0.35 * (1 - age / 0.35)))
      glow.addColorStop(1, withAlpha(flash.color, 0))
      ctx.fillStyle = glow
      ctx.fillRect(flash.x - radius, flash.y - radius, radius * 2, radius * 2)
    }

    // rockets going up, leaving a few sparks behind
    for (let i = rockets.length - 1; i >= 0; i--) {
      const rocket = rockets[i]
      const t = Math.min(1, (now - rocket.start) / rocket.duration)
      const eased = 1 - (1 - t) * (1 - t)
      const x = rocket.fromX + (rocket.toX - rocket.fromX) * eased
      const y = height + 10 + (rocket.toY - height - 10) * eased
      spark(x, y, Math.PI / 2 + (Math.random() - 0.5) * 0.6, 20 + Math.random() * 30, WHITE, { life: 0.35, width: 1.2, trailLength: 2 })
      ctx.fillStyle = WHITE
      ctx.beginPath()
      ctx.arc(x, y, 2 * scale, 0, Math.PI * 2)
      ctx.fill()
      if (t >= 1) {
        rockets.splice(i, 1)
        rocket.burst(now)
      }
    }

    // sparks
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i]
      s.age += dt
      if (s.age >= s.life) {
        sparks.splice(i, 1)
        continue
      }
      s.trail.push(s.x, s.y)
      if (s.trail.length > s.trailLength * 2) s.trail.splice(0, 2)
      const slow = Math.exp(-s.drag * dt)
      s.vx *= slow
      s.vy = s.vy * slow + s.gravity * scale * dt
      s.x += s.vx * dt
      s.y += s.vy * dt
      let alpha = 1 - (s.age / s.life) ** 2
      if (s.flicker && s.age > s.life * 0.35) alpha *= Math.random() < 0.5 ? 1 : 0.15
      ctx.strokeStyle = withAlpha(s.color, alpha * 0.55)
      ctx.lineWidth = s.width * scale
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(s.trail[0], s.trail[1])
      ctx.lineTo(s.x, s.y)
      ctx.stroke()
      ctx.fillStyle = withAlpha(s.color, alpha)
      ctx.beginPath()
      ctx.arc(s.x, s.y, s.width * 0.75 * scale, 0, Math.PI * 2)
      ctx.fill()
    }

    // the greeting: the sparks fly to the letters, twinkle, then fall away like the end of a shell
    if (letters.length) {
      const formed = Math.min(1, (now - GREETING_BURST) / GREETING_FORM_S)
      const eased = 1 - (1 - formed) ** 3
      const falling = now > GREETING_FALL
      const fade = falling ? Math.max(0, 1 - (now - GREETING_FALL) / 1.2) : 1
      for (const letter of letters) {
        if (falling) {
          letter.vy += GRAVITY * 0.6 * scale * dt
          letter.tx += letter.vx * dt
          letter.ty += letter.vy * dt
          letter.x = letter.tx
          letter.y = letter.ty
        } else {
          const arc = Math.sin(eased * Math.PI) * letter.bend * scale
          letter.x = width / 2 + (letter.tx - width / 2) * eased + arc
          letter.y = greetingY + (letter.ty - greetingY) * eased - arc * 0.5
          letter.vx = (Math.random() - 0.5) * 12
        }
        const twinkle = 0.65 + 0.35 * Math.sin(now * 9 + letter.phase)
        const alpha = fade * twinkle
        ctx.fillStyle = withAlpha(letter.color, alpha * 0.25)
        ctx.beginPath()
        ctx.arc(letter.x, letter.y, 3.6 * scale, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = withAlpha(letter.color, alpha)
        ctx.beginPath()
        ctx.arc(letter.x, letter.y, 1.5 * scale, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    ctx.globalCompositeOperation = 'source-over'
    if (now >= SHOW_S) {
      done()
      return
    }
    frame = requestAnimationFrame(tick)
  }

  frame = requestAnimationFrame(tick)
  return () => {
    cancelled = true
    cancelAnimationFrame(frame)
  }
}

/** The dots that draw the text, centered on the sky. */
function textPoints(text: string, width: number, height: number, centerY: number): [number, number][] {
  const size = Math.min(height * 0.3, width / 6.8)
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(width)
  canvas.height = Math.ceil(height)
  const ctx = canvas.getContext('2d')
  if (!ctx) return []
  ctx.fillStyle = '#fff'
  ctx.font = `700 ${size}px Manrope, system-ui, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, width / 2, centerY)
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data
  const step = Math.max(3, Math.round(size / 16))
  const points: [number, number][] = []
  for (let y = 0; y < canvas.height; y += step) {
    for (let x = 0; x < canvas.width; x += step) {
      if (data[(y * canvas.width + x) * 4 + 3] > 128) points.push([x + (Math.random() - 0.5), y + (Math.random() - 0.5)])
    }
  }
  return points
}

function withAlpha(hex: string, alpha: number): string {
  const value = parseInt(hex.slice(1), 16)
  return `rgba(${value >> 16}, ${(value >> 8) & 255}, ${value & 255}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`
}
