import { createContext, memo, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { ControlButton, Controls, Handle, MarkerType, Position, ReactFlow, useNodesState, type Edge, type Node, type NodeProps, type NodeTypes } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { useColorMode } from '@docusaurus/theme-common'
import { COMPONENT_BY_KEY, SUMMARY, heatOf } from './data'
import { DEFS, H, LINKS, POS, W, connectedIds, type Kind } from './graph'

interface Actions {
  select: (key: string) => void
  hover: (key: string | null) => void
}
interface Focus {
  selected: string | null
  path: Set<string> | null
}
const NOOP = () => {}
// Actions are stable, so memoised node bodies don't re-render when focus changes.
const ActionsCtx = createContext<Actions>({ select: NOOP, hover: NOOP })
const FocusCtx = createContext<Focus>({ selected: null, path: null })

type FlowNode = Node<{ kind: Kind; title: string; sub?: string }, 'flow'>

const Body = memo(function Body({ id }: { id: string }) {
  const { select, hover } = useContext(ActionsCtx)
  const meta = COMPONENT_BY_KEY[id]
  const { pods, restarts, worst } = SUMMARY.get(id)!
  return (
    <button
      type="button"
      className={`fbtn heat-${worst}`}
      onClick={() => select(id)}
      onMouseEnter={() => hover(id)}
      onMouseLeave={() => hover(null)}
      onFocus={() => hover(id)}
      onBlur={() => hover(null)}
      aria-label={`${meta.label}, ${pods.length} pods, ${restarts} restarts`}
    >
      <span className="ftitle" translate="no">{meta.label}</span>
      <span className="fsub">
        {pods.map((p) => <i key={p.name} className={`dot heat-${heatOf(p)}`} />)}
        {pods.length} {pods.length === 1 ? 'pod' : 'pods'} · {restarts} restarts
      </span>
    </button>
  )
})

function FlowNodeView({ id, data }: NodeProps<FlowNode>) {
  const { selected, path } = useContext(FocusCtx)
  const state = id === selected ? 'selected' : !path ? 'none' : path.has(id) ? 'path' : 'dim'
  return (
    <div className={`fnode fnode-${data.kind}`} data-focus={state}>
      <Handle type="target" position={Position.Left} isConnectable={false} />
      {data.kind === 'component' ? (
        <Body id={id} />
      ) : (
        <div className="fplain">
          <span className="ftitle">{data.title}</span>
          {data.sub ? <span className="fsub">{data.sub}</span> : null}
        </div>
      )}
      <Handle type="source" position={Position.Right} isConnectable={false} />
    </div>
  )
}

const nodeTypes: NodeTypes = { flow: memo(FlowNodeView) }

const NODES: FlowNode[] = DEFS.map((n) => ({
  id: n.id,
  type: 'flow',
  position: POS[n.id],
  width: W,
  height: H,
  data: { kind: n.kind, title: n.title, sub: n.sub },
}))

const EDGE_COLORS = {
  light: { grey: '#9aa3b0', blue: '#0a5ec2' },
  dark: { grey: '#6b7482', blue: '#6db1ff' },
}

export default function Flow({ selected, onSelect }: { selected: string | null; onSelect: (key: string) => void }) {
  const { colorMode } = useColorMode()
  const { grey, blue } = EDGE_COLORS[colorMode]
  const [hovered, setHovered] = useState<string | null>(null)
  const [full, setFull] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const [nodes, setNodes, onNodesChange] = useNodesState<FlowNode>(NODES)
  const focus = hovered ?? selected
  const path = useMemo(() => (focus ? connectedIds(focus) : null), [focus])
  const actions = useMemo(() => ({ select: onSelect, hover: setHovered }), [onSelect])
  const focusCtx = useMemo(() => ({ selected, path }), [selected, path])

  const edges = useMemo<Edge[]>(
    () =>
      LINKS.map((e) => {
        const on = !!path && path.has(e.source) && path.has(e.target)
        const color = on ? blue : grey
        return {
          id: e.id,
          source: e.source,
          target: e.target,
          type: 'default',
          markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14, color },
          style: { stroke: color, strokeWidth: on ? 2 : 1.25, strokeDasharray: e.dashed ? '4 4' : undefined, opacity: path && !on ? 0.2 : 1 },
        }
      }),
    [path, grey, blue],
  )

  const resetLayout = useCallback(() => setNodes(NODES), [setNodes])

  useEffect(() => {
    const sync = () => setFull(document.fullscreenElement === box.current)
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])

  const toggleFull = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen()
    else void box.current?.requestFullscreen()
  }, [])

  return (
    <ActionsCtx.Provider value={actions}>
      <FocusCtx.Provider value={focusCtx}>
      <div ref={box} className={`flow${full ? ' is-full' : ''}`} role="group" aria-label="Longhorn component diagram">
        <ReactFlow
          nodes={nodes}
          onNodesChange={onNodesChange}
          edges={edges}
          nodeTypes={nodeTypes}
          fitView
          fitViewOptions={{ padding: 0.05 }}
          minZoom={0.4}
          maxZoom={1.5}
          nodesDraggable
          nodeDragThreshold={4}
          nodesConnectable={false}
          nodesFocusable={false}
          edgesFocusable={false}
          elementsSelectable={false}
          zoomOnScroll={false}
          preventScrolling={false}
          proOptions={{ hideAttribution: true }}
        >
          <Controls showInteractive={false}>
            <ControlButton onClick={resetLayout} title="Reset box positions" aria-label="Reset box positions">
              <span aria-hidden="true">&#8634;</span>
            </ControlButton>
            <ControlButton
              onClick={toggleFull}
              title={full ? 'Exit full screen' : 'Full screen'}
              aria-label={full ? 'Exit full screen' : 'Full screen'}
            >
              <span aria-hidden="true">{full ? '\u2715' : '\u26F6'}</span>
            </ControlButton>
          </Controls>
        </ReactFlow>
      </div>
      </FocusCtx.Provider>
    </ActionsCtx.Provider>
  )
}
