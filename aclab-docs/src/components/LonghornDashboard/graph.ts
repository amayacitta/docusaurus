export type Kind = 'component' | 'service' | 'external'

export interface Def {
  id: string
  kind: Kind
  title: string
  sub?: string
  col: number
  row: number
}

export const W = 176
export const H = 56
const GX = 232
const GY = 76

const d = (id: string, kind: Kind, title: string, col: number, row: number, sub?: string): Def =>
  ({ id, kind, title, sub, col, row })

export const DEFS: Def[] = [
  d('browser', 'external', 'Browser', 0, 0),
  d('route', 'service', 'Route', 1, 0, 'reencrypt TLS'),
  d('ui', 'component', 'longhorn-ui', 2, 0),
  d('backend', 'service', 'longhorn-backend', 3, 2, 'port 9500'),
  d('manager', 'component', 'longhorn-manager', 4, 2),
  d('instance', 'component', 'instance-manager', 5, 2),
  d('engine', 'component', 'engine-image', 6, 2),
  d('global', 'component', 'longhorn-global-manager', 5, 3.2),
  d('pvc', 'external', 'PVC or snapshot', 0, 3.5),
  d('provisioner', 'component', 'csi-provisioner', 2, 2),
  d('attacher', 'component', 'csi-attacher', 2, 3),
  d('resizer', 'component', 'csi-resizer', 2, 4),
  d('snapshotter', 'component', 'csi-snapshotter', 2, 5),
  d('pod', 'external', 'Pod using a volume', 3, 4.4),
  d('csi-plugin', 'component', 'longhorn-csi-plugin', 4, 4.4),
  d('deployer', 'component', 'longhorn-driver-deployer', 3, 5.6),
]

export const POS = Object.fromEntries(DEFS.map((n) => [n.id, { x: n.col * GX, y: n.row * GY }]))

export interface Link { id: string; source: string; target: string; dashed?: boolean }
const l = (source: string, target: string, dashed = false): Link => ({ id: `${source}-${target}`, source, target, dashed })

export const LINKS: Link[] = [
  l('browser', 'route'), l('route', 'ui'), l('ui', 'backend'), l('backend', 'manager'),
  l('manager', 'instance'), l('instance', 'engine'), l('manager', 'global', true),
  l('pvc', 'provisioner'), l('pvc', 'attacher'), l('pvc', 'resizer'), l('pvc', 'snapshotter'),
  l('provisioner', 'backend'), l('attacher', 'backend'), l('resizer', 'backend'), l('snapshotter', 'backend'),
  l('deployer', 'csi-plugin', true), l('pod', 'csi-plugin'), l('csi-plugin', 'manager'),
]

export function connectedIds(id: string): Set<string> {
  const seen = new Set([id])
  for (const dir of ['source', 'target'] as const) {
    const other = dir === 'source' ? 'target' : 'source'
    const queue = [id]
    while (queue.length) {
      const cur = queue.pop()!
      for (const e of LINKS) {
        if (e[dir] === cur && !seen.has(e[other])) {
          seen.add(e[other])
          queue.push(e[other])
        }
      }
    }
  }
  return seen
}
