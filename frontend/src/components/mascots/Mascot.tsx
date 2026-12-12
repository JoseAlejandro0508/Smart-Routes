// src/components/mascots/Mascot.tsx
// Un bichito suelto del login, reutilizable en cualquier parte de la app.
// Mismas formas, gradientes y gestos que la escena de auth; el viewBox recorta
// a cada personaje para poder usarlo a cualquier tamaño sin arrastrar la escena.
import { useEffect, useId, useRef, type CSSProperties, type RefObject } from 'react'
import { Brillo, Eyes } from './parts'

export type MascotVariant = 'amarillo' | 'morado' | 'coral' | 'turquesa' | 'azul' | 'rosa'

interface VariantSpec {
  viewBox: string
  gradient: { x1: number; y1: number; x2: number; y2: number; from: string; to: string }
  duration: string
  delay: string
}

const VARIANTS: Record<MascotVariant, VariantSpec> = {
  amarillo: {
    viewBox: '170 90 150 320',
    gradient: { x1: 180, y1: 100, x2: 310, y2: 400, from: '#F7C860', to: '#F2B63C' },
    duration: '6.4s',
    delay: '-0.6s',
  },
  morado: {
    viewBox: '45 104 130 316',
    gradient: { x1: 55, y1: 160, x2: 165, y2: 410, from: '#A091EE', to: '#8F7EE8' },
    duration: '5.6s',
    delay: '-2.4s',
  },
  coral: {
    viewBox: '305 120 135 300',
    gradient: { x1: 315, y1: 130, x2: 430, y2: 410, from: '#F47E7B', to: '#F0625F' },
    duration: '7.1s',
    delay: '-3.9s',
  },
  turquesa: {
    viewBox: '32 285 234 175',
    gradient: { x1: 42, y1: 296, x2: 256, y2: 448, from: '#57D3B4', to: '#3FC9A4' },
    duration: '5.1s',
    delay: '-1.5s',
  },
  azul: {
    viewBox: '195 320 135 185',
    gradient: { x1: 205, y1: 330, x2: 320, y2: 495, from: '#6BA0F5', to: '#4D8AF0' },
    duration: '6.8s',
    delay: '-4.4s',
  },
  rosa: {
    viewBox: '285 365 135 160',
    gradient: { x1: 295, y1: 375, x2: 410, y2: 515, from: '#F8B9D2', to: '#F5A8C6' },
    duration: '5.9s',
    delay: '-2.9s',
  },
}

/** Mira al cursor con cada pupila, igual que la escena del login. */
function useEyeTracking(svgRef: RefObject<SVGSVGElement | null>, enabled: boolean) {
  useEffect(() => {
    const svg = svgRef.current
    if (!enabled || !svg) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return

    const pupils = Array.from(svg.querySelectorAll<SVGGElement>('.pupil')).map((el) => ({
      el,
      cx: Number(el.dataset.cx ?? 0),
      cy: Number(el.dataset.cy ?? 0),
    }))

    const MAX = 5
    let raf = 0
    const onMove = (event: PointerEvent) => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        // jsdom no implementa getScreenCTM/DOMPoint: sin matriz, no hay seguimiento.
        if (typeof svg.getScreenCTM !== 'function' || typeof DOMPoint === 'undefined') return
        const ctm = svg.getScreenCTM()
        if (!ctm) return
        const cursor = new DOMPoint(event.clientX, event.clientY).matrixTransform(ctm.inverse())
        for (const { el, cx, cy } of pupils) {
          const dx = cursor.x - cx
          const dy = cursor.y - cy
          const dist = Math.hypot(dx, dy) || 1
          el.style.setProperty('--pupil-dx', `${((dx / dist) * MAX).toFixed(2)}px`)
          el.style.setProperty('--pupil-dy', `${((dy / dist) * MAX).toFixed(2)}px`)
        }
      })
    }

    window.addEventListener('pointermove', onMove, { passive: true })
    return () => {
      window.removeEventListener('pointermove', onMove)
      cancelAnimationFrame(raf)
    }
  }, [enabled, svgRef])
}

