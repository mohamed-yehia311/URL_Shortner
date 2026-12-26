// Base62 alphabet from the SRS definition: digits, then A-Z, then a-z.
const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'

/** Encodes a non-negative safe integer (a BIGSERIAL id) as Base62 (LINK-01). */
export function encodeBase62(value: number): string {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`Base62 input must be a non-negative safe integer, got ${value}`)
  }
  if (value === 0) {
    return ALPHABET[0]
  }
  let remaining = value
  let encoded = ''
  while (remaining > 0) {
    encoded = ALPHABET[remaining % 62] + encoded
    remaining = Math.floor(remaining / 62)
  }
  return encoded
}
