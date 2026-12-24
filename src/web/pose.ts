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
  leftUpper: Quat // xương VRM 1.0
  leftLower: Quat
  rightUpper: Quat
  rightLower: Quat
  leftHand: Quat
  rightHand: Quat
  leftThigh: Quat
  leftShin: Quat
  leftFoot: Quat
  rightThigh: Quat
  rightShin: Quat
  rightFoot: Quat
  leftFingers: number[] // 15 góc gập, xem HandState
  rightFingers: number[]
  torsoRoll: number // độ
  torsoYaw: number
}

export type PoseOptions = { mirror: boolean; vrm0: boolean; moveGain: number }

type CoreBone =
  | 'head' | 'neck' | 'chest' | 'spine'
  | 'leftUpperArm' | 'rightUpperArm' | 'leftLowerArm' | 'rightLowerArm' | 'leftHand' | 'rightHand'
  | 'leftUpperLeg' | 'rightUpperLeg' | 'leftLowerLeg' | 'rightLowerLeg' | 'leftFoot' | 'rightFoot'

export type AvatarPose = {
  bones: Record<CoreBone, Quat> & Record<string, Quat> // thêm xương ngón tay
  position: [number, number]
  blinkLeft: number
  blinkRight: number
  aa: number
}

const HEAD_SHARE = 0.7
const MOVE_LIMIT = 0.15 // mét

const limit = (v: number) => Math.min(MOVE_LIMIT, Math.max(-MOVE_LIMIT, v))
const FINGERS = ['Thumb', 'Index', 'Middle', 'Ring', 'Little']
const aboutY = (a: number): Quat => [0, Math.sin(a / 2), 0, Math.cos(a / 2)]
const aboutZ = (a: number): Quat => [0, 0, Math.sin(a / 2), Math.cos(a / 2)]

/** Ngón cái gập ngang lòng bàn tay (quanh Y), bốn ngón kia gập xuống (quanh Z). */
function fingerBones(side: 'left' | 'right', curls: number[]): [string, Quat][] {
  const sign = side === 'left' ? 1 : -1
  return FINGERS.flatMap((finger, f) => {
    const joints = f === 0 ? ['Metacarpal', 'Proximal', 'Distal'] : ['Proximal', 'Intermediate', 'Distal']
    return joints.map((joint, j): [string, Quat] => {
      const curl = curls[f * 3 + j] ?? 0
      return [`${side}${finger}${joint}`, f === 0 ? aboutY(curl * sign) : aboutZ(-curl * sign)]
    })
  })
}

const aboutX = (a: number): Quat => [Math.sin(a / 2), 0, 0, Math.cos(a / 2)]

/** Nơi DUY NHẤT xử lý soi gương và khác biệt giữa VRM 0.x với 1.0. */
export function toAvatarPose(m: MotionPose, o: PoseOptions): AvatarPose {
  const side = o.mirror ? -1 : 1
  const head = (share: number) =>
    quatFromAngles({
      // Đầu là con của thân, nên trừ phần thân đã xoay.
      yaw: (m.yaw - m.torsoYaw) * side * share,
      pitch: m.pitch * share,
      roll: (m.roll - m.torsoRoll) * side * share,
    })
  // Soi gương: tay phải của người thật điều khiển tay trái avatar, phép xoay lật qua mặt phẳng X.
  const flip = ([x, y, z, w]: Quat): Quat => [x, -y, -z, w]
  const arms = o.mirror
    ? { lu: flip(m.rightUpper), ll: flip(m.rightLower), ru: flip(m.leftUpper), rl: flip(m.leftLower) }
    : { lu: m.leftUpper, ll: m.leftLower, ru: m.rightUpper, rl: m.rightLower }
  const hands = o.mirror
    ? { l: flip(m.rightHand), r: flip(m.leftHand), lf: m.rightFingers, rf: m.leftFingers }
    : { l: m.leftHand, r: m.rightHand, lf: m.leftFingers, rf: m.rightFingers }
  const legs = o.mirror
    ? { lu: flip(m.rightThigh), ll: flip(m.rightShin), lf: flip(m.rightFoot), ru: flip(m.leftThigh), rl: flip(m.leftShin), rf: flip(m.leftFoot) }
    : { lu: m.leftThigh, ll: m.leftShin, lf: m.leftFoot, ru: m.rightThigh, rl: m.rightShin, rf: m.rightFoot }
  // Góc gập không đổi khi soi gương, chỉ trục gập theo bên của avatar.
  const fingers = [...fingerBones('left', hands.lf), ...fingerBones('right', hands.rf)]
  // VRM 0.x: (x, y, z, w) -> (-x, y, -z, w), áp dụng sau bước soi gương.
  const fix = ([x, y, z, w]: Quat): Quat => (o.vrm0 ? [-x, y, -z, w] : [x, y, z, w])
  return {
    bones: {
      head: fix(head(HEAD_SHARE)),
      neck: fix(head(1 - HEAD_SHARE)),
      chest: fix(aboutX(m.breath)),
      spine: fix(quatFromAngles({ yaw: m.torsoYaw * side, pitch: 0, roll: m.torsoRoll * side })),
      leftUpperArm: fix(arms.lu),
      rightUpperArm: fix(arms.ru),
      leftLowerArm: fix(arms.ll),
      rightLowerArm: fix(arms.rl),
      leftHand: fix(hands.l),
      rightHand: fix(hands.r),
      leftUpperLeg: fix(legs.lu),
      leftLowerLeg: fix(legs.ll),
      leftFoot: fix(legs.lf),
      rightUpperLeg: fix(legs.ru),
      rightLowerLeg: fix(legs.rl),
      rightFoot: fix(legs.rf),
      ...Object.fromEntries(fingers.map(([name, q]) => [name, fix(q)])),
    },
    position: [limit(m.dx * o.moveGain) * side, limit(m.dy * o.moveGain)],
    blinkLeft: 1 - (o.mirror ? m.eyeRight : m.eyeLeft),
    blinkRight: 1 - (o.mirror ? m.eyeLeft : m.eyeRight),
    aa: m.mouth,
  }
}
