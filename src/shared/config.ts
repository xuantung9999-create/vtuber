import { clamp } from './motion'
import type { Calibration, Config } from './types'

export const DEFAULT_CONFIG: Config = {
  model: 'VRM1_Constraint_Twist_Sample.vrm',
  mirror: true,
  body: true,
  legs: false,
  timeoutMs: 500,
  eyeClosed: 0.2,
  eyeOpen: 0.8,
  headGain: 1,
  mouthGain: 1,
  moveGain: 0.15,
  headSpeed: 12,
  faceSpeed: 30,
  armAngle: 1.2,
  calibration: null,
}

export const RANGES = {
  timeoutMs: [100, 3000],
  eyeClosed: [0, 1],
  eyeOpen: [0, 1],
  headGain: [0, 2],
  mouthGain: [0, 3],
  moveGain: [0, 0.5],
  headSpeed: [2, 40],
  faceSpeed: [5, 60],
  armAngle: [0, 1.6],
} as const

function isCalibration(v: unknown): v is Calibration {
  const c = v as Calibration | null
  const numbers = (a: unknown, n: number) => Array.isArray(a) && a.length === n && a.every(Number.isFinite)
  return !!c && numbers(c.q, 4) && numbers(c.t, 3)
}

/** Chỉ nhận trường đã biết, đúng kiểu và trong khoảng cho phép. */
export function mergeConfig(base: Config, patch: unknown): Config {
  const next = { ...base }
  if (typeof patch !== 'object' || patch === null) return next
  const p = patch as Record<string, unknown>
  for (const key of Object.keys(RANGES) as (keyof typeof RANGES)[]) {
    const v = p[key]
    const [min, max] = RANGES[key]
    if (typeof v === 'number' && Number.isFinite(v)) next[key] = clamp(v, min, max)
  }
  if (typeof p.mirror === 'boolean') next.mirror = p.mirror
  if (typeof p.body === 'boolean') next.body = p.body
  if (typeof p.legs === 'boolean') next.legs = p.legs
  if (typeof p.model === 'string' && /^[\w.-]+\.vrm$/i.test(p.model)) next.model = p.model
  if (p.calibration === null || isCalibration(p.calibration)) next.calibration = p.calibration
  return next
}
