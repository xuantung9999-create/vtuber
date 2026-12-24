import { anglesFromQuat, clamp, eyeCurve, limitHead, pairEyes, smoothing } from '../shared/motion'
import { RELAXED_CURL } from '../shared/hand'
import { normalize } from '../shared/transform'
import type { Config, FaceState, Quat } from '../shared/types'
import type { MotionPose } from './pose'

const REST_SPEED = 4 // về tư thế nghỉ trong khoảng 1 giây
const BLINK_SECONDS = 0.15
const ARM_SPEED = 10

/** Nội suy quaternion theo đường ngắn. */
function blend(from: Quat, to: Quat, k: number): Quat {
  const sign = from[0] * to[0] + from[1] * to[1] + from[2] * to[2] + from[3] * to[3] < 0 ? -1 : 1
  return normalize(from.map((v, i) => v + (sign * to[i]! - v) * k) as Quat)
}

export function createAnimator() {
  const pose: MotionPose = {
    yaw: 0, pitch: 0, roll: 0, dx: 0, dy: 0, eyeLeft: 1, eyeRight: 1, mouth: 0, breath: 0,
    leftUpper: [0, 0, -0.565, 0.825], leftLower: [0, 0, 0, 1],
    rightUpper: [0, 0, 0.565, 0.825], rightLower: [0, 0, 0, 1], torsoRoll: 0, torsoYaw: 0,
    leftHand: [0, 0, 0, 1], rightHand: [0, 0, 0, 1],
    leftThigh: [0, 0, 0, 1], leftShin: [0, 0, 0, 1], leftFoot: [0, 0, 0, 1],
    rightThigh: [0, 0, 0, 1], rightShin: [0, 0, 0, 1], rightFoot: [0, 0, 0, 1],
    leftFingers: Array<number>(15).fill(RELAXED_CURL), rightFingers: Array<number>(15).fill(RELAXED_CURL),
  }
  let follow = 0 // 0 = nghỉ, 1 = đang bám mặt
  let time = 0
  let nextBlink = 3

  return function step(delta: number, face: FaceState | null, config: Config): MotionPose {
    time += delta
    const tracking = !!face?.tracking
    follow += ((tracking ? 1 : 0) - follow) * smoothing(3, delta)

    let target = { yaw: 0, pitch: 0, roll: 0, dx: 0, dy: 0, eyeLeft: 1, eyeRight: 1, mouth: 0 }
    if (face?.tracking) {
      const raw = anglesFromQuat(face.head)
      const [eyeLeft, eyeRight] = pairEyes(
        eyeCurve(face.eyeOpenLeft, config.eyeClosed, config.eyeOpen),
        eyeCurve(face.eyeOpenRight, config.eyeClosed, config.eyeOpen),
        raw.yaw,
      )
      target = {
        ...limitHead(raw, config.headGain),
        dx: face.offset[0],
        dy: face.offset[1],
        eyeLeft,
        eyeRight,
        mouth: clamp(face.mouthOpen * config.mouthGain, 0, 1),
      }
    }

    // Vừa bắt lại mặt thì tăng tốc dần để không giật.
    const headK = smoothing(tracking ? REST_SPEED + (config.headSpeed - REST_SPEED) * follow : REST_SPEED, delta)
    const faceK = smoothing(tracking ? config.faceSpeed : REST_SPEED * 2, delta)
    for (const key of ['yaw', 'pitch', 'roll', 'dx', 'dy'] as const) pose[key] += (target[key] - pose[key]) * headK

    if (time > nextBlink + BLINK_SECONDS) nextBlink = time + 2.5 + Math.random() * 3
    const autoBlink = !tracking && time >= nextBlink
    for (const key of ['eyeLeft', 'eyeRight'] as const) {
      pose[key] += ((autoBlink ? 0 : target[key]) - pose[key]) * (autoBlink ? smoothing(40, delta) : faceK)
    }
    pose.mouth += (target.mouth - pose.mouth) * faceK

    // Không thấy tay, chân thì hạ về tư thế nghỉ.
    const body = face?.body
    const armK = smoothing(body ? ARM_SPEED : REST_SPEED, delta)
    const rest = (z: number): Quat => [0, 0, Math.sin(z / 2), Math.cos(z / 2)]
    const straight: Quat = [0, 0, 0, 1]
    const limbs = {
      leftUpper: body?.left?.upper ?? rest(-config.armAngle),
      leftLower: body?.left?.lower ?? straight,
      rightUpper: body?.right?.upper ?? rest(config.armAngle),
      rightLower: body?.right?.lower ?? straight,
      leftHand: body?.left?.hand?.wrist ?? straight,
      rightHand: body?.right?.hand?.wrist ?? straight,
      leftThigh: body?.leftLeg?.upper ?? straight,
      leftShin: body?.leftLeg?.lower ?? straight,
      leftFoot: body?.leftLeg?.foot ?? straight,
      rightThigh: body?.rightLeg?.upper ?? straight,
      rightShin: body?.rightLeg?.lower ?? straight,
      rightFoot: body?.rightLeg?.foot ?? straight,
    }
    const handK = smoothing(body ? ARM_SPEED * 1.5 : REST_SPEED, delta)
    for (const side of ['left', 'right'] as const) {
      const curls = body?.[side]?.hand?.fingers
      pose[`${side}Fingers`] = pose[`${side}Fingers`].map((v, i) => v + ((curls?.[i] ?? RELAXED_CURL) - v) * handK)
    }
    for (const key of Object.keys(limbs) as (keyof typeof limbs)[]) pose[key] = blend(pose[key], limbs[key], armK)
    pose.torsoRoll += ((body?.torsoRoll ?? 0) - pose.torsoRoll) * armK
    pose.torsoYaw += ((body?.torsoYaw ?? 0) - pose.torsoYaw) * armK
    pose.breath = Math.sin(time * Math.PI * 0.5) * 0.02 * (1 - follow)
    return pose
  }
}
