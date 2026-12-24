import { armRotations, rotate, solveSpine, type Point } from './arm'
import { handRotations } from './hand'
import { legRotations } from './leg'
import { quatFromAngles } from './motion'
import { conjugate } from './transform'
import type { ArmState, BodyState, LegState, Vec3 } from './types'

const VISIBLE = 0.5
const ARM_POINTS = 6
const ALL_POINTS = 16
const DEG = 180 / Math.PI

/**
 * Gói của trackers/pose/capture.py: vai, khuỷu, cổ tay, rồi hông, gối, cổ chân, gót, mũi chân (trái rồi phải).
 * Phần chân là tùy chọn.
 * `image`: toạ độ trên hình; `world`: toạ độ 3D (mét) của MediaPipe.
 */
export type BodyPacket = { image: Point[]; world: Vec3[]; hands: [Vec3[] | null, Vec3[] | null] }

export function parseBodyPacket(data: Uint8Array): BodyPacket | null {
  let message: unknown
  try {
    message = JSON.parse(new TextDecoder().decode(data))
  } catch {
    return null
  }
  const { lm, w, h } = (message ?? {}) as { lm?: unknown; w?: unknown; h?: unknown }
  const rows = (v: unknown, size: number, count: number) =>
    Array.isArray(v) &&
    v.length === count &&
    v.every((p) => Array.isArray(p) && p.length === size && p.every(Number.isFinite))
  const count = Array.isArray(lm) && lm.length === ALL_POINTS ? ALL_POINTS : ARM_POINTS
  if (!rows(lm, 4, count) || !rows(w, 3, count)) return null
  return {
    image: (lm as [number, number, number, number][]).map(([x, y, z, visibility]) => ({ x, y, z, visibility })),
    world: w as Vec3[],
    // Bàn tay (21 điểm) là tùy chọn: trái rồi phải.
    hands: [0, 1].map((i) => {
      const hand: unknown = Array.isArray(h) ? h[i] : null
      return rows(hand, 3, 21) ? (hand as Vec3[]) : null
    }) as BodyPacket['hands'],
  }
}

/**
 * Góc theo quy ước VRM 1.0, "trái/phải" của người thật, CHƯA soi gương.
 * Toạ độ MediaPipe: x sang phải hình, y xuống, z càng nhỏ càng gần camera.
 */
export function toBodyState({ image, world, hands }: BodyPacket): BodyState | null {
  const [ls, rs, le, re, lw, rw] = image as [Point, Point, Point, Point, Point, Point]
  if (ls.visibility < VISIBLE || rs.visibility < VISIBLE) return null

  const spine = solveSpine(ls, rs)
  const torsoRoll = spine.roll * DEG
  // Quay sang trái mình thì vai phải tiến về camera (z nhỏ đi), yaw phải dương.
  const torsoYaw = -spine.yaw * DEG
  // Tay là con của thân, nên đưa hướng tay về hệ trục của thân.
  const toTorso = conjugate(quatFromAngles({ yaw: torsoYaw, pitch: 0, roll: torsoRoll }))
  const toAvatar = (p: Vec3): Vec3 => rotate(toTorso, [p[0], -p[1], -p[2]])
  const direction = (from: number, to: number): Vec3 => {
    const a = world[from]!
    const b = world[to]!
    return toAvatar([b[0] - a[0], b[1] - a[1], b[2] - a[2]])
  }

  const arm = (side: 0 | 1, elbow: Point, wrist: Point): ArmState | null => {
    if (elbow.visibility < VISIBLE) return null
    const lower = wrist.visibility < VISIBLE ? null : direction(2 + side, 4 + side)
    const bones = armRotations(direction(side, 2 + side), lower, side === 0)
    const points = hands[side]
    if (!points || !lower) return { ...bones, hand: null }
    const solved = handRotations(points.map(toAvatar), bones.upper, bones.lower, side === 0)
    return { upper: bones.upper, lower: solved.lower, hand: solved.hand }
  }

  // MediaPipe vẫn đoán điểm nằm ngoài hình, nên kiểm tra cả vị trí (y: 0 đỉnh hình, 1 đáy hình).
  const seen = (i: number) => {
    const p = image[i]
    return !!p && p.visibility >= VISIBLE && p.y > -0.02 && p.y < 1.02
  }
  // Hông avatar không xoay, nên hướng chân để nguyên, không đưa về hệ trục của thân.
  const straight = (from: number, to: number): Vec3 => {
    const a = world[from]!
    const b = world[to]!
    return [b[0] - a[0], a[1] - b[1], a[2] - b[2]]
  }
  const leg = (side: 0 | 1): LegState | null => {
    const [hip, knee, ankle, heel, toe] = [6 + side, 8 + side, 10 + side, 12 + side, 14 + side] as const
    if (!seen(hip) || !seen(knee) || !seen(ankle)) return null
    const foot = seen(heel) && seen(toe) ? { toe: straight(heel, toe), up: straight(heel, ankle) } : null
    return legRotations(straight(hip, knee), straight(knee, ankle), foot)
  }

  return { left: arm(0, le, lw), right: arm(1, re, rw), leftLeg: leg(0), rightLeg: leg(1), torsoRoll, torsoYaw }
}
