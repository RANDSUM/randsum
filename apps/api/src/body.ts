// Reading a request body without buffering more of it than a route accepts.

/**
 * The body's bytes, or `'too large'` once they pass `limit`. A declared
 * Content-Length over the limit is refused before anything is read; a body
 * without one is read only until it passes the limit.
 */
export async function cappedBytes(
  request: Request,
  limit: number
): Promise<Uint8Array | 'too large'> {
  const declared = Number(request.headers.get('Content-Length') ?? Number.NaN)
  if (Number.isFinite(declared) && declared > limit) return 'too large'
  if (request.body === null) return new Uint8Array(0)
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  const read = { bytes: 0 }
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    read.bytes += value.byteLength
    if (read.bytes > limit) {
      await reader.cancel()
      return 'too large'
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(read.bytes)
  chunks.reduce((offset, chunk) => {
    bytes.set(chunk, offset)
    return offset + chunk.byteLength
  }, 0)
  return bytes
}
