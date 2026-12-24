export type Quat = [number, number, number, number] // x, y, z, w
export type Vec3 = [number, number, number]

/** Dữ liệu server gửi sang web. */
export type FaceState = {
  seq: number // tăng dần, bỏ gói cũ hơn
  tracking: boolean // false khi mất mặt
  head: Quat // sau hiệu chỉnh, CHƯA soi gương
  offset: [number, number] // dx, dy sau hiệu chỉnh, CHƯA soi gương
  eyeOpenLeft: number // của người thật, 0..1
  eyeOpenRight: number
  mouthOpen: number // 0..1
  body: BodyState | null // null khi không bám được thân
}

/** fingers: độ gập (radian), 5 ngón x 3 khớp: cái, trỏ, giữa, áp út, út. */
export type HandState = { wrist: Quat; fingers: number[] }
export type ArmState = { upper: Quat; lower: Quat; hand: HandState | null } // xương VRM 1.0
export type LegState = { upper: Quat; lower: Quat; foot: Quat }
export type BodyState = {
  left: ArmState | null // của người thật; null khi không thấy khuỷu tay
  right: ArmState | null
  leftLeg: LegState | null // null khi không thấy đủ hông, gối, cổ chân
  rightLeg: LegState | null
  torsoRoll: number // độ
  torsoYaw: number
}

export type Calibration = { q: Quat; t: Vec3 }

export type Config = {
  model: string
  mirror: boolean
  body: boolean
  legs: boolean // bám chân và hiện toàn thân
  timeoutMs: number
  eyeClosed: number
  eyeOpen: number
  headGain: number
  mouthGain: number
  moveGain: number
  headSpeed: number
  faceSpeed: number
  armAngle: number
  calibration: Calibration | null
}

export type ServerStatus = {
  packetsPerSec: number
  tracking: boolean
  calibrated: boolean
  body: boolean
  legs: boolean // đang thấy ít nhất một chân
  models: string[]
}

export type ServerMessage =
  | { type: 'state'; state: FaceState }
  | { type: 'config'; config: Config }
  | { type: 'status'; status: ServerStatus }

export type ClientMessage =
  | { type: 'setConfig'; patch: Partial<Config> }
  | { type: 'calibrate' }
