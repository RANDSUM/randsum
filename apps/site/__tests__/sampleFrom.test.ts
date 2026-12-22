import { describe, expect, test } from 'bun:test'
import { sampleFrom } from '../src/components/live-repl/sampleFrom'

describe('sampleFrom', () => {
  test('reads a block back as it was written', () => {
    expect(
      sampleFrom(
        '<button title="Copy" data-code="roll({&#10;  sides: 6 &#x26;&amp; &quot;x&quot;})">'
      )
    ).toBe('roll({\n  sides: 6 && "x"})')
    expect(sampleFrom('<button data-code="a\u007f  b">')).toBe('a\n  b')
  })

  test('refuses a component with no block in it', () => {
    expect(() => sampleFrom('<p>roll(20)</p>')).toThrow('holds no code')
  })
})
