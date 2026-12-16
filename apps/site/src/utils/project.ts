// Where the project lives and what it has shipped: the header's version link
// and every footer read from here, so a release or a new policy page updates
// them all at once.
import rollerPkg from '../../../../packages/roller/package.json'

export const REPO_URL = 'https://github.com/RANDSUM/randsum'

/** The engine's published version; the family versions with it. */
export const ROLLER_VERSION: string = rollerPkg.version

/** The GitHub release for this version of the roller. */
export const RELEASE_URL: string = `${REPO_URL}/releases/tag/${encodeURIComponent(
  `@randsum/roller@${ROLLER_VERSION}`
)}`

interface ProjectLink {
  readonly label: string
  readonly href: string
}

/** The project's paperwork, in the order a footer lists it. */
export const projectLinks = (siteOrigin = ''): readonly ProjectLink[] => [
  { label: 'GitHub', href: REPO_URL },
  { label: 'npm', href: 'https://www.npmjs.com/org/randsum' },
  { label: 'Releases', href: `${REPO_URL}/releases` },
  { label: 'Security', href: `${REPO_URL}/security/policy` },
  { label: 'License', href: `${REPO_URL}/blob/main/LICENSE` },
  { label: 'Privacy', href: `${siteOrigin}/privacy/` },
  { label: 'About', href: `${siteOrigin}/welcome/about/` },
  { label: 'Report a problem', href: `${REPO_URL}/issues/new/choose` },
  { label: 'Sponsor', href: 'https://ko-fi.com/C3Z82382ZC' }
]
