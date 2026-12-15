function toHex(buffer: ArrayBuffer): string {
  return [...new Uint8Array(buffer)].map(b => b.toString(16).padStart(2, '0')).join('')
}

function isKeyPair(key: CryptoKey | CryptoKeyPair): key is CryptoKeyPair {
  return 'privateKey' in key
}

export interface Signer {
  readonly publicKey: string
  sign(body: string, timestamp?: string): Promise<Request>
}

/** A real Ed25519 key, and requests signed with it as Discord signs them. */
export async function makeSigner(): Promise<Signer> {
  const generated = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify'])
  if (!isKeyPair(generated)) throw new Error('expected Ed25519 to generate a key pair')
  const pair = generated
  const publicKey = toHex(await crypto.subtle.exportKey('raw', pair.publicKey))
  return {
    publicKey,
    async sign(body: string, timestamp = String(Math.floor(Date.now() / 1000))): Promise<Request> {
      const signature = await crypto.subtle.sign(
        { name: 'Ed25519' },
        pair.privateKey,
        new TextEncoder().encode(timestamp + body)
      )
      return new Request('https://bot.example/', {
        method: 'POST',
        body,
        headers: { 'x-signature-ed25519': toHex(signature), 'x-signature-timestamp': timestamp }
      })
    }
  }
}
