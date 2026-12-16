import { FACE_BYTES, OFFSET } from '../src/shared/packet'
import type { Quat, Vec3 } from '../src/shared/types'

export type FakeFace = {
  q: Quat
  t: Vec3
  eyeOpenLeft: number
  eyeOpenRight: number
  mouthOpen: number
  success?: boolean
}

export function encodeFace(face: FakeFace, id = 0, time = Date.now() / 1000): Uint8Array {
  const data = new Uint8Array(FACE_BYTES)
  const view = new DataView(data.buffer)
  const f32 = (offset: number, value: number) => view.setFloat32(offset, value, true)
  view.setFloat64(OFFSET.time, time, true)
  view.setInt32(OFFSET.id, id, true)
  f32(OFFSET.width, 640)
  f32(OFFSET.height, 360)
  f32(OFFSET.eyeRight, face.eyeOpenRight)
  f32(OFFSET.eyeLeft, face.eyeOpenLeft)
  view.setUint8(OFFSET.success, face.success === false ? 0 : 1)
  face.q.forEach((v, i) => f32(OFFSET.quaternion + i * 4, v))
  face.t.forEach((v, i) => f32(OFFSET.translation + i * 4, v))
  f32(OFFSET.features + 12 * 4, face.mouthOpen)
  return data
}
