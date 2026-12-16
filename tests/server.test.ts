import { describe, expect, it } from 'vitest'
import { allowedRequest } from '../src/server/security'
import { DEFAULT_CONFIG, mergeConfig } from '../src/shared/config'

describe('Host và Origin', () => {
  it('chỉ nhận 127.0.0.1:8787 và localhost:8787', () => {
    expect(allowedRequest('127.0.0.1:8787', undefined, false)).toBe(true)
    expect(allowedRequest('localhost:8787', 'http://localhost:8787', true)).toBe(true)
    expect(allowedRequest('evil.example:8787', undefined, false)).toBe(false)
    expect(allowedRequest('127.0.0.1:8787', 'http://evil.example', false)).toBe(false)
    expect(allowedRequest('127.0.0.1:8787', 'null', true)).toBe(false)
    expect(allowedRequest(undefined, undefined, false)).toBe(false)
  })

  it('WebSocket bắt buộc có Origin', () => {
    expect(allowedRequest('127.0.0.1:8787', undefined, true)).toBe(false)
  })
})

describe('mergeConfig', () => {
  it('kẹp số vào khoảng, bỏ giá trị lạ và đường dẫn', () => {
    const c = mergeConfig(DEFAULT_CONFIG, { headGain: 99, eyeOpen: 'x', model: '../secret.vrm', foo: 1 })
    expect(c.headGain).toBe(2)
    expect(c.eyeOpen).toBe(DEFAULT_CONFIG.eyeOpen)
    expect(c.model).toBe(DEFAULT_CONFIG.model)
    expect(c).not.toHaveProperty('foo')
  })
})
