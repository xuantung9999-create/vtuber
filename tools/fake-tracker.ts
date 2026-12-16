/**
 * Gửi gói tin giả tới server, thay cho webcam.
 *   npm run fake                    chạy kịch bản lặp lại
 *   npm run fake -- --pose yawLeft  giữ nguyên một tư thế (để chụp màn hình)
 * "Trái/phải" là của người điều khiển.
 */
import { createSocket } from 'node:dgram'
import { quatFromAngles, type Angles } from '../src/shared/motion'
import { quatFromHead } from '../src/shared/transform'
import type { Quat, Vec3 } from '../src/shared/types'
import { encodeFace } from './encode'

const Q0: Quat = [0.599, 0.777, 0.049, -0.188]
const T0: Vec3 = [1, 1, 8]

type Pose = Angles & { eyeOpenLeft: number; eyeOpenRight: number; mouthOpen: number }

const REST: Pose = { yaw: 0, pitch: 0, roll: 0, eyeOpenLeft: 1, eyeOpenRight: 1, mouthOpen: 0 }

// Góc không soi gương: yaw dương = quay sang trái mình, pitch âm = ngẩng lên,
// roll âm = nghiêng về vai trái.
const POSES: Record<string, Pose> = {
  rest: REST,
  yawLeft: { ...REST, yaw: 25 },
  yawRight: { ...REST, yaw: -25 },
  pitchUp: { ...REST, pitch: -18 },
  pitchDown: { ...REST, pitch: 18 },
  tiltLeft: { ...REST, roll: -20 },
  tiltRight: { ...REST, roll: 20 },
  blinkLeft: { ...REST, eyeOpenLeft: 0 },
  blinkRight: { ...REST, eyeOpenRight: 0 },
  mouthOpen: { ...REST, mouthOpen: 1 },
}

const socket = createSocket('udp4')

function sendPose(p: Pose) {
  const q = quatFromHead(quatFromAngles(p), Q0)
  socket.send(encodeFace({ ...p, q, t: T0 }), 11573, '127.0.0.1')
}

const flag = process.argv.indexOf('--pose')
const held = flag >= 0 ? process.argv[flag + 1] : undefined
if (flag >= 0 && !(held && held in POSES)) {
  console.error(`Tư thế có sẵn: ${Object.keys(POSES).join(', ')}`)
  process.exit(1)
}

// Kịch bản: mỗi tư thế 1 giây, xen kẽ tư thế nghỉ, rồi ngừng gửi 3 giây.
const script: (Pose | null)[] = Object.values(POSES).flatMap((p) => [p, REST])
script.push(null, null, null)
const STEP_MS = 1000

const started = Date.now()
setInterval(() => {
  if (held) return sendPose(POSES[held]!)
  const pose = script[Math.floor((Date.now() - started) / STEP_MS) % script.length]
  if (pose) sendPose(pose)
}, 1000 / 30)

console.log(held ? `Giữ tư thế ${held}. Ctrl+C để dừng.` : 'Đang chạy kịch bản. Ctrl+C để dừng.')
