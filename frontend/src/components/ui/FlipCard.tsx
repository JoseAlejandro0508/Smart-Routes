// src/components/ui/FlipCard.tsx
// From Uiverse.io by suleymanlaarabidev - https://uiverse.io/suleymanlaarabidev/perfect-husky-88
// MIT License, Copyright (c) suleymanlaarabidev (Suleyman Laarabi)
//
// Tarjeta que se voltea al pasar el cursor: la cara frontal se colapsa y la
// trasera aparece girada. Portado a React + Tailwind conservando la animación
// original (escala en hover, cambio de color y transición de 400 ms), con el
// grupo de hover renombrado a `flip` para no colisionar con otros `group`.
import type { ReactNode } from 'react'

export interface FlipCardProps {
  /** Contenido visible en reposo. */
  front: ReactNode
  /** Contenido que aparece al pasar el cursor. */
  back: ReactNode
  /** Clases extra para posicionar la tarjeta donde se use. */
  className?: string
}

export function FlipCard({ front, back, className = '' }: FlipCardProps) {
  return (
    <div
      className={`group/flip h-[254px] w-[190px] cursor-pointer rounded-[10px] bg-[rgb(103,225,255)] text-[30px] font-black shadow-[0px_0px_10px_5px_rgba(0,0,0,0.705)] transition-all duration-[400ms] hover:scale-[1.2] hover:rounded-[15px] hover:bg-[rgb(103,151,255)] ${className}`}
    >
      {/* Cara frontal: ocupa toda la tarjeta y se colapsa en hover. */}
      <div className="flex h-full w-full items-center justify-center rounded-[15px] opacity-100 transition-all duration-[400ms] group-hover/flip:h-0 group-hover/flip:opacity-0">
        {front}
      </div>
      {/* Cara trasera: nace girada y oculta; aparece en hover. */}
      <div className="flex h-0 w-full rotate-90 -scale-100 items-center justify-center rounded-[15px] text-[0px] opacity-0 transition-all duration-[400ms] group-hover/flip:h-full group-hover/flip:rotate-0 group-hover/flip:scale-100 group-hover/flip:text-[1.8rem] group-hover/flip:opacity-100">
        {back}
      </div>
    </div>
  )
}
