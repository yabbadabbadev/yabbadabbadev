import type { ReactElement } from 'react'

import './Header.css'

export const Header = (): ReactElement => {
  return (
    <header className="explorer-header">
      <h1
        className="explorer-logo-title"
        data-text="Jump Around"
        aria-label="Jump Around"
      >
        Jump Around
      </h1>
    </header>
  )
}
