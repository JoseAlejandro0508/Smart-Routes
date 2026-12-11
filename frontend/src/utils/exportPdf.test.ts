import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  capture: vi.fn(),
  save: vi.fn(),
  addImage: vi.fn(),
  addPage: vi.fn(),
  setFont: vi.fn(),
  setFontSize: vi.fn(),
  setTextColor: vi.fn(),
  text: vi.fn(),
  splitTextToSize: vi.fn((text: string) => [text]),
}))

vi.mock('html2canvas-pro', () => ({ default: mocks.capture }))
vi.mock('jspdf', () => ({
  jsPDF: class {
    internal = { pageSize: { getWidth: () => 210, getHeight: () => 297 } }
    addImage = mocks.addImage
    addPage = mocks.addPage
    save = mocks.save
    setFont = mocks.setFont
    setFontSize = mocks.setFontSize
    setTextColor = mocks.setTextColor
    text = mocks.text
    splitTextToSize = mocks.splitTextToSize
  },
}))

import { exportElementToPdf } from './exportPdf'

describe('exportElementToPdf', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.capture.mockResolvedValue({
      width: 400,
      height: 200,
      toDataURL: () => 'data:image/png;base64,test',
    })
  })

  it('captura el contenido y guarda un archivo PDF', async () => {
    const element = document.createElement('section')

    await exportElementToPdf(element, {
      title: 'Reporte semanal',
      subtitle: 'Resumen operativo',
      filename: 'reporte semanal',
    })

    expect(mocks.capture).toHaveBeenCalledWith(element, expect.objectContaining({ scale: 2 }))
    expect(mocks.addImage).toHaveBeenCalledWith('data:image/png;base64,test', 'PNG', 12, expect.any(Number), 186, 93)
    expect(mocks.save).toHaveBeenCalledWith('reporte semanal.pdf')
  })
})