async function sha256(value: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)))
}

/**
 * Checks `Authorization: Bearer <secret>` in constant time. Both sides are
 * hashed first so the comparison never leaks the secret's length or prefix.
 */
export async function hasBearerSecret(request: Request, secret: string | undefined): Promise<boolean> {
  if (!secret) return false
  const [given, expected] = await Promise.all([
    sha256(request.headers.get('authorization') ?? ''),
    sha256(`Bearer ${secret}`),
  ])
  let diff = 0
  for (let i = 0; i < expected.length; i++) diff |= given[i]! ^ expected[i]!
  return diff === 0
}
