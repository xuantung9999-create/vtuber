import { add, alignBasis, between, dot, around, cross, rotate, scale, unit } from './arm'
import { clamp } from './motion'
import { conjugate, multiply } from './transform'
import type { LegState, Vec3 } from './types'

const DOWN: Vec3 = [0, -1, 0]
const FRONT: Vec3 = [0, 0, 1]
const UP: Vec3 = [0, 1, 0]

/** toe: gót -> mũi chân; up: gót -> cổ chân. */
export type FootDirection = { toe: Vec3; up: Vec3 }

/** Bỏ phần nằm dọc theo `axis` (đã chuẩn hóa). */
const across = (v: Vec3, axis: Vec3): Vec3 => add(v, scale(axis, -dot(v, axis)))

/**
 * Góc ba xương chân (VRM 1.0) từ hướng đùi (hông -> gối), cẳng chân (gối -> cổ chân) và bàn chân.
 * Gối gập thì mặt trước đùi ngược hướng gập; chân thẳng thì hướng đó không đáng tin, nên theo mũi chân.
 */
export function legRotations(thigh: Vec3, shin: Vec3, foot: FootDirection | null): LegState {
  const u = unit(thigh)
  const s = unit(shin)
  let upper = between(DOWN, u)

  const bend = scale(across(s, u), -1)
  const amount = Math.hypot(...bend)
  const trust = clamp((amount - 0.15) / 0.35, 0, 1)
  let front = scale(unit(bend), trust)
  if (foot) front = add(front, scale(across(unit(foot.toe), u), 1 - trust))
  const strength = Math.hypot(...front)
  if (strength > 1e-3) {
    const n = unit(front)
    const from = rotate(upper, FRONT)
    const twist = Math.atan2(dot(cross(from, n), u), dot(from, n))
    upper = multiply(around(u, twist * clamp(strength / 0.5, 0, 1)), upper)
  }

  const lower = between(DOWN, unit(rotate(conjugate(upper), s)))
  if (!foot) return { upper, lower, foot: [0, 0, 0, 1] }
  const toLocal = conjugate(multiply(upper, lower))
  return { upper, lower, foot: alignBasis(FRONT, UP, rotate(toLocal, foot.toe), rotate(toLocal, foot.up)) }
}
