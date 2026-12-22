const ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'"
}

const decode = (text: string): string =>
  text.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (entity, hex, decimal, name) =>
    hex !== undefined
      ? String.fromCodePoint(Number.parseInt(hex, 16))
      : decimal !== undefined
        ? String.fromCodePoint(Number(decimal))
        : (ENTITIES[name] ?? entity)
  )

/**
 * The source of a rendered Expressive Code block, read from its copy button,
 * which keeps it in `data-code` with U+007F for each line break.
 */
export function sampleFrom(html: string): string {
  const source = html.match(/\sdata-code="([^"]*)"/)?.[1]
  if (source === undefined) {
    throw new Error('<CodeExample> holds no code: put a ```ts block between its tags.')
  }
  return decode(source).replaceAll('\u007f', '\n')
}
