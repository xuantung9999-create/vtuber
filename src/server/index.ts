import { createSocket } from 'node:dgram'
import { createReadStream, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { dirname, extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { WebSocket, WebSocketServer } from 'ws'
import { parseBodyPacket, toBodyState } from '../shared/body'
import { DEFAULT_CONFIG, mergeConfig } from '../shared/config'
import { parsePacket, type RawFace } from '../shared/packet'
import { restState, toFaceState } from '../shared/state'
import { averageQuat } from '../shared/transform'
import type { BodyState, Calibration, ClientMessage, Config, FaceState, ServerMessage, Vec3 } from '../shared/types'
import { allowedRequest, PORT } from './security'

const UDP_PORT = 11573
const BODY_PORT = 11574
const HOST = '127.0.0.1'
const CALIBRATION_FRAMES = 15

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const webDir = join(root, 'dist', 'web')
const modelDir = join(root, 'public', 'models')
const configPath = resolve(root, process.env.VTUBER_CONFIG ?? 'config.json')

let config: Config = DEFAULT_CONFIG
if (existsSync(configPath)) {
  try {
    config = mergeConfig(DEFAULT_CONFIG, JSON.parse(readFileSync(configPath, 'utf8')))
  } catch (error) {
    console.warn(`Không đọc được ${configPath}, dùng cấu hình mặc định:`, error)
  }
}

let saveTimer: NodeJS.Timeout | undefined
function saveConfig() {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n'), 300)
}

// Chưa hiệu chỉnh lần nào thì lấy tạm khung đầu tiên làm tư thế nhìn thẳng.
let autoCalibration: Calibration | null = null
const recent: RawFace[] = []
let seq = 0
let state: FaceState = restState(seq)
let lastFaceAt = 0
let packetCount = 0
let packetsPerSec = 0
let body: BodyState | null = null
let lastBodyAt = 0

const models = () => (existsSync(modelDir) ? readdirSync(modelDir).filter((f) => f.toLowerCase().endsWith('.vrm')) : [])

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.vrm': 'model/gltf-binary',
}

function resolveFile(pathname: string): string | null {
  const route = pathname === '/' ? '/index.html' : pathname === '/control' ? '/control.html' : pathname
  const isModel = route.startsWith('/models/')
  const base = isModel ? modelDir : webDir
  const file = resolve(base, '.' + (isModel ? route.slice('/models'.length) : route))
  if (!file.startsWith(base + sep)) return null
  return existsSync(file) && statSync(file).isFile() ? file : null
}

const server = createServer((req, res) => {
  if (!allowedRequest(req.headers.host, req.headers.origin, false)) {
    res.writeHead(403).end()
    return
  }
  let file: string | null = null
  try {
    file = resolveFile(decodeURIComponent((req.url ?? '/').split('?')[0]!))
  } catch {
    // đường dẫn mã hóa sai
  }
  if (!file) {
    res.writeHead(404).end('Not found')
    return
  }
  res.writeHead(200, {
    'Content-Type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
    'Cache-Control': 'no-cache',
  })
  createReadStream(file).pipe(res)
})

const wss = new WebSocketServer({
  server,
  maxPayload: 4096,
  verifyClient: ({ req }: { req: import('node:http').IncomingMessage }) =>
    allowedRequest(req.headers.host, req.headers.origin, true),
})

function send(client: WebSocket, message: ServerMessage) {
  if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify(message))
}

function broadcast(message: ServerMessage) {
  for (const client of wss.clients) {
    // Client đang nghẽn thì bỏ trạng thái cũ, không xếp hàng.
    if (message.type === 'state' && client.bufferedAmount > 4096) continue
    send(client, message)
  }
}

const status = (): ServerMessage => ({
  type: 'status',
  status: {
    packetsPerSec,
    tracking: state.tracking,
    calibrated: config.calibration !== null,
    body: body !== null,
    legs: !!(body?.leftLeg || body?.rightLeg),
    models: models(),
  },
})

