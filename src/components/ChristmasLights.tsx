const COLORS = ['#f04438', '#f5c542', '#4ade80', '#60a5fa']
const SPACING = 60
const COUNT = 64 // 3840 px: enough for a 4K window; the rest is cut
const WIDTH = SPACING * COUNT
const TWINKLE_STEP_S = 0.6

const WIRE = `M0 5${' q30 10 60 0'.repeat(COUNT)}`

/** String of lights under the top bar, seen only in the Christmas season (christmas.css). */
export function ChristmasLights() {
  return (
    <div className="christmas-only christmas-lights" aria-hidden="true">
      <svg width={WIDTH} height="30" viewBox={`0 0 ${WIDTH} 30`}>
        <path className="christmas-wire" d={WIRE} />
        {Array.from({ length: COUNT }, (_, index) => {
          const x = SPACING * index + SPACING / 2
          const color = index % COLORS.length
          return (
            <g key={x} transform={`translate(${x} 0)`}>
              <rect className="christmas-socket" x="-2.5" y="11" width="5" height="5" rx="1" />
              <g className="christmas-bulb" style={{ animationDelay: `${color * TWINKLE_STEP_S}s` }}>
                <circle cy="21" r="9" fill={COLORS[color]} opacity="0.28" />
                <ellipse cy="21" rx="4.2" ry="6.2" fill={COLORS[color]} />
                <ellipse cx="-1.4" cy="18.5" rx="1.2" ry="2" fill="#fff" opacity="0.6" />
              </g>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
