/**
 * Cổ tay và ngón tay từ 21 điểm bàn tay, cùng hệ trục với arm.ts (VRM 1.0, chưa soi gương).
 * Tư thế chữ T: ngón tay dọc ±X, lòng bàn tay úp, ngón cái hướng ra trước (+Z).
 */
import { alignBasis } from './arm'
import { clamp } from './motion'
import { conjugate, multiply, normalize } from './transform'
import type { HandState, Quat, Vec3 } from './types'

const WRIST_LIMIT = (80 * Math.PI) / 180
export const RELAXED_CURL = 0.15

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const angle = (a: Vec3, b: Vec3) => {
  const n = Math.hypot(...a) * Math.hypot(...b) || 1
  return Math.acos(clamp((a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / n, -1, 1))
}

/** Độ gập 3 khớp của 5 ngón: cái, trỏ, giữa, áp út, út. */
export function fingerCurls(points: Vec3[]): number[] {
  const across = sub(points[5]!, points[17]!)
  const length = Math.hypot(...across) || 1
  /** Bỏ phần lệch ngang lòng bàn tay, để ngón xoè không bị tính là gập. */
  const flex = (v: Vec3): Vec3 => {
    const d = (v[0] * across[0] + v[1] * across[1] + v[2] * across[2]) / (length * length)
    return [v[0] - across[0] * d, v[1] - across[1] * d, v[2] - across[2] * d]
  }
  return [0, 1, 2, 3, 4].flatMap((finger) => {
    const chain = [0, 1, 2, 3, 4].map((i) => points[i === 0 ? 0 : finger * 4 + i]!)
    const bones = [0, 1, 2, 3].map((i) => sub(chain[i + 1]!, chain[i]!))
    return [0, 1, 2].map((i) => {
      // Ngón cái gập chéo nên giữ nguyên góc 3D; khớp gốc của nó vốn đã lệch sẵn.
      const bend = finger === 0 ? angle(bones[i]!, bones[i + 1]!) : angle(flex(bones[i]!), flex(bones[i + 1]!))
      return clamp(bend - (finger === 0 && i === 0 ? 0.2 : 0.05), 0, 1.6)
    })
  })
}
/**
 * `points`: 21 điểm trong hệ trục của thân. Trả về cẳng tay mới (nhận nửa độ xoắn
 * cổ tay cho da đỡ bị vặn) và bàn tay so với cẳng tay.
 */
export function handRotations(
  points: Vec3[],
  upper: Quat,
  lower: Quat,
  isLeft: boolean,
): { lower: Quat; hand: HandState } {
  const along = sub(points[9]!, points[0]!) // cổ tay -> gốc ngón giữa
  const thumbSide = sub(points[5]!, points[17]!) // gốc ngón út -> gốc ngón trỏ
  const world = alignBasis([isLeft ? 1 : -1, 0, 0], [0, 0, 1], along, thumbSide)
  let local = multiply(conjugate(multiply(upper, lower)), world)
  if (local[3] < 0) local = local.map((v) => -v) as Quat

  // local = swing * twist, twist quanh trục cẳng tay (X).
  const twist = normalize([local[0], 0, 0, local[3]])
  const swing = multiply(local, conjugate(twist))
  const twistAngle = 2 * Math.atan2(twist[0], twist[3])
  const half: Quat = [Math.sin(twistAngle / 4), 0, 0, Math.cos(twistAngle / 4)]

  const swingAngle = 2 * Math.acos(clamp(Math.abs(swing[3]), 0, 1))
  let limited = swing
  if (swingAngle > WRIST_LIMIT) {
    const s = Math.sin(WRIST_LIMIT / 2) / Math.sin(swingAngle / 2)
    const sign = swing[3] < 0 ? -1 : 1
    limited = [swing[0] * s * sign, swing[1] * s * sign, swing[2] * s * sign, Math.cos(WRIST_LIMIT / 2)]
  }
  return {
    lower: multiply(lower, half),
    hand: { wrist: multiply(conjugate(half), multiply(limited, twist)), fingers: fingerCurls(points) },
  }
}
