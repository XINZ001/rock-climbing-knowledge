import { useEffect } from 'react'

// 有 3D 演示的知识点。新增动作时，这里和 public/climb3d/moves-*.js 末尾的 link 各加一行。
const KPS = new Set([
  'kp-edging', 'kp-smearing', 'kp-toe-hook', 'kp-heel-hook',
  'kp-bicycle', 'kp-foot-switching', 'kp-smedging', 'kp-jug-hold',
  'kp-sloper-hold', 'kp-pinch-hold', 'kp-pocket-hold', 'kp-undercling-sidepull-gaston',
  'kp-palming', 'kp-hand-sequence', 'kp-claw-hook-grip', 'kp-full-crimp',
  'kp-half-crimp', 'kp-open-hand-grip', 'kp-flagging', 'kp-drop-knee',
  'kp-twist-lock', 'kp-back-step', 'kp-diagonal-support', 'kp-stemming',
  'kp-layback', 'kp-high-step-mantle', 'kp-knee-bar', 'kp-dyno-technique',
  'kp-deadpoint', 'kp-coordination-timing', 'kp-lunge-types', 'kp-swing-momentum',
  'kp-campus-moves', 'kp-figure-four', 'kp-matching-bumping-crossthrough', 'kp-slab-technique',
  'kp-overhang-technique', 'kp-roof-technique', 'kp-arete-mantle', 'kp-vertical-wall-technique',
  'kp-crack-hand-jam', 'kp-crack-foot-body-jam',
])

export const hasMove3D = (id) => KPS.has(id)

export default function Move3D({ kp }) {
  useEffect(() => {
    if (document.getElementById('climb3d')) return
    const s = document.createElement('script')
    s.id = 'climb3d'
    s.src = '/climb3d/element.js'
    document.head.appendChild(s)
  }, [])
  return <climb-move kp={kp} />
}
