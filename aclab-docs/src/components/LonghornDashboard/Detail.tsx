import { memo } from 'react'
import { COMPONENT_BY_KEY, SUMMARY, type Pod } from './data'

interface Props {
  component: string | null
  pod: Pod | null
  onPod: (pod: Pod) => void
  onClear: () => void
  onBack: (component: string) => void
}

export default memo(function Detail({ component, pod, onPod, onClear, onBack }: Props) {
  if (!component) {
    return (
      <aside className="detail" aria-live="polite">
        <h3>Nothing Selected</h3>
        <p className="muted">Select a pod tile or a component row to see details.</p>
      </aside>
    )
  }
  const meta = COMPONENT_BY_KEY[component]
  const { pods, restarts } = SUMMARY.get(component)!

  if (!pod) {
    return (
      <aside className="detail" aria-live="polite">
        <h3 translate="no">{meta.label}</h3>
        <p className="muted">{[meta.version ? `v${meta.version}` : '', meta.runsAs].filter(Boolean).join(', ')}</p>
        <p>{meta.role}</p>
        <p className="muted">
          {pods.length} {pods.length === 1 ? 'pod' : 'pods'}, {restarts} restarts
        </p>
        <ul className="podlist">
          {pods.map((p) => (
            <li key={p.name}>
              <button type="button" onClick={() => onPod(p)}>
                <span translate="no">{p.node}</span>
                <b>{p.restarts} restarts</b>
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className="link" onClick={onClear}>Clear Selection</button>
      </aside>
    )
  }

  const rows: [string, string][] = [
    ['Node', pod.node],
    ['Status', pod.component === 'node-config' ? 'Completed' : 'Running'],
    ['Ready', pod.ready],
    ['Restarts', String(pod.restarts)],
    ['Last restart', pod.lastRestart],
    ['Age', pod.age],
  ]
  return (
    <aside className="detail" aria-live="polite">
      <h3 translate="no">{meta.label}</h3>
      <p className="muted wrap-any" translate="no">{pod.name}</p>
      <dl>
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <p>{meta.role}</p>
      <button type="button" className="link" onClick={() => onBack(component)}>All {meta.label} Pods</button>
    </aside>
  )
})
