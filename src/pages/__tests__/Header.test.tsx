import { render, screen } from '@testing-library/react'
import { Header } from '../ExplorerPage/components/Header/Header'
import { expect, describe, it } from 'vitest'

describe('Header Component', () => {
  it('renders only the Alex Fuentes heading without upload link or photo count', () => {
    render(<Header />)

    expect(screen.getByRole('heading', { name: 'Alex Fuentes', level: 1 })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Cargar Foto' })).not.toBeInTheDocument()
    expect(screen.queryByText(/fotos capturadas/i)).not.toBeInTheDocument()
  })
})
