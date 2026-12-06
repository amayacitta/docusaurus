export type NodeName = 'master0' | 'master1'
export type Heat = 'calm' | 'low' | 'mid' | 'high' | 'done'

export interface Pod {
  component: string
  name: string
  node: NodeName
  ready: string
  restarts: number
  lastRestart: string
  age: string
}

export interface ComponentMeta {
  key: string
  label: string
  runsAs: string
  version: string
  role: string
}

export const COMPONENTS: ComponentMeta[] = [
  { key: 'manager', label: 'longhorn-manager', runsAs: 'DaemonSet', version: '1.13.0', role: 'Controls volumes, replicas and engines on each node, and serves the API.' },
  { key: 'global', label: 'longhorn-global-manager', runsAs: 'Deployment', version: '1.13.0', role: 'Runs cluster-wide tasks.' },
  { key: 'deployer', label: 'longhorn-driver-deployer', runsAs: 'Deployment', version: '1.13.0', role: 'Installs and maintains the CSI driver.' },
  { key: 'ui', label: 'longhorn-ui', runsAs: 'Deployment', version: '1.13.0', role: 'Serves the web console behind OpenShift OAuth.' },
  { key: 'engine', label: 'engine-image', runsAs: 'DaemonSet', version: '1.13.0', role: 'Puts the storage engine binary on each node.' },
  { key: 'instance', label: 'instance-manager', runsAs: 'Pod per node', version: '1.13.0', role: 'Runs the engine and replica processes.' },
  { key: 'csi-plugin', label: 'longhorn-csi-plugin', runsAs: 'DaemonSet', version: '1.13.0', role: 'Mounts volumes into pods on its node.' },
  { key: 'attacher', label: 'csi-attacher', runsAs: 'Deployment', version: '4.13.0', role: 'Attaches volumes to nodes.' },
  { key: 'provisioner', label: 'csi-provisioner', runsAs: 'Deployment', version: '6.3.0', role: 'Creates volumes from PVCs.' },
  { key: 'resizer', label: 'csi-resizer', runsAs: 'Deployment', version: '2.2.1', role: 'Expands volumes.' },
  { key: 'snapshotter', label: 'csi-snapshotter', runsAs: 'Deployment', version: '8.6.0', role: 'Handles volume snapshots.' },
  { key: 'node-config', label: 'longhorn-node-config', runsAs: 'Job', version: '', role: 'One-off node setup job. It finished, which is expected.' },
]

export const COMPONENT_BY_KEY = Object.fromEntries(COMPONENTS.map((c) => [c.key, c]))

const p = (
  component: string, name: string, node: NodeName, ready: string,
  restarts: number, lastRestart: string, age: string,
): Pod => ({ component, name, node, ready, restarts, lastRestart, age })

