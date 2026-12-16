import type { Quat, Vec3 } from './types'

export const FACE_BYTES = 1785

export const OFFSET = {
  time: 0,
  id: 8,
  width: 12,
  height: 16,
  eyeRight: 20,
  eyeLeft: 24,
  success: 28,
  quaternion: 33,
  translation: 61,
  features: 1729,
} as const

const MOUTH_OPEN_FEATURE = 12

export type RawFace = {
  id: number
  eyeOpenRight: number
  eyeOpenLeft: number
  q: Quat
  t: Vec3
  mouthOpen: number
}

/** Trả về các khuôn mặt dùng được. Gói sai độ dài hoặc khung hỏng bị bỏ. */
export function parsePacket(data: Uint8Array): RawFace[] {
  if (data.byteLength === 0 || data.byteLength % FACE_BYTES !== 0) return []
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  const faces: RawFace[] = []
  for (let base = 0; base < data.byteLength; base += FACE_BYTES) {
    if (view.getUint8(base + OFFSET.success) === 0) continue
    const f32 = (offset: number) => view.getFloat32(base + offset, true)
    const face: RawFace = {
      id: view.getInt32(base + OFFSET.id, true),
      eyeOpenRight: f32(OFFSET.eyeRight),
      eyeOpenLeft: f32(OFFSET.eyeLeft),
      q: [
        f32(OFFSET.quaternion),
        f32(OFFSET.quaternion + 4),
        f32(OFFSET.quaternion + 8),
        f32(OFFSET.quaternion + 12),
      ],
      t: [f32(OFFSET.translation), f32(OFFSET.translation + 4), f32(OFFSET.translation + 8)],
      mouthOpen: f32(OFFSET.features + MOUTH_OPEN_FEATURE * 4),
    }
    const numbers = [face.eyeOpenRight, face.eyeOpenLeft, face.mouthOpen, ...face.q, ...face.t]
    if (numbers.every(Number.isFinite) && Math.hypot(...face.q) > 1e-6) faces.push(face)
  }
  return faces
}
