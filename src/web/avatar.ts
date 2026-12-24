import { VRMLoaderPlugin, VRMUtils, type VRM, type VRMHumanBoneName } from '@pixiv/three-vrm'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { DEFAULT_CONFIG } from '../shared/config'
import type { Config, FaceState } from '../shared/types'
import { createAnimator } from './animator'
import { toAvatarPose, type AvatarPose } from './pose'

const FOV = 20

/** Phần điều khiển avatar dùng chung cho `/` và `/control`. */
export function createAvatar(canvas: HTMLCanvasElement, pixelRatio: number, onNotice: (text: string) => void) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true })
  renderer.setClearColor(0x000000, 0)
  renderer.setPixelRatio(pixelRatio)

  const scene = new THREE.Scene()
  const light = new THREE.DirectionalLight(0xffffff, Math.PI)
  light.position.set(1, 1, 1)
  scene.add(light)

  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 20)
  const loader = new GLTFLoader()
  loader.register((parser) => new VRMLoaderPlugin(parser))

  let config: Config = DEFAULT_CONFIG
  let face: FaceState | null = null
  let vrm: VRM | null = null
  let loadedModel = ''
  let headHeight = 0 // của tư thế gốc, mét
  let soles: { node: THREE.Object3D; rest: number }[] = [] // bàn chân, mũi chân và độ cao gốc
  const animate = createAnimator()

  async function load(model: string) {
    loadedModel = model
    try {
      const gltf = await loader.loadAsync(`/models/${encodeURIComponent(model)}`)
      if (model !== loadedModel) return
      const next = gltf.userData.vrm as VRM
      VRMUtils.removeUnnecessaryVertices(gltf.scene)
      VRMUtils.combineSkeletons(gltf.scene)
      gltf.scene.traverse((object) => {
        if ((object as THREE.SkinnedMesh).isSkinnedMesh) object.frustumCulled = false
      })
      if (next.meta.metaVersion === '0') VRMUtils.rotateVRM0(next)
      if (vrm) {
        scene.remove(vrm.scene)
        VRMUtils.deepDispose(vrm.scene)
      }
      vrm = next
      scene.add(vrm.scene)
      measure(vrm)
      frame()
      const has = (name: string) => !!next.expressionManager?.getExpression(name)
      const missing = [
        !has('aa') && 'aa (miệng)',
        !(has('blinkLeft') && has('blinkRight')) && !has('blink') && 'blink (mắt)',
      ].filter(Boolean)
      onNotice(missing.length ? `Model thiếu expression: ${missing.join(', ')}` : '')
    } catch (error) {
      console.error(error)
      onNotice(`Không tải được model ${model}`)
      loadedModel = ''
    }
  }

  const heightOf = (node: THREE.Object3D) => node.getWorldPosition(new THREE.Vector3()).y

  /** Đo tư thế gốc ngay sau khi tải, trước khi xoay xương nào. */
  function measure(model: VRM) {
    model.scene.updateMatrixWorld(true)
    headHeight = heightOf(model.humanoid.getRawBoneNode('head')!)
    soles = (['leftFoot', 'rightFoot', 'leftToes', 'rightToes'] as const).flatMap((name) => {
      const node = model.humanoid.getNormalizedBoneNode(name)
      return node ? [{ node, rest: heightOf(node) }] : []
    })
  }

  /** Nửa thân trên, hoặc toàn thân khi bám chân. Tính từ độ cao thật của xương head. */
  function frame() {
    const height = headHeight * (config.legs ? 1.4 : 0.6)
    const centerY = config.legs ? headHeight * 0.6 : headHeight + height * 0.42 - height / 2
    const distance = height / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2))
    camera.position.set(0, centerY, distance)
    camera.lookAt(0, centerY, 0)
  }

  function apply(model: VRM, pose: AvatarPose) {
    for (const [name, q] of Object.entries(pose.bones)) {
      model.humanoid.getNormalizedBoneNode(name as VRMHumanBoneName)?.quaternion.set(...q)
    }
    if (config.legs) {
      // Hông không có vị trí thật, nên giữ bàn chân thấp nhất chạm sàn: ngồi xổm thì người hạ xuống.
      model.scene.position.set(pose.position[0], 0, 0)
      const lowest = Math.min(...soles.map(({ node, rest }) => heightOf(node) - rest))
      if (Number.isFinite(lowest)) model.scene.position.y = -lowest
    } else {
      model.scene.position.set(pose.position[0], pose.position[1], 0)
    }
    const expressions = model.expressionManager
    if (!expressions) return
    if (expressions.getExpression('blinkLeft') && expressions.getExpression('blinkRight')) {
      expressions.setValue('blinkLeft', pose.blinkLeft)
      expressions.setValue('blinkRight', pose.blinkRight)
    } else {
      expressions.setValue('blink', (pose.blinkLeft + pose.blinkRight) / 2)
    }
    expressions.setValue('aa', pose.aa)
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas
    if (!w || !h) return
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  new ResizeObserver(resize).observe(canvas)
  resize()

  const clock = new THREE.Timer()
  renderer.setAnimationLoop((now) => {
    clock.update(now)
    const delta = Math.min(clock.getDelta(), 0.1) // trang ẩn rồi hiện lại không làm tóc văng
    const motion = animate(delta, face, config)
    if (vrm) {
      apply(vrm, toAvatarPose(motion, {
        mirror: config.mirror,
        vrm0: vrm.meta.metaVersion === '0',
        moveGain: config.moveGain,
      }))
      vrm.update(delta)
    }
    renderer.render(scene, camera)
  })

  return {
    setConfig(next: Config) {
      const reframe = next.legs !== config.legs
      config = next
      if (reframe && vrm) frame()
      if (next.model !== loadedModel) void load(next.model)
    },
    setState(next: FaceState) {
      if (!face || next.seq > face.seq) face = next
    },
    /** Server khởi động lại thì seq đếm lại từ đầu. */
    reset() {
      face = null
    },
  }
}
