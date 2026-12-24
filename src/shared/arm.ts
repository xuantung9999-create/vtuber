/*
 * Đổi hướng cánh tay 3D thành quaternion cho xương VRM 1.0 (chưa soi gương).
 * Hệ trục của avatar: +X là bên trái avatar, +Y lên, +Z ra trước.
 *
 * solveSpine lấy từ sunya9/vrm-camera, src/lib/arm-solver.ts,
 * commit 17e314f29534025960defa07a89e001e45ca41e1.
 *
 * MIT License
 * Copyright (c) 2026 sunya
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
import { clamp } from './motion'
import { conjugate, multiply, normalize } from './transform'
import type { Quat, Vec3 } from './types'

export type Point = { x: number; y: number; z: number; visibility: number }

export function solveSpine(leftShoulder: Point, rightShoulder: Point) {
  return {
    roll: clamp((rightShoulder.y - leftShoulder.y) * 0.5, -0.15, 0.15),
    yaw: clamp(rightShoulder.z - leftShoulder.z, -0.3, 0.3),
  }
}

export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
export const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s]
export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const unit = (a: Vec3): Vec3 => scale(a, 1 / (Math.hypot(...a) || 1))

export function rotate(q: Quat, v: Vec3): Vec3 {
  const p = multiply(multiply(q, [v[0], v[1], v[2], 0]), conjugate(q))
  return [p[0], p[1], p[2]]
}

/** Xoay ngắn nhất đưa hướng `from` tới `to` (cả hai đã chuẩn hóa). */
export function between(from: Vec3, to: Vec3): Quat {
  const d = dot(from, to)
  // Ngược hẳn: quay 180 độ quanh một trục vuông góc với `from` (tay dọc X, chân dọc Y).
  if (d < -0.9999) return Math.abs(from[1]) > 0.9 ? [1, 0, 0, 0] : [0, 1, 0, 0]
  const [x, y, z] = cross(from, to)
  return normalize([x, y, z, 1 + d])
}

/** Xoay góc `angle` quanh trục đã chuẩn hóa. */
export function around(axis: Vec3, angle: number): Quat {
  const s = Math.sin(angle / 2)
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(angle / 2)]
}

/** Xoay đưa trục chính tới `main`, rồi xoắn quanh nó cho trục phụ sát `side` nhất. */
export function alignBasis(restMain: Vec3, restSide: Vec3, main: Vec3, side: Vec3): Quat {
  const u = unit(main)
  const swing = between(restMain, u)
  const n = unit(add(side, scale(u, -dot(side, u))))
  const from = rotate(swing, restSide)
  const twist = Math.atan2(dot(cross(from, n), u), dot(from, n))
  return multiply(around(u, twist), swing)
}

/**
 * Góc hai xương từ hướng cánh tay (vai -> khuỷu) và cẳng tay (khuỷu -> cổ tay).
 * Ở tư thế chữ T, khuỷu gập ra trước; độ xoắn cánh tay được chọn để giữ đúng điều đó.
 */
export function armRotations(upperDir: Vec3, lowerDir: Vec3 | null, isLeft: boolean): { upper: Quat; lower: Quat } {
  const rest: Vec3 = [isLeft ? 1 : -1, 0, 0]
  const u = unit(upperDir)
  let upper = between(rest, u)
  if (!lowerDir) return { upper, lower: [0, 0, 0, 1] }

  const f = unit(lowerDir)
  const bend = add(f, scale(u, -dot(f, u))) // phần cẳng tay lệch khỏi trục cánh tay
  const amount = Math.hypot(...bend)
  const forward = rotate(upper, [0, 0, 1])
  if (amount > 1e-3) {
    const n = unit(bend)
    const twist = Math.atan2(dot(cross(forward, n), u), dot(forward, n))
    // Tay gần thẳng thì hướng gập không đáng tin, chỉ xoắn một phần.
    upper = multiply(around(u, twist * clamp((amount - 0.1) / 0.3, 0, 1)), upper)
  }
  return { upper, lower: between(rest, unit(rotate(conjugate(upper), f))) }
}
