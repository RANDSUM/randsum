import { productForPath } from './product'

interface NavLink {
  readonly label: 'Docs' | 'Games' | 'App' | 'API' | 'Spec'
  readonly href: string
}

/** The header's links, on every page. */
export const NAV_LINKS: readonly NavLink[] = [
  { label: 'Docs', href: '/welcome/introduction/' },
  { label: 'Games', href: '/games/introduction/' },
  { label: 'App', href: '/app/' },
  { label: 'API', href: '/api/introduction/' },
  { label: 'Spec', href: 'https://notation.randsum.dev/' }
]

const DOCS_ROOTS = ['/welcome/', '/roller/', '/ui/', '/notation/', '/tools/']

/** Which header link the page sits under, if any. */
export function currentNavLink(pathname: string): NavLink['label'] | undefined {
  const product = productForPath(pathname)
  if (product === 'games') return 'Games'
  if (product === 'app') return 'App'
  if (product === 'api') return 'API'
  return DOCS_ROOTS.some(root => pathname.startsWith(root)) ? 'Docs' : undefined
}
