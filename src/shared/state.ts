import { clamp } from './motion'
import type { RawFace } from './packet'
import { headFromQuat, offsetFrom } from './transform'
import type { Calibration, FaceState } from './types'

export function toFaceState(face: RawFace, calibration: Calibration, seq: number): FaceState {
  return {
    seq,
    tracking: true,
    head: headFromQuat(face.q, calibration.q),
    offset: offsetFrom(face.t, calibration.t),
    eyeOpenLeft: clamp(face.eyeOpenLeft, 0, 1),
    eyeOpenRight: clamp(face.eyeOpenRight, 0, 1),
    mouthOpen: clamp(face.mouthOpen, 0, 1),
    body: null,
  }
}

export function restState(seq: number): FaceState {
  return {
    seq,
    tracking: false,
    head: [0, 0, 0, 1],
    offset: [0, 0],
    eyeOpenLeft: 1,
    eyeOpenRight: 1,
    mouthOpen: 0,
    body: null,
  }
}
