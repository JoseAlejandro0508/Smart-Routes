import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ReportChart } from './ReportChart'

describe('ReportChart', () => {
  it('expone el gráfico con un nombre accesible cuando hay datos', () => {
    render(
      <ReportChart
        columns={['Centro', 'Entregas']}
        rows={[{ Centro: 'Centro Habana', Entregas: 12 }]}
        title="Entregas por centro"
      />,
    )

    expect(screen.getByRole('img', { name: 'Entregas por centro' })).toBeInTheDocument()
  })

  it('muestra estado vacío cuando no hay valores numéricos', () => {
    render(<ReportChart columns={['Centro']} rows={[{ Centro: 'Centro Habana' }]} />)

    expect(screen.getByText('No hay datos numéricos para graficar.')).toBeInTheDocument()
  })
})