import { Suspense, lazy, memo, useCallback, useState } from 'react'
import Detail from './Detail'
import Heatmap from './Heatmap'
import { COMPONENTS, NODES, PODS, SERVICES, SUMMARY, WORST_POD, isReady, totalRestarts, type Pod } from './data'
import './dashboard.css'

const Flow = lazy(() => import('./Flow'))

const SNAPSHOT = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long' }).format(new Date('2026-12-03'))

const STEPS: [string, string][] = [
  ['Find out why pods restarted', 'CSI sidecars restarted 8 to 20 times each and the engine image on master0 restarted 59 times, some as recently as 3 days ago. Read the previous logs and node events around those times. A node reboot or API leader-election trouble would fit this pattern.'],
  ['Spread pods across nodes', 'master0 runs 22 of 27 pods, including every provisioner, attacher, resizer, snapshotter and both UI replicas. If it goes down, volumes can’t be created or attached. Add topology spread or anti-affinity rules.'],
  ['Add a third storage node', 'With two nodes, a 3-replica volume can’t place each replica on a different node.'],
  ['Grant read access to Longhorn resources', 'Allow get and list on longhorn.io volumes and nodes for the MCP service account, so volume health, replica state and disk capacity can be added here.'],
]

const STATS: [string, string][] = [
  [`${PODS.filter(isReady).length} of ${PODS.length}`, 'pods ready (the other is a finished job)'],
  [String(NODES.length), 'Longhorn nodes'],
  [String(totalRestarts(PODS)), 'restarts in total'],
  [`${PODS.filter((p) => p.node === NODES[0]).length} of ${PODS.length}`, `pods on ${NODES[0]}`],
]

const ComponentsTable = memo(function ComponentsTable({
  selected,
  onSelect,
}: {
  selected: string | null
  onSelect: (key: string) => void
}) {
  return (
  <div className="scroll">
        <table>
          <thead>
            <tr><th>Component</th><th>Runs as</th><th>Ready</th><th>Version</th><th className="n">Restarts</th></tr>
          </thead>
          <tbody>
            {COMPONENTS.filter((c) => c.key !== 'node-config').map((c) => {
              const { pods, restarts, ready } = SUMMARY.get(c.key)!
              return (
                <tr key={c.key} data-selected={selected === c.key}>
                  <td>
                    <button type="button" className="link" translate="no" aria-pressed={selected === c.key} onClick={() => onSelect(c.key)}>
                      {c.label}
                    </button>
                  </td>
                  <td>{c.runsAs}</td>
                  <td className="good">{ready} of {pods.length}</td>
                  <td className="n">{c.version}</td>
                  <td className={`n${restarts > 60 ? ' bad' : ''}`}>{restarts}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
  )
})

const NEXT_STEPS = (
    <section aria-labelledby="next-h">
      <h2 id="next-h">Next Steps</h2>
      <ol className="steps">
        {STEPS.map(([t, d]) => (
          <li key={t}>
            <h3>{t}</h3>
            <p className="muted">{d}</p>
          </li>
        ))}
      </ol>
    </section>
)

const SERVICES_SECTION = (
    <section aria-labelledby="svc-h">
      <h2 id="svc-h">Services &amp; Route</h2>
      <p className="muted">
        The console is exposed through an OpenShift Route with reencrypt TLS, behind OpenShift OAuth.
      </p>
      <div className="scroll">
        <table>
          <thead>
            <tr><th>Service</th><th className="n">Port</th><th>Selector</th></tr>
          </thead>
          <tbody>
            {SERVICES.map(([name, port, selector]) => (
              <tr key={name}>
                <td translate="no">{name}</td><td className="n">{port}</td><td translate="no">{selector}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
)

const FOOTER = (
    <footer>
      <div className="wrap">
        <p className="muted">
          Collected with read-only calls. Nothing in the cluster was changed. Pod IPs, service IPs and hostnames are
          deliberately left out of this page.
        </p>
      </div>
    </footer>
)

export default function LonghornDashboard() {
  const [sel, setSel] = useState<{ component: string | null; pod: Pod | null }>({ component: null, pod: null })
  const { component, pod } = sel

  const choose = useCallback((c: string | null, p: Pod | null) => {
    setSel({ component: c, pod: p })
  }, [])
  const selectComponent = useCallback((key: string) => choose(key, null), [choose])
  const selectPod = useCallback((p: Pod) => choose(p.component, p), [choose])
  const clear = useCallback(() => choose(null, null), [choose])

  return (
    <div className="lhd">
      <header className="top">
        <div className="wrap">
          <strong>Longhorn System</strong>
          <span>
            Lab cluster · Snapshot {SNAPSHOT}
          </span>
        </div>
      </header>

      <main className="wrap">
        <section className="summary">
          <h1>
            <span className="badge">Healthy</span> Stable, but concentrated on one node
          </h1>
          <p className="muted">
            Longhorn 1.13.0 on 2 nodes, no warning events. Volume and replica health aren’t covered: the collecting
            service account can’t read Longhorn’s own resources.
          </p>
          <dl className="stats">
            {STATS.map(([v, l]) => (
              <div key={l}>
                <dt>{l}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="explore" aria-labelledby="pods-h">
          <div className="explore-main">
            <h2>How It Fits Together</h2>
            <p className="muted">Select a component to follow its connections, or drag boxes to rearrange them. Arrows show the design, not observed traffic.</p>
            <Suspense fallback={<div className="flow muted" role="status">Loading diagram…</div>}>
              <Flow selected={component} onSelect={selectComponent} />
            </Suspense>

            <div className="row-head">
              <h2 id="pods-h">Pods by Node</h2>
              <ul className="legend" aria-label="Colour key">
                <li><i className="sw heat-calm" />0</li>
                <li><i className="sw heat-low" />1–10</li>
                <li><i className="sw heat-mid" />11–20</li>
                <li><i className="sw heat-high" />&gt;20</li>
                <li><i className="sw heat-done" />Job</li>
              </ul>
            </div>
            <p className="muted">Tile number is restart count. Worst: <span translate="no">{WORST_POD.component}</span> on <span translate="no">{WORST_POD.node}</span> ({WORST_POD.restarts}).</p>
            <Heatmap component={component} pod={pod?.name ?? null} onSelect={selectPod} />

            <h2>Components</h2>
            <ComponentsTable selected={component} onSelect={selectComponent} />
          </div>
          <Detail
            component={component}
            pod={pod}
            onPod={selectPod}
            onClear={clear}
            onBack={selectComponent}
          />
        </section>

        {NEXT_STEPS}

        {SERVICES_SECTION}
      </main>

      {FOOTER}
    </div>
  )
}
