// src/components/mascots/parts.tsx
// Piezas compartidas de los bichitos: ojos (con pupila/parpadeo) y brillo.
// Las usa la escena del login y cualquier mascota suelta del shell.

export function Eyes({
  cx1,
  cx2,
  cy,
  r = 16,
  // Relleno del párpado: usa el MISMO gradiente (userSpaceOnUse) que el
  // cuerpo → el párpado toma el color exacto del punto donde reposa y
  // desaparece por completo contra el cuerpo
  bodyFill,
}: {
  cx1: number
  cx2: number
  cy: number
  r?: number
  bodyFill: string
}) {
  return (
    <g>
      {/* ojo blanco (siempre visible: quien cubre es el párpado) */}
      <circle className="eye-white" cx={cx1} cy={cy} r={r} fill="#fff" />
      <circle className="eye-white" cx={cx2} cy={cy} r={r} fill="#fff" />
      {/* pupila = grupo (pupila + brillo). data-cx/data-cy publican su
          centro en coords del viewBox para el cálculo del vector */}
      <g className="pupil" data-cx={cx1 + 4} data-cy={cy + 3}>
        <circle cx={cx1 + 4} cy={cy + 3} r={r * 0.6} fill="#2B2523" />
        <circle cx={cx1 + 1.5} cy={cy - 1} r={r * 0.15} fill="#fff" />
      </g>
      <g className="pupil" data-cx={cx2 + 4} data-cy={cy + 3}>
        <circle cx={cx2 + 4} cy={cy + 3} r={r * 0.6} fill="#2B2523" />
        <circle cx={cx2 + 1.5} cy={cy - 1} r={r * 0.15} fill="#fff" />
      </g>
      {/* párpado: mismo gradiente del cuerpo; reposa arriba (invisible)
          y baja a cubrir el ojo al cerrarse. r+0.5 para no dejar halo */}
      <circle className="eyelid" cx={cx1} cy={cy} r={r + 0.5} fill={bodyFill} />
      <circle className="eyelid" cx={cx2} cy={cy} r={r + 0.5} fill={bodyFill} />
    </g>
  )
}

// Elipsito de brillo: luz simulada en el hombro superior-izquierdo.
// Se dibuja DESPUÉS de los ojos: si el párpado en reposo lo solapa,
// el brillo lo tapa y la zona queda idéntica al cuerpo con brillo.
export function Brillo({ cx, cy, rx, ry }: { cx: number; cy: number; rx: number; ry: number }) {
  return <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="#fff" opacity="0.25" />
}