function shapes(variant: MascotVariant, fill: string) {
  switch (variant) {
    case 'amarillo':
      return (
        <>
          <rect x="180" y="100" width="130" height="300" rx="65" fill={fill} stroke="#D89F2A" strokeWidth="2" />
          <Eyes cx1={222} cx2={262} cy={195} bodyFill={fill} />
          <Brillo cx={206} cy={148} rx={20} ry={36} />
          <rect className="mouth-talk" style={{ animationDuration: '6s', animationDelay: '-0.5s' }} x="230" y="238" width="26" height="11" rx="5.5" fill="#2B2523" />
        </>
      )
    case 'morado':
      return (
        <>
          <path d="M90 168 L80 122" stroke="#7A66D6" strokeWidth="6" strokeLinecap="round" />
          <path d="M135 168 L148 114" stroke="#7A66D6" strokeWidth="6" strokeLinecap="round" />
          <rect x="55" y="160" width="110" height="250" rx="55" fill={fill} stroke="#7A66D6" strokeWidth="2" />
          <Eyes cx1={90} cx2={130} cy={255} r={15} bodyFill={fill} />
          <Brillo cx={83} cy={202} rx={16} ry={32} />
          <rect className="mouth-talk" style={{ animationDuration: '7s', animationDelay: '-2.8s' }} x="97" y="292" width="24" height="10" rx="5" fill="#2B2523" />
        </>
      )
    case 'coral':
      return (
        <>
          <rect x="315" y="130" width="115" height="280" rx="57" fill={fill} stroke="#D94F4C" strokeWidth="2" />
          <Eyes cx1={352} cx2={394} cy={235} bodyFill={fill} />
          <Brillo cx={344} cy={172} rx={18} ry={34} />
          <circle className="mouth-pop" style={{ animationDuration: '9s', animationDelay: '-1.7s' }} cx="373" cy="282" r="11" fill="#2B2523" />
        </>
      )
    case 'turquesa':
      return (
        <>
          {/* El contorno de la nube va detrás de los rellenos: la línea solo
              se ve en la silueta exterior, no en los solapes internos. */}
          <circle cx="95" cy="395" r="53" fill="none" stroke="#2FB28E" strokeWidth="2" />
          <circle cx="148" cy="362" r="67" fill="none" stroke="#2FB28E" strokeWidth="2" />
          <circle cx="205" cy="398" r="51" fill="none" stroke="#2FB28E" strokeWidth="2" />
          <circle cx="95" cy="395" r="52" fill={fill} />
          <circle cx="148" cy="362" r="66" fill={fill} />
          <circle cx="205" cy="398" r="50" fill={fill} />
          <Eyes cx1={132} cx2={168} cy={375} r={14} bodyFill={fill} />
          <Brillo cx={124} cy={332} rx={18} ry={16} />
          <circle className="mascot-mouth" cx="150" cy="402" r="7" fill="#2B2523" />
        </>
      )
    case 'azul':
      return (
        <>
          <rect x="205" y="330" width="115" height="165" rx="52" fill={fill} stroke="#3B74D9" strokeWidth="2" />
          <Eyes cx1={242} cx2={280} cy={400} bodyFill={fill} />
          <Brillo cx={232} cy={366} rx={16} ry={28} />
          <path className="mouth-smile" style={{ animationDuration: '7.5s', animationDelay: '-3.3s' }} d="M248 440 Q262 452 276 440" stroke="#2B2523" strokeWidth="5" strokeLinecap="round" fill="none" />
        </>
      )
    case 'rosa':
      return (
        <>
          <rect x="295" y="375" width="115" height="140" rx="55" fill={fill} stroke="#E28FAF" strokeWidth="2" />
          <Eyes cx1={330} cx2={368} cy={430} r={14} bodyFill={fill} />
          <Brillo cx={320} cy={408} rx={15} ry={26} />
          <rect className="mouth-talk" style={{ animationDuration: '8s', animationDelay: '-4.1s' }} x="336" y="462" width="22" height="9" rx="4.5" fill="#2B2523" />
        </>
      )
  }
}

interface MascotProps {
  variant: MascotVariant
  /** Clases de tamaño (h-*, w-*). El SVG mantiene su proporción. */
  className?: string
  style?: CSSProperties
  /** Sigue al cursor con las pupilas (solo puntero fino y sin reduced motion). */
  tracking?: boolean
  /** Una sola tinta: negra en claro y verde en oscuro (la define el CSS del tema). */
  mono?: boolean
}

/** Bichito decorativo: siempre aria-hidden, nunca captura el puntero. */
export function Mascot({ variant, className, style, tracking = false, mono = false }: MascotProps) {
  const spec = VARIANTS[variant]
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const gradientId = `mascot-${variant}-${uid}`
  const fill = `url(#${gradientId})`
  const svgRef = useRef<SVGSVGElement>(null)
  useEyeTracking(svgRef, tracking)

  return (
    <svg
      ref={svgRef}
      viewBox={spec.viewBox}
      className={`auth-eyes mascot overflow-visible ${mono ? 'mascot--mono' : ''} ${className ?? ''}`}
      style={style}
      aria-hidden="true"
      focusable="false"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient
          id={gradientId}
          gradientUnits="userSpaceOnUse"
          x1={spec.gradient.x1}
          y1={spec.gradient.y1}
          x2={spec.gradient.x2}
          y2={spec.gradient.y2}
        >
          <stop offset="0" stopColor={spec.gradient.from} />
          <stop offset="1" stopColor={spec.gradient.to} />
        </linearGradient>
      </defs>
      <g className="blob" style={{ animationDuration: spec.duration, animationDelay: spec.delay }}>
        {shapes(variant, fill)}
      </g>
    </svg>
  )
}
