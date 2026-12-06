import { memo } from 'react'
import { COMPONENT_BY_KEY, NODES, PODS, componentRank, heatOf, type Pod } from './data'

interface Props {
  component: string | null
  pod: string | null
  onSelect: (pod: Pod) => void
}

const BY_NODE = NODES.map((node) => ({
  node,
  pods: PODS.filter((p) => p.node === node).sort((a, b) => componentRank(a.component) - componentRank(b.component)),
}))

export default memo(function Heatmap({ component, pod, onSelect }: Props) {
  return (
    <div className="nodes">
      {BY_NODE.map(({ node, pods }) => (
        <div key={node}>
          <h3>
            <span translate="no">{node}</span> <small>{pods.length} of {PODS.length} pods</small>
          </h3>
          <div className="tiles">
            {pods.map((p) => (
              <button
                key={p.name}
                type="button"
                className={`tile heat-${heatOf(p)}`}
                data-faded={component !== null && component !== p.component}
                aria-pressed={pod === p.name}
                aria-label={`${COMPONENT_BY_KEY[p.component].label} on ${node}, ${p.restarts} restarts`}
                onClick={() => onSelect(p)}
              >
                <b>{p.component === 'node-config' ? 'Done' : p.restarts}</b>
                <span>{p.component}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
})
