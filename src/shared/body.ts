import { solveArm, solveSpine, type Point } from './arm'
import type { ArmState, BodyState } from './types'

const VISIBLE = 0.5
const DEG = 180 / Math.PI

/** Gói của trackers/pose/capture.py: vai, khuỷu, cổ tay (trái rồi phải). */
export function parseBodyPacket(data: Uint8Array): Point[] | null {
  let message: unknown
  try {
    message = JSON.parse(new TextDecoder().decode(data))
  } catch {
    return null
  }
  const lm = (message as { lm?: unknown } | null)?.lm
  if (!Array.isArray(lm) || lm.length !== 6) return null
  const ok = lm.every((p) => Array.isArray(p) && p.length === 4 && p.every(Number.isFinite))
  if (!ok) return null
  return (lm as [number, number, number, number][]).map(([x, y, z, visibility]) => ({ x, y, z, visibility }))
}

/**
 * Góc theo quy ước VRM 1.0, "trái/phải" của người thật, CHƯA soi gương.
 * arm-solver trả góc theo trục của VRM 0.x, nên góc Z phải đổi dấu.
 */
export function toBodyState(points: Point[]): BodyState | null {
  const [ls, rs, le, re, lw, rw] = points as [Point, Point, Point, Point, Point, Point]
  if (ls.visibility < VISIBLE || rs.visibility < VISIBLE) return null

  const arm = (shoulder: Point, elbow: Point, wrist: Point, isLeft: boolean): ArmState | null => {
    if (elbow.visibility < VISIBLE) return null
    const solved = solveArm(shoulder, elbow, wrist, isLeft)
    return { z: -solved.upperArmZ, elbow: wrist.visibility < VISIBLE ? 0 : solved.lowerArmY }
  }

  const spine = solveSpine(ls, rs)
  return {
    left: arm(ls, le, lw, true),
    right: arm(rs, re, rw, false),
    torsoRoll: spine.roll * DEG,
    // Quay sang trái mình thì vai phải tiến về camera (z nhỏ đi), yaw phải dương.
    torsoYaw: -spine.yaw * DEG,
  }
}
