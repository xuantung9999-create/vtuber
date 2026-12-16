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

type Arm = 'down' | 'side' | 'up'
type Pose = Angles & { eyeOpenLeft: number; eyeOpenRight: number; mouthOpen: number; armLeft?: Arm; armRight?: Arm }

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
  armLeftSide: { ...REST, armLeft: 'side' },
  armRightSide: { ...REST, armRight: 'side' },
  armsUp: { ...REST, armLeft: 'up', armRight: 'up' },
}

const socket = createSocket('udp4')

// Khuỷu và cổ tay trong toạ độ ảnh: [ra ngoài, xuống dưới] so với vai.
const ARMS: Record<Arm, [number, number][]> = {
  down: [[0, 0.25], [0, 0.5]],
  side: [[0.25, 0], [0.5, 0]],
  up: [[0.2, -0.1], [0.2, -0.35]],
}

function sendBody(p: Pose) {
  const shoulder = (out: 1 | -1) => [0.9 + 0.2 * out, 0.6, 0, 1]
  const joint = (out: 1 | -1, arm: Arm, i: number) => {
    const [dx, dy] = ARMS[arm][i]!
    return [0.9 + 0.2 * out + dx * out, 0.6 + dy, 0, 1]
  }
  const left = p.armLeft ?? 'down'
  const right = p.armRight ?? 'down'
  const lm = [shoulder(1), shoulder(-1), joint(1, left, 0), joint(-1, right, 0), joint(1, left, 1), joint(-1, right, 1)]
  const w = lm.map(([x, y, z]) => [x! - 0.9, y! - 0.6, z!])
  socket.send(JSON.stringify({ lm, w }), 11574, '127.0.0.1')
}

function sendPose(p: Pose) {
  sendBody(p)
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
