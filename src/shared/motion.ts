import type { Quat } from './types'

export type Angles = { yaw: number; pitch: number; roll: number } // độ, thứ tự YXZ

export const HEAD_LIMIT: Angles = { yaw: 45, pitch: 30, roll: 30 }

const RAD = Math.PI / 180

export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

/** Phần cần đi trong một frame, không phụ thuộc fps. */
export const smoothing = (k: number, delta: number) => 1 - Math.exp(-k * delta)

export function anglesFromQuat([x, y, z, w]: Quat): Angles {
  const m23 = 2 * (y * z - w * x)
  const pitch = Math.asin(-clamp(m23, -1, 1))
  const yaw = Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y))
  const roll = Math.atan2(2 * (x * y + w * z), 1 - 2 * (x * x + z * z))
  return { yaw: yaw / RAD, pitch: pitch / RAD, roll: roll / RAD }
}

export function quatFromAngles({ yaw, pitch, roll }: Angles): Quat {
  const c1 = Math.cos((pitch * RAD) / 2)
  const s1 = Math.sin((pitch * RAD) / 2)
  const c2 = Math.cos((yaw * RAD) / 2)
  const s2 = Math.sin((yaw * RAD) / 2)
  const c3 = Math.cos((roll * RAD) / 2)
  const s3 = Math.sin((roll * RAD) / 2)
  return [
    s1 * c2 * c3 + c1 * s2 * s3,
    c1 * s2 * c3 - s1 * c2 * s3,
    c1 * c2 * s3 - s1 * s2 * c3,
    c1 * c2 * c3 + s1 * s2 * s3,
  ]
}

export function limitHead(a: Angles, gain = 1): Angles {
  return {
    yaw: clamp(a.yaw * gain, -HEAD_LIMIT.yaw, HEAD_LIMIT.yaw),
    pitch: clamp(a.pitch * gain, -HEAD_LIMIT.pitch, HEAD_LIMIT.pitch),
    roll: clamp(a.roll * gain, -HEAD_LIMIT.roll, HEAD_LIMIT.roll),
  }
}

/** Dưới `closed` là nhắm hẳn, trên `open` là mở hẳn, ở giữa nội suy. */
export function eyeCurve(raw: number, closed: number, open: number): number {
  if (open <= closed) return raw > closed ? 1 : 0
  return clamp((raw - closed) / (open - closed), 0, 1)
}

/**
 * Ghép hai mắt (giá trị của người thật, đã qua eyeCurve).
 * yaw không soi gương: dương là người điều khiển quay sang trái mình,
 * khi đó mắt trái ở xa camera.
 */
export function pairEyes(left: number, right: number, yaw: number): [number, number] {
  if (yaw > 25) return [right, right]
  if (yaw < -25) return [left, left]
  if (Math.abs(left - right) < 0.2) {
    const mean = (left + right) / 2
    return [mean, mean]
  }
  return [left, right]
}
