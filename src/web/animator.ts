import { anglesFromQuat, clamp, eyeCurve, limitHead, pairEyes, smoothing } from '../shared/motion'
import type { Config, FaceState } from '../shared/types'
import type { MotionPose } from './pose'

const REST_SPEED = 4 // về tư thế nghỉ trong khoảng 1 giây
const BLINK_SECONDS = 0.15
const ARM_SPEED = 10

export function createAnimator() {
  const pose: MotionPose = {
    yaw: 0, pitch: 0, roll: 0, dx: 0, dy: 0, eyeLeft: 1, eyeRight: 1, mouth: 0, breath: 0,
    leftArmZ: -1.2, leftElbow: 0, rightArmZ: 1.2, rightElbow: 0, torsoRoll: 0, torsoYaw: 0,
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

    // Không thấy tay thì hạ về tư thế nghỉ.
    const body = face?.body
    const arms = {
      leftArmZ: body?.left?.z ?? -config.armAngle,
      leftElbow: body?.left?.elbow ?? 0,
      rightArmZ: body?.right?.z ?? config.armAngle,
      rightElbow: body?.right?.elbow ?? 0,
      torsoRoll: body?.torsoRoll ?? 0,
      torsoYaw: body?.torsoYaw ?? 0,
    }
    const armK = smoothing(body ? ARM_SPEED : REST_SPEED, delta)
    for (const key of Object.keys(arms) as (keyof typeof arms)[]) pose[key] += (arms[key] - pose[key]) * armK
    pose.breath = Math.sin(time * Math.PI * 0.5) * 0.02 * (1 - follow)
    return pose
  }
}
