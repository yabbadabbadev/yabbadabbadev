import type React from 'react'

import { version } from '../../../../package.json'

import './VersionBadge.css'

const VERSION_LABEL = `v${version}`

export const VersionBadge: React.FC = () => {
  return (
    <span className="version-badge" title={`Versión ${VERSION_LABEL}`}>
      {VERSION_LABEL}
    </span>
  )
}
