import type { Quat, Vec3 } from './types'

export function conjugate([x, y, z, w]: Quat): Quat {
  return [-x, -y, -z, w]
}

export function multiply(a: Quat, b: Quat): Quat {
  const [ax, ay, az, aw] = a
  const [bx, by, bz, bw] = b
  return [
    ax * bw + aw * bx + ay * bz - az * by,
    ay * bw + aw * by + az * bx - ax * bz,
    az * bw + aw * bz + ax * by - ay * bx,
    aw * bw - ax * bx - ay * by - az * bz,
  ]
}

export function normalize([x, y, z, w]: Quat): Quat {
  const n = Math.hypot(x, y, z, w)
  return n > 0 ? [x / n, y / n, z / n, w / n] : [0, 0, 0, 1]
}

/** Góc đầu cho avatar VRM 1.0, không soi gương (mục 4.3 của CLAUDE.md). */
export function headFromQuat(q: Quat, q0: Quat): Quat {
  const [x, y, z, w] = multiply(conjugate(normalize(q)), normalize(q0))
  // Khác mục 4.3 ở dấu x, y: đo trên mặt thật (góc so với vị trí mũi) thấy ngẩng/cúi và trái/phải bị ngược.
  return [y, -x, z, w]
}

/** Phép ngược của headFromQuat, dùng cho tracker giả. */
export function quatFromHead(head: Quat, q0: Quat): Quat {
  const [x, y, z, w] = head
  return multiply(normalize(q0), conjugate([-y, x, z, w]))
}

/** dx sang phải khung hình, dy lên trên. */
export function offsetFrom(t: Vec3, t0: Vec3): [number, number] {
  return [-(t[1] - t0[1]), t[0] - t0[0]]
}

/** Trung bình các quaternion gần nhau. */
export function averageQuat(quats: Quat[]): Quat {
  const sum: Quat = [0, 0, 0, 0]
  const first = quats[0]
  if (!first) return [0, 0, 0, 1]
  for (const q of quats) {
    const dot = q[0] * first[0] + q[1] * first[1] + q[2] * first[2] + q[3] * first[3]
    const sign = dot < 0 ? -1 : 1
    for (let i = 0; i < 4; i++) sum[i] = sum[i]! + sign * q[i]!
  }
  return normalize(sum)
}
