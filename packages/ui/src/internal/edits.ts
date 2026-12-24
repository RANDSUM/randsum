// The dice pad and modifier keys edit the notation string in place, so what
// they build is always what the input shows and what rolls.

const TRAILING_CONSTANT = /([+-])(\d+)$/
// The last pool and any modifiers on it: 2d20, 4d6L, 3d6R{<3}!
const TRAILING_POOL = /(^|[+-])(\d*)d(\d+)([^+\-\d][^+-]*)?$/
const DROPS = new Set(['L', 'H'])
// The last pool's +N or -N when something else follows it (`2d6+1*2`): no sign
// after it, and not the sign of a pool (`+1d8`, `+1g6`, `+2z6`).
const INNER_CONSTANT = /([+-])(\d+)(?![\ddgz])(?=[^+-]*$)/i
// A die at the start of a pool, whose modifiers follow it: at the start or after
// a sign, so a Drop's `D{..}` among the modifiers is never taken for one.
const POOL_START = /(?:^|[+-])(\d*)(?:[dD][dD]\d+|[dD](\d+|%|F)|d\{_*|[gGzZ]\d+)/g
// A repeat ends the notation and belongs to no pool.
const REPEAT = /(?<!ma)x\d+$/i
const COUNT = /^(?:#|S|F)\{/
// Where the total modifiers start in a pool's modifier text, and the keys that are one.
const SCALE = /[+\-*/%]|ms\{/i
const SCALE_KEY = /^(?:[+\-*/%]|ms\{)/i
// Double total (`**N`) acts on everything before it; the other total keys
// (`*2` Double dice, `//2`, `%2`) on the dice, so they go ahead of a constant.
const ON_THE_DICE = /^(?:\*(?!\*)|\/\/|%)/
const CONSTANT_OR_TOTAL = /[+-]|\*\*/
const CONDITIONAL_DROP = /^D\{/
// What joins a `!` before it into another explode form (`!!`, `!p`, `!s{`, `!i`,
// `!r`), not a Sort (`!sa`) or a reroll (`!R{1}`, `!ro{1}`).
const JOINS_EXPLODE = /^(?:[0-9{!pi]|s\{|r(?!o?\{))/i
const POSITIONAL_DROPS = ['L', 'H', 'Km', 'KM'] as const

// Drop is the one dice modifier whose repeats merge (`LH`). A drop key goes next
// to the drops already on the pool, since a repeat split by another modifier does
// not roll (`4d6L!H`). Found in the masked text, where a `{..}` reads `{___`.
const DROP_KEY = /^(?:D\{|[LH]|K[mM])/
const DROPS_ON_POOL = /D\{_*|(?<![Kk])[LH]\d*|K[mM]\d*/gi

/** Where a drop key joins the drops on the pool, or -1 when it has none. */
function besideItsKind(mods: string, modifier: string): number {
  if (!DROP_KEY.test(modifier)) return -1
  const found = [...masked(mods).matchAll(DROPS_ON_POOL)]
  const first = found[0]
  const last = found.at(-1)
  if (first === undefined || last === undefined) return -1
  // A drop by condition goes before every drop, one by position after them. Keep
  // Middle with a Keep after it (`KmK`) is one Keep that fills Drop too, and a drop
  // after it would split Drop's repeats: it goes before.
  if (CONDITIONAL_DROP.test(modifier)) return first.index
  const end = last.index + last[0].length
  const keepAfter = /^K[mM]/.test(last[0]) && /^K(?![mM])/.test(mods.slice(end))
  return keepAfter ? last.index : end
}

/** Drops and keeps: the wild die goes before them, which could remove it. */
const FILTERS = /D\{_*|(?<![Kk])[LH]\d*|K[a-z]?\d*|d[lh]\d*/gi

/**
 * The notation with the inside of every `{..}` and `[..]` blanked, same length,
 * so a search for a sign or a modifier never lands in a condition or a label.
 */
function masked(text: string): string {
  return text.replace(/\{[^{}]*\}?|\[[^[\]]*\]?/g, m => `${m[0]}${'_'.repeat(m.length - 1)}`)
}

function poolCount(count: string | undefined): number {
  return count === '' || count === undefined ? 1 : Number(count)
}

/** Adds one die of `sides`: 1d20 → 2d20, 4d6L → 5d6L, or appends a new pool. */
export function addDie(notation: string, sides: number): string {
  const trimmed = notation.trim()
  if (trimmed.length === 0) return `1d${sides}`
  // A repeat ends the notation (`4d6Lx6`); a die goes ahead of it.
  const repeat = REPEAT.exec(masked(trimmed))
  if (repeat !== null) {
    return `${addDie(trimmed.slice(0, repeat.index), sides)}${trimmed.slice(repeat.index)}`
  }
  const pool = TRAILING_POOL.exec(trimmed)
  if (pool !== null && pool[3] === String(sides)) {
    const count = poolCount(pool[2])
    return `${trimmed.slice(0, pool.index)}${pool[1] ?? ''}${count + 1}d${sides}${pool[4] ?? ''}`
  }
  return `${trimmed}+1d${sides}`
}

/** Moves the trailing constant by `delta`: 1d20 → 1d20+1, 1d20+1 → 1d20. */
export function adjustConstant(notation: string, delta: number): string {
  const trimmed = notation.trim()
  if (trimmed.length === 0) return trimmed
  // A repeat ends the notation, so the constant goes ahead of it (`4d6Lx6`).
  const repeat = REPEAT.exec(masked(trimmed))
  if (repeat !== null) {
    return `${adjustConstant(trimmed.slice(0, repeat.index), delta)}${trimmed.slice(repeat.index)}`
  }
  const match = TRAILING_CONSTANT.exec(trimmed)
  // A constant written before another total modifier (`2d6+1sa`) moves in place:
  // a second one after it would split the repeat, which does not roll. Before a
  // multiply or divide (`2d6+1*2`) it stays, since a step there is not one.
  const inner = match === null ? INNER_CONSTANT.exec(masked(trimmed)) : null
  const found = match ?? inner
  const current = found === null ? 0 : (found[1] === '-' ? -1 : 1) * Number(found[2])
  const next = current + delta
  const written = next === 0 ? '' : `${next > 0 ? '+' : '-'}${Math.abs(next)}`
  if (inner !== null) {
    // Ahead of a multiply or divide, one step would move the total by more than 1.
    if (/[*/%]/.test(masked(trimmed).slice(inner.index))) return trimmed
    return `${trimmed.slice(0, inner.index)}${written}${trimmed.slice(inner.index + inner[0].length)}`
  }
  const base = match === null ? trimmed : trimmed.slice(0, match.index)
  // Crossing zero turns `-3` into `+1`; with a `+N` already before another total
  // modifier (`2d6+1*2-3`) that would split its repeat, so it stops at zero.
  const flips = current !== 0 && next !== 0 && current > 0 !== next > 0
  if (flips && INNER_CONSTANT.test(masked(base))) return base
  return `${base}${written}`
}

/**
 * Where `modifier` stands on its own in a pool's modifier text, or -1. A match
 * inside a longer modifier does not count: `!` in `!!` or `!p`, `L` in `KL` or
 * `L2`. (Tokenizing would be exact, but costs the bundles that import this.)
 */
function modifierAt(mods: string, modifier: string): number {
  const blanked = masked(mods)
  const first = modifier[0] ?? ''
  const final = modifier.at(-1) ?? ''
  const standsAlone = (i: number): boolean => {
    if (first === '!') return explodeAt(mods, i, modifier)
    // A bare explode spelled `x` (`toggleModifier` writes it so), not `max`, a
    // repeat, `xo` or `x>=N`
    if (modifier === 'x') {
      return (
        blanked[i] === 'x' && !/ma$/i.test(mods.slice(0, i)) && !/^x[\do<>=]/i.test(mods.slice(i))
      )
    }
    const before = mods[i - 1] ?? ''
    const joinsBefore =
      (before === first && '!*/'.includes(first)) || (before === 'K' && 'LMH'.includes(first))
    // `!` joins the letters of its own forms (`!p`, `!S{..}`, `!i`, `!r`), in either case, but not
    // the `R{` of explode-then-reroll.
    const rest = mods.slice(i + modifier.length)
    const joinsAfter =
      final === '!'
        ? JOINS_EXPLODE.test(rest)
        : /^[0-9{]/.test(rest) || (final === 'K' && /^[LMH]/i.test(rest))
    // Not inside a condition or a label
    const outside = blanked[i] === mods[i]
    return outside && !joinsBefore && !joinsAfter
  }
  const starts = [...mods].flatMap((_, i) => (mods.startsWith(modifier, i) ? [i] : []))
  return starts.findLast(standsAlone) ?? -1
}

/**
 * Whether an explode-family `modifier` starts at `i`. A run of `!` reads as `!!`
 * pairs from its start with any odd `!` last (RDN 8.3: `!!!` is `!!` then `!`),
 * and that last `!` may join the letters after it (`!!!p` is `!!` then `!p`).
 */
function explodeAt(mods: string, i: number, modifier: string): boolean {
  if (masked(mods)[i] !== '!') return false
  const start = mods.slice(0, i).search(/!*$/)
  const end = i + (mods.slice(i).match(/^!+/)?.[0].length ?? 0)
  if ((i - start) % 2 !== 0) return false
  if (/^!+$/.test(modifier)) {
    if (Math.min(2, end - i) !== modifier.length) return false
    return i + modifier.length < end || !JOINS_EXPLODE.test(mods.slice(end))
  }
  // `!p`, `!i`, `!r`, `!S{..}`, `!!{..}`: the run's last form and what follows it
  const lead = modifier.match(/^!+/)?.[0].length ?? 1
  return end - i === lead && !/^[0-9{]/.test(mods.slice(i + modifier.length))
}

/**
 * A count written right after `!` would join it (`!S{5}` is an explode sequence),
 * so there it takes its `#{..}` form: `S{5}` is `#{>=5}`, `F{1}` is `#{<=1}`.
 */
function countAfter(left: string, modifier: string): string {
  if (!left.endsWith('!')) return modifier
  return modifier.replace(/^S\{(\d+)\}$/, '#{>=$1}').replace(/^F\{(\d+)\}$/, '#{<=$1}')
}

/**
 * Adds or removes a modifier on the last pool, where it rolls as written: a dice
 * modifier ahead of the pool's total modifiers, a count ahead of them too (it
 * would replace them), a drop by condition ahead of a drop by position, a total
 * modifier last. Dropping from a single die would leave nothing to roll, so a
 * drop on 1d20 makes it 2d20L: advantage, or 2d20H for disadvantage.
 */
export function toggleModifier(notation: string, modifier: string): string {
  const trimmed = notation.trim()
  if (trimmed.length === 0) return trimmed
  const blanked = masked(trimmed)
  const head = [...blanked.matchAll(POOL_START)].at(-1)
  if (head === undefined) return trimmed
  const from = head.index + head[0].length
  const repeat = REPEAT.exec(blanked.slice(from))
  const to = repeat === null ? trimmed.length : from + repeat.index
  const mods = trimmed.slice(from, to)
  const before = trimmed.slice(0, from)
  const after = trimmed.slice(to)

  // A modifier already on the pool comes off, wherever it is: a second copy with
  // another modifier between them would not roll (`4d6!R{1}!`).
  // A count after `!` was written in its #{..} form (`countAfter`); find that too.
  const forms = COUNT.test(modifier)
    ? [modifier, countAfter('!', modifier)]
    : modifier === '!'
      ? [modifier, 'x']
      : [modifier]
  const found = forms.map(form => ({ form, at: modifierAt(mods, form) })).find(f => f.at >= 0)
  if (found !== undefined) {
    const { form, at } = found
    const left = `${before}${mods.slice(0, at)}`
    const right = `${mods.slice(at + form.length)}${after}`
    // Keep its neighbours apart: `4d6KUL` without U is `4d6K1L`, not keep lowest.
    if (left.endsWith('K') && /^[LMH\d]/i.test(right)) return `${left}1${right}`
    // Refuse only a real fusion: `!` meeting an explode form, a letter meeting a count.
    const fuses =
      (left.endsWith('!') && JOINS_EXPLODE.test(right)) ||
      (/[a-z]$/i.test(left) && /^[\d{]/.test(right))
    if (fuses) return trimmed
    return `${left}${right}`
  }

  const scale = masked(mods).search(SCALE)
  const poolEnd = scale < 0 ? mods.length : scale
  const positional = POSITIONAL_DROPS.map(drop => modifierAt(mods.slice(0, poolEnd), drop)).filter(
    i => i >= 0
  )
  const beside = besideItsKind(mods.slice(0, poolEnd), modifier)
  const constantAt = masked(mods).slice(poolEnd).search(CONSTANT_OR_TOTAL)
  const firstFilter = [...masked(mods.slice(0, poolEnd)).matchAll(FILTERS)][0]?.index
  const insertAt = ON_THE_DICE.test(modifier)
    ? constantAt < 0
      ? mods.length
      : poolEnd + constantAt
    : SCALE_KEY.test(modifier)
      ? mods.length
      : beside >= 0
        ? beside
        : CONDITIONAL_DROP.test(modifier) && positional.length > 0
          ? Math.min(...positional)
          : modifier === 'W' && firstFilter !== undefined
            ? firstFilter
            : poolEnd
  const leftMods = mods.slice(0, insertAt)
  const rightMods = mods.slice(insertAt)

  // A drop needs a second die (`1d20` → `2d20L`).
  const single = /^([+-]?)(1?)d(\d+)$/.exec(head[0])
  const pool =
    DROPS.has(modifier) && single !== null
      ? `${before.slice(0, head.index)}${single[1]}2d${single[3]}`
      : before
  // `K` followed by L, M or H would read as one modifier (`KL` keeps the lowest).
  const left = leftMods.endsWith('K') && /^[LMH]/i.test(modifier) ? `${leftMods}1` : leftMods
  const text = COUNT.test(modifier) ? countAfter(`${pool}${left}`, modifier) : modifier
  // A bare `!` would fuse with an explode key after it (`!` and `!r` read as `!!r`);
  // spelled `x`, as the roller writes it, each keeps its own meaning.
  const whole = `${pool}${left}`
  const spelled =
    text.startsWith('!') && explodeAt(whole, whole.length - 1, '!')
      ? `${whole.slice(0, -1)}x`
      : whole
  return `${spelled}${text}${rightMods}${after}`
}

// A label or a list of faces keeps the spaces it was written with
const VERBATIM = /(\[[^[\]]*\]?|\{[^{}]*\}?)/

/** Drops the spaces people write around + and -, which the notation does not have: d20 + 5 → d20+5. */
export function tightenSigns(notation: string): string {
  return notation
    .split(VERBATIM)
    .map((part, index) => (index % 2 === 1 ? part : tightenPart(part)))
    .join('')
}

// Split and trim, not /\s*([+-])\s*/, which backtracks over a long run of spaces
function tightenPart(part: string): string {
  return part
    .split(/([+-])/)
    .map((piece, index, pieces) => {
      const start = index === 0 ? piece : piece.trimStart()
      return index === pieces.length - 1 ? start : start.trimEnd()
    })
    .join('')
}
