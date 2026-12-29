import { networkInterfaces } from 'node:os'
import { BlockList } from 'node:net'

/** In LAN mode only share the production bundle with the directly connected
 * private subnet. No public tunnel, VPN interface or port forwarding. */
export function localNetwork() {
  const nets = networkInterfaces()
  return Object.entries(nets)
    .filter(([k]) => /^(en|eth|wlan|Wi-Fi|Ethernet)/i.test(k))
    .flatMap(([, v]) => v ?? [])
    .find(
      (n) =>
        !n.internal &&
        n.family === 'IPv4' &&
        /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(n.address),
    )
}
export function localAccess() {
  const net = localNetwork()
  if (!net?.cidr) return null
  const range = new BlockList()
  range.addSubnet(net.address, Number(net.cidr.split('/')[1]), 'ipv4')
  range.addAddress('127.0.0.1', 'ipv4')
  return {
    address: net.address,
    accept: (remote: string) => range.check(remote.replace(/^::ffff:/, ''), 'ipv4'),
  }
}
