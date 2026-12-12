import { render, screen } from '@testing-library/react'
import { expect, describe, it } from 'vitest'

import { Header } from '../ExplorerPage/components/Header/Header'

describe('Header Component', () => {
  it('renders the Indiana Jones styled Jump Around heading without upload link or photo count', () => {
    render(<Header />)

    const heading = screen.getByRole('heading', {
      name: 'Jump Around',
      level: 1,
    })
    expect(heading).toBeInTheDocument()
    expect(heading).toHaveClass('explorer-logo-title')
    expect(heading).toHaveAttribute('data-text', 'Jump Around')
    expect(
      screen.queryByRole('link', { name: 'Cargar Foto' }),
    ).not.toBeInTheDocument()
    expect(screen.queryByText(/fotos capturadas/i)).not.toBeInTheDocument()
  })
})
