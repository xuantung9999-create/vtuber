import { quatFromAngles, type Angles } from '../shared/motion'
import type { Quat } from '../shared/types'

/** Trạng thái đã làm mượt, theo người điều khiển, CHƯA soi gương. */
export type MotionPose = Angles & {
  dx: number
  dy: number
  eyeLeft: number
  eyeRight: number
  mouth: number
  breath: number // radian
}

export type PoseOptions = { mirror: boolean; vrm0: boolean; armAngle: number; moveGain: number }

export type AvatarPose = {
  bones: Record<'head' | 'neck' | 'chest' | 'leftUpperArm' | 'rightUpperArm', Quat>
  position: [number, number]
  blinkLeft: number
  blinkRight: number
  aa: number
}

const HEAD_SHARE = 0.7
const MOVE_LIMIT = 0.15 // mét

const limit = (v: number) => Math.min(MOVE_LIMIT, Math.max(-MOVE_LIMIT, v))
const aboutX = (a: number): Quat => [Math.sin(a / 2), 0, 0, Math.cos(a / 2)]
const aboutZ = (a: number): Quat => [0, 0, Math.sin(a / 2), Math.cos(a / 2)]

/** Nơi DUY NHẤT xử lý soi gương và khác biệt giữa VRM 0.x với 1.0. */
export function toAvatarPose(m: MotionPose, o: PoseOptions): AvatarPose {
  const side = o.mirror ? -1 : 1
  const head = (share: number) =>
    quatFromAngles({ yaw: m.yaw * side * share, pitch: m.pitch * share, roll: m.roll * side * share })
  // VRM 0.x: (x, y, z, w) -> (-x, y, -z, w), áp dụng sau bước soi gương.
  const fix = ([x, y, z, w]: Quat): Quat => (o.vrm0 ? [-x, y, -z, w] : [x, y, z, w])
  return {
    bones: {
      head: fix(head(HEAD_SHARE)),
      neck: fix(head(1 - HEAD_SHARE)),
      chest: fix(aboutX(m.breath)),
      leftUpperArm: fix(aboutZ(-o.armAngle)),
      rightUpperArm: fix(aboutZ(o.armAngle)),
    },
    position: [limit(m.dx * o.moveGain) * side, limit(m.dy * o.moveGain)],
    blinkLeft: 1 - (o.mirror ? m.eyeRight : m.eyeLeft),
    blinkRight: 1 - (o.mirror ? m.eyeLeft : m.eyeRight),
    aa: m.mouth,
  }
}
