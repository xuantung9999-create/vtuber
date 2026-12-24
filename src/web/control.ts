import { RANGES } from '../shared/config'
import type { Config, ServerStatus } from '../shared/types'
import { createAvatar } from './avatar'
import { connect } from './net'

const LABELS: Record<keyof typeof RANGES, string> = {
  headGain: 'Độ nhạy đầu',
  mouthGain: 'Độ nhạy miệng',
  moveGain: 'Độ nhạy di chuyển',
  eyeClosed: 'Ngưỡng nhắm mắt',
  eyeOpen: 'Ngưỡng mở mắt',
  headSpeed: 'Tốc độ bám đầu',
  faceSpeed: 'Tốc độ mắt, miệng',
  armAngle: 'Góc hạ tay',
  timeoutMs: 'Chờ mất mặt (ms)',
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const statusLine = $('status')
const model = $<HTMLSelectElement>('model')
const mirror = $<HTMLInputElement>('mirror')
const body = $<HTMLInputElement>('body')
const legs = $<HTMLInputElement>('legs')

const avatar = createAvatar($<HTMLCanvasElement>('avatar'), window.devicePixelRatio, (text) => {
  $('notice').textContent = text
})

const sliders = new Map<keyof typeof RANGES, { input: HTMLInputElement; value: HTMLSpanElement }>()
for (const key of Object.keys(LABELS) as (keyof typeof RANGES)[]) {
  const label = document.createElement('label')
  const input = document.createElement('input')
  const value = document.createElement('span')
  const [min, max] = RANGES[key]
  Object.assign(input, { type: 'range', min: String(min), max: String(max), step: String(max > 100 ? 50 : max > 5 ? 1 : 0.05) })
  input.addEventListener('input', () => send({ type: 'setConfig', patch: { [key]: Number(input.value) } }))
  label.append(LABELS[key], input, value)
  $('sliders').append(label)
  sliders.set(key, { input, value })
}

function showConfig(config: Config) {
  for (const [key, { input, value }] of sliders) {
    input.value = String(config[key])
    value.textContent = String(config[key])
  }
  mirror.checked = config.mirror
  body.checked = config.body
  legs.checked = config.legs
  model.value = config.model
  model.dataset.current = config.model
}

function showStatus(status: ServerStatus) {
  statusLine.textContent = status.tracking
    ? `Đang bám mặt · ${status.packetsPerSec} gói/giây${status.calibrated ? '' : ' · CHƯA hiệu chỉnh'}`
    : 'Không thấy mặt (tracker tắt hoặc mặt ngoài khung hình)'
  if (status.body) statusLine.textContent += ' · thấy vai'
  if (legs.checked) statusLine.textContent += status.legs ? ' · thấy chân' : ' · CHƯA thấy chân (lùi ra xa webcam)'
  if (model.options.length !== status.models.length) {
    model.replaceChildren(...status.models.map((name) => new Option(name, name)))
    model.value = model.dataset.current ?? ''
  }
}

const send = connect({
  open: () => avatar.reset(),
  close: () => {
    statusLine.textContent = 'Mất kết nối server, đang nối lại…'
  },
  message: (m) => {
    if (m.type === 'config') {
      avatar.setConfig(m.config)
      showConfig(m.config)
    }
    if (m.type === 'status') showStatus(m.status)
    if (m.type === 'state') {
      avatar.setState(m.state)
      $<HTMLMeterElement>('eyeLeft').value = m.state.eyeOpenLeft
      $<HTMLMeterElement>('eyeRight').value = m.state.eyeOpenRight
      $<HTMLMeterElement>('mouth').value = m.state.mouthOpen
    }
  },
})

model.addEventListener('change', () => send({ type: 'setConfig', patch: { model: model.value } }))
mirror.addEventListener('change', () => send({ type: 'setConfig', patch: { mirror: mirror.checked } }))
body.addEventListener('change', () => send({ type: 'setConfig', patch: { body: body.checked } }))
legs.addEventListener('change', () => send({ type: 'setConfig', patch: { legs: legs.checked } }))
$('calibrate').addEventListener('click', () => send({ type: 'calibrate' }))