export const PODS: Pod[] = [
  p('attacher', 'csi-attacher-566f484b65-5s2k8', 'master0', '1/1', 8, '7d22h ago', '9d'),
  p('attacher', 'csi-attacher-566f484b65-glp5j', 'master0', '1/1', 16, '3d1h ago', '9d'),
  p('attacher', 'csi-attacher-566f484b65-x74qx', 'master0', '1/1', 14, '7d22h ago', '9d'),
  p('provisioner', 'csi-provisioner-655b8c6d9c-5tf7v', 'master0', '1/1', 16, '3d1h ago', '9d'),
  p('provisioner', 'csi-provisioner-655b8c6d9c-j8hwj', 'master0', '1/1', 16, '7d22h ago', '9d'),
  p('provisioner', 'csi-provisioner-655b8c6d9c-phthz', 'master0', '1/1', 20, '7d22h ago', '9d'),
  p('resizer', 'csi-resizer-6dd495b878-ncntm', 'master0', '1/1', 20, '7d22h ago', '9d'),
  p('resizer', 'csi-resizer-6dd495b878-rncbc', 'master0', '1/1', 16, '3d1h ago', '9d'),
  p('resizer', 'csi-resizer-6dd495b878-v4z2v', 'master0', '1/1', 10, '7d22h ago', '9d'),
  p('snapshotter', 'csi-snapshotter-766d745bf4-2n7s9', 'master0', '1/1', 12, '7d22h ago', '9d'),
  p('snapshotter', 'csi-snapshotter-766d745bf4-fcjmz', 'master0', '1/1', 13, '7d22h ago', '9d'),
  p('snapshotter', 'csi-snapshotter-766d745bf4-hp5fx', 'master0', '1/1', 13, '3d1h ago', '9d'),
  p('engine', 'engine-image-ei-2f3240cb-vk5vb', 'master0', '1/1', 59, '7d20h ago', '10d'),
  p('instance', 'instance-manager-5c98813ffe812e44f6bede16e8c23a38', 'master0', '1/1', 0, 'never', '7d12h'),
  p('csi-plugin', 'longhorn-csi-plugin-lcdjv', 'master0', '3/3', 21, '7d22h ago', '10d'),
  p('deployer', 'longhorn-driver-deployer-8bdb5b587-x2wdz', 'master0', '1/1', 4, '7d22h ago', '9d'),
  p('global', 'longhorn-global-manager-687bc879bd-29lfv', 'master0', '1/1', 9, '3d1h ago', '9d'),
  p('global', 'longhorn-global-manager-687bc879bd-s5s9c', 'master0', '1/1', 8, '8d ago', '9d'),
  p('global', 'longhorn-global-manager-687bc879bd-s98td', 'master0', '1/1', 11, '7d20h ago', '9d'),
  p('manager', 'longhorn-manager-tzp87', 'master0', '2/2', 10, '9d ago', '10d'),
  p('ui', 'longhorn-ui-99c48d4d7-jt7jn', 'master0', '2/2', 10, '7d21h ago', '9d'),
  p('ui', 'longhorn-ui-99c48d4d7-zk5wb', 'master0', '2/2', 10, '7d21h ago', '9d'),
  p('engine', 'engine-image-ei-2f3240cb-zc9cv', 'master1', '1/1', 16, '7d12h ago', '9d'),
  p('instance', 'instance-manager-c8179da47706b0afe527a30922191383', 'master1', '1/1', 0, 'never', '7d12h'),
  p('csi-plugin', 'longhorn-csi-plugin-kj4v6', 'master1', '3/3', 10, '9d ago', '9d'),
  p('manager', 'longhorn-manager-h78ld', 'master1', '2/2', 10, '7d21h ago', '9d'),
  p('node-config', 'longhorn-node-config-7578w', 'master1', '0/1', 0, 'never', '8d'),
]

export const NODES: NodeName[] = ['master0', 'master1']

const ORDER = COMPONENTS.map((c) => c.key)
export const componentRank = (key: string) => ORDER.indexOf(key)

export function heatOf(pod: Pod): Heat {
  if (pod.component === 'node-config') return 'done'
  if (pod.restarts === 0) return 'calm'
  if (pod.restarts <= 10) return 'low'
  if (pod.restarts <= 20) return 'mid'
  return 'high'
}

const HEAT_RANK: Record<Heat, number> = { done: 0, calm: 1, low: 2, mid: 3, high: 4 }

export function worstHeat(pods: Pod[]): Heat {
  return pods.reduce<Heat>((w, pod) => (HEAT_RANK[heatOf(pod)] > HEAT_RANK[w] ? heatOf(pod) : w), 'calm')
}

export const totalRestarts = (pods: Pod[]) => pods.reduce((n, pod) => n + pod.restarts, 0)

const NO_PODS: Pod[] = []
const PODS_BY_COMPONENT = new Map<string, Pod[]>()
for (const pod of PODS) {
  const list = PODS_BY_COMPONENT.get(pod.component)
  if (list) list.push(pod)
  else PODS_BY_COMPONENT.set(pod.component, [pod])
}
export const podsOf = (key: string) => PODS_BY_COMPONENT.get(key) ?? NO_PODS

export const WORST_POD = PODS.reduce((a, b) => (b.restarts > a.restarts ? b : a))

export const SERVICES: [string, string, string][] = [
  ['longhorn-ui', '443', 'app=longhorn-ui'],
  ['longhorn-frontend', '80', 'app=longhorn-ui'],
  ['longhorn-backend', '9500', 'app=longhorn-manager'],
  ['longhorn-admission-webhook', '9502', 'longhorn.io/admission-webhook'],
  ['longhorn-recovery-backend', '9503', 'longhorn.io/recovery-backend'],
]

export const isReady = (pod: Pod) => {
  const [a, b] = pod.ready.split('/')
  return a === b
}

export interface Summary { pods: Pod[]; restarts: number; ready: number; worst: Heat }
export const SUMMARY = new Map<string, Summary>(
  COMPONENTS.map((c) => {
    const pods = podsOf(c.key)
    return [c.key, { pods, restarts: totalRestarts(pods), ready: pods.filter(isReady).length, worst: worstHeat(pods) }]
  }),
)
export const POD_BY_NAME = new Map(PODS.map((pod) => [pod.name, pod]))
