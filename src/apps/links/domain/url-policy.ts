import net from 'net'

export const MAX_URL_LENGTH = 2048 // LINK-03

const blockedAddresses = new net.BlockList()
for (const [network, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.168.0.0', 16],
  ['192.0.0.0', 24], // IETF protocol assignments
  ['198.18.0.0', 15], // benchmarking
  ['224.0.0.0', 4], // multicast
  ['240.0.0.0', 4], // reserved, incl. broadcast 255.255.255.255
] as const) {
  blockedAddresses.addSubnet(network, prefix, 'ipv4')
}
blockedAddresses.addAddress('::', 'ipv6')
blockedAddresses.addAddress('::1', 'ipv6')
blockedAddresses.addSubnet('fc00::', 7, 'ipv6')
blockedAddresses.addSubnet('fe80::', 10, 'ipv6')
blockedAddresses.addSubnet('fec0::', 10, 'ipv6')
blockedAddresses.addSubnet('::', 96, 'ipv6')
blockedAddresses.addSubnet('64:ff9b::', 96, 'ipv6')
blockedAddresses.addSubnet('2002::', 16, 'ipv6')

function isLocalHostname(hostname: string): boolean {
  const name = hostname.toLowerCase().replace(/\.+$/, '')
  return name === 'localhost' || name.endsWith('.localhost')
}

function isPrivateAddress(hostname: string): boolean {
  const address = hostname.replace(/^\[|\]$/g, '')
  const version = net.isIP(address)
  if (version === 0) {
    return false
  }
  return blockedAddresses.check(address, version === 6 ? 'ipv6' : 'ipv4')
}

export function getOriginalUrlProblem(value: string): string | undefined {
  if (value.length > MAX_URL_LENGTH) {
    return `URL must be at most ${MAX_URL_LENGTH} characters.`
  }

  if (/[\u0000-\u0020\u007F]/.test(value)) {
    return 'URL must not contain whitespace or control characters.'
  }
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return 'Must be a valid absolute URL.'
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return 'Only http and https URLs are allowed.'
  }
  if (isLocalHostname(url.hostname)) {
    return 'URLs pointing at localhost are not allowed.'
  }
  if (isPrivateAddress(url.hostname)) {
    return 'URLs pointing at private or reserved IP addresses are not allowed.'
  }
  return undefined
}
