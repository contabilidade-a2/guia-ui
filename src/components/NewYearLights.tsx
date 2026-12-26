const SPACING = 34
const COUNT = 114 // 3876 px: enough for a 4K window; the rest is cut
const WIDTH = SPACING * COUNT
const WIRE = `M0 6${' q17 9 34 0'.repeat(COUNT)}`

/** Small deterministic "random" numbers, so every bulb keeps its own rhythm on every load. */
function noise(index: number, salt: number): number {
  const value = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453
  return value - Math.floor(value)
}

/**
 * String of round warm-white bulbs under the top bar, each twinkling at its own pace, seen only in the New Year season
 * (newyear.css; asked on 26/12/2026 in place of the colored Christmas lights).
 */
export function NewYearLights() {
  return (
    <div className="newyear-only newyear-lights" aria-hidden="true">
      <svg width={WIDTH} height="30" viewBox={`0 0 ${WIDTH} 30`}>
        <defs>
          <radialGradient id="newyear-bulb" cx="40%" cy="38%" r="60%">
            <stop offset="0" stopColor="#fffaf0" />
            <stop offset="0.45" stopColor="#ffe2a8" />
            <stop offset="1" stopColor="#f2b85b" />
          </radialGradient>
          <radialGradient id="newyear-glow">
            <stop offset="0" stopColor="#ffd58a" stopOpacity="0.75" />
            <stop offset="1" stopColor="#ffd58a" stopOpacity="0" />
          </radialGradient>
        </defs>
        <path className="newyear-wire" d={WIRE} />
        {Array.from({ length: COUNT }, (_, index) => {
          const x = SPACING * index + SPACING / 2
          const style = { animationDelay: `${(-noise(index, 1) * 3).toFixed(2)}s`, animationDuration: `${(1.8 + noise(index, 2) * 1.6).toFixed(2)}s` }
          return (
            <g key={x} transform={`translate(${x} 0)`}>
              <line className="newyear-wire" x1="0" y1="10.5" x2="0" y2="14" />
              <g className="newyear-bulb" style={style}>
                <circle cy="19" r="10" fill="url(#newyear-glow)" />
                <circle cy="19" r="4.6" fill="url(#newyear-bulb)" />
              </g>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
