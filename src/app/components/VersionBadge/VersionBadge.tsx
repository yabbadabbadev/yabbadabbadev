import type React from 'react'

import { version } from '../../../../package.json'

import './VersionBadge.css'

const VERSION_LABEL = `v${version}`

export const VersionBadge = (): React.ReactElement => {
  return <span className="version-badge">{VERSION_LABEL}</span>
}
