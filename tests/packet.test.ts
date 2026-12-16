import { describe, expect, it } from 'vitest'
import { FACE_BYTES, OFFSET, parsePacket } from '../src/shared/packet'
import { encodeFace, type FakeFace } from '../tools/encode'

const face: FakeFace = {
  q: [0.5, 0.5, 0.5, 0.5],
  t: [1, 2, 3],
  eyeOpenLeft: 0.25,
  eyeOpenRight: 0.75,
  mouthOpen: 0.5,
}

describe('parsePacket', () => {
  it('đọc một khuôn mặt 1785 byte', () => {
    const data = encodeFace(face, 7)
    expect(data.byteLength).toBe(1785)
    expect(parsePacket(data)).toEqual([
      { id: 7, eyeOpenRight: 0.75, eyeOpenLeft: 0.25, q: face.q, t: face.t, mouthOpen: 0.5 },
    ])
  })

  it('mắt phải nằm ở offset 20, mắt trái ở 24', () => {
    const view = new DataView(encodeFace(face).buffer)
    expect(view.getFloat32(20, true)).toBe(0.75)
    expect(view.getFloat32(24, true)).toBe(0.25)
  })

  it('đọc gói hai mặt, kể cả khi buffer không bắt đầu ở 0', () => {
    const data = new Uint8Array(3 + FACE_BYTES * 2)
    data.set(encodeFace(face, 0), 3)
    data.set(encodeFace(face, 1), 3 + FACE_BYTES)
    expect(parsePacket(data.subarray(3)).map((f) => f.id)).toEqual([0, 1])
  })

  it('bỏ gói sai độ dài', () => {
    expect(parsePacket(new Uint8Array(0))).toEqual([])
    expect(parsePacket(new Uint8Array(FACE_BYTES - 1))).toEqual([])
    expect(parsePacket(new Uint8Array(FACE_BYTES + 1))).toEqual([])
  })

  it('bỏ khung có NaN, Infinity hoặc success = 0', () => {
    expect(parsePacket(encodeFace({ ...face, mouthOpen: NaN }))).toEqual([])
    expect(parsePacket(encodeFace({ ...face, t: [Infinity, 0, 0] }))).toEqual([])
    expect(parsePacket(encodeFace({ ...face, success: false }))).toEqual([])
    const data = encodeFace(face)
    new DataView(data.buffer).setFloat32(OFFSET.quaternion, NaN, true)
    expect(parsePacket(data)).toEqual([])
  })
})
