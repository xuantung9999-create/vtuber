import { describe, expect, it } from 'vitest'
import { parseBodyPacket, toBodyState } from '../src/shared/body'

// Toạ độ ảnh chưa soi gương: tay trái người thật nằm bên phải ảnh.
const packet = (left: number[][], right: number[][]) =>
  new TextEncoder().encode(
    JSON.stringify({
      lm: [[1.1, 0.6, 0, 1], [0.7, 0.6, 0, 1], left[0], right[0], left[1], right[1]],
    }),
  )
const solve = (left: number[][], right: number[][]) => toBodyState(parseBodyPacket(packet(left, right))!)!

const downL = [[1.1, 0.85, 0, 1], [1.1, 1.1, 0, 1]]
const downR = [[0.7, 0.85, 0, 1], [0.7, 1.1, 0, 1]]

describe('gói thân người', () => {
  it('hai tay buông: trái -90, phải +90 độ (VRM 1.0)', () => {
    const b = solve(downL, downR)
    expect(b.left!.z).toBeCloseTo(-Math.PI / 2, 3)
    expect(b.right!.z).toBeCloseTo(Math.PI / 2, 3)
    expect(Math.abs(b.left!.elbow)).toBeLessThan(0.01) // solver cộng 1e-6 vào độ dài nên không đúng 0
  })

  it('giơ tay trái ngang, tay phải không đổi', () => {
    const b = solve([[1.35, 0.6, 0, 1], [1.6, 0.6, 0, 1]], downR)
    expect(b.left!.z).toBeCloseTo(0, 3)
    expect(b.right!.z).toBeCloseTo(Math.PI / 2, 3)
  })

  it('khuỷu ngoài khung hình thì tay đó là null', () => {
    const b = solve([[1.1, 1.2, 0, 0.1], [1.1, 1.4, 0, 0.1]], downR)
    expect(b.left).toBeNull()
    expect(b.right).not.toBeNull()
  })

  it('bỏ gói hỏng', () => {
    expect(parseBodyPacket(new TextEncoder().encode('abc'))).toBeNull()
    expect(parseBodyPacket(new TextEncoder().encode('{"lm":[[1,2,3,null]]}'))).toBeNull()
  })
})
