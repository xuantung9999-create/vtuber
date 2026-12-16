/*
 * solveArm và phần roll/yaw của solveSpine lấy từ sunya9/vrm-camera,
 * src/lib/arm-solver.ts, commit 17e314f29534025960defa07a89e001e45ca41e1.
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

export type Point = { x: number; y: number; z: number; visibility: number }

export function solveArm(shoulder: Point, elbow: Point, wrist: Point, isLeft: boolean) {
  const dx = elbow.x - shoulder.x
  const dy = elbow.y - shoulder.y
  const armAngle = Math.atan2(isLeft ? dx : -dx, dy)
  const upperArmZ = isLeft
    ? clamp(-(armAngle - Math.PI / 2), -Math.PI / 2, Math.PI / 2)
    : clamp(armAngle - Math.PI / 2, -Math.PI / 2, Math.PI / 2)

  const upper = [elbow.x - shoulder.x, elbow.y - shoulder.y, elbow.z - shoulder.z] as const
  const lower = [wrist.x - elbow.x, wrist.y - elbow.y, wrist.z - elbow.z] as const
  const dot =
    (upper[0] * lower[0] + upper[1] * lower[1] + upper[2] * lower[2]) /
    ((Math.hypot(...upper) + 1e-6) * (Math.hypot(...lower) + 1e-6))
  const bend = Math.acos(clamp(dot, -1, 1)) * 1.3
  const lowerArmY = isLeft ? clamp(-bend, -2.5, 0) : clamp(bend, 0, 2.5)

  return { upperArmZ, lowerArmY }
}

export function solveSpine(leftShoulder: Point, rightShoulder: Point) {
  return {
    roll: clamp((rightShoulder.y - leftShoulder.y) * 0.5, -0.15, 0.15),
    yaw: clamp(rightShoulder.z - leftShoulder.z, -0.3, 0.3),
  }
}