function calibrate() {
  const last = recent[recent.length - 1]
  if (!last || !state.tracking) return
  const t = [0, 1, 2].map((i) => recent.reduce((sum, f) => sum + f.t[i]!, 0) / recent.length) as Vec3
  config = { ...config, calibration: { q: averageQuat(recent.map((f) => f.q)), t } }
  saveConfig()
  broadcast({ type: 'config', config })
  broadcast(status())
}

wss.on('connection', (client) => {
  send(client, { type: 'config', config })
  send(client, status())
  send(client, { type: 'state', state })
  client.on('error', () => client.terminate())
  client.on('message', (data) => {
    let message: ClientMessage
    try {
      message = JSON.parse(String(data)) as ClientMessage
    } catch {
      return
    }
    if (message?.type === 'calibrate') calibrate()
    if (message?.type === 'setConfig') {
      // Hiệu chỉnh chỉ do server đặt.
      config = { ...mergeConfig(config, message.patch), calibration: config.calibration }
      saveConfig()
      broadcast({ type: 'config', config })
    }
  })
})

const udp = createSocket('udp4')
udp.on('message', (data) => {
  const face = parsePacket(data)[0]
  if (!face) return
  packetCount++
  lastFaceAt = performance.now()
  recent.push(face)
  if (recent.length > CALIBRATION_FRAMES) recent.shift()
  autoCalibration ??= { q: face.q, t: face.t }
  state = { ...toFaceState(face, config.calibration ?? autoCalibration, ++seq), body }
  broadcast({ type: 'state', state })
})

// Còn mặt thì thân đi kèm gói mặt; mất mặt thì gói thân tự đẩy trạng thái.
function setBody(next: BodyState | null) {
  body = next
  if (state.tracking) return
  state = { ...restState(++seq), body }
  broadcast({ type: 'state', state })
}

/** Bỏ phần tay hoặc chân mà người dùng đã tắt. */
function selectBody(next: BodyState | null): BodyState | null {
  if (!next || !(config.body || config.legs)) return null
  return {
    ...next,
    ...(config.body ? {} : { left: null, right: null }),
    ...(config.legs ? {} : { leftLeg: null, rightLeg: null }),
  }
}

const bodyUdp = createSocket('udp4')
bodyUdp.on('message', (data) => {
  const packet = parseBodyPacket(data)
  if (!packet) return
  lastBodyAt = performance.now()
  setBody(selectBody(toBodyState(packet)))
})

// Mất mặt thì tracker không gửi gì, nên phải tự phát hiện.
setInterval(() => {
  const now = performance.now()
  if (body && now - lastBodyAt >= config.timeoutMs) setBody(null)
  if (!state.tracking || now - lastFaceAt < config.timeoutMs) return
  recent.length = 0
  state = { ...restState(++seq), body }
  broadcast({ type: 'state', state })
  broadcast(status())
}, 50)

setInterval(() => {
  packetsPerSec = packetCount
  packetCount = 0
  broadcast(status())
}, 1000)

function fail(what: string) {
  return (error: Error) => {
    console.error(`${what}: ${error.message}`)
    process.exit(1)
  }
}
udp.on('error', fail(`Không mở được UDP ${UDP_PORT}`))
server.on('error', fail(`Không mở được cổng ${PORT}`))
wss.on('error', () => {})

bodyUdp.on('error', fail(`Không mở được UDP ${BODY_PORT}`))
udp.bind(UDP_PORT, HOST)
bodyUdp.bind(BODY_PORT, HOST)
server.listen(PORT, HOST, () => {
  console.log(`Avatar (cho OBS):  http://${HOST}:${PORT}/`)
  console.log(`Bảng điều khiển:   http://${HOST}:${PORT}/control`)
  if (!existsSync(join(webDir, 'index.html'))) console.warn('Chưa build web, chạy: npm run build')
})
