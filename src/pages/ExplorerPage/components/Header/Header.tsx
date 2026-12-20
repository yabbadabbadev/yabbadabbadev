import type React from 'react'

import './Header.css'

// DEC-003: /upload permanece accesible por URL directa sin enlace visible en Header.
export const Header = (): React.ReactElement => {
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
