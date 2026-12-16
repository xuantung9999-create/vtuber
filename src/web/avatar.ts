import { VRMLoaderPlugin, VRMUtils, type VRM } from '@pixiv/three-vrm'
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
      frame(vrm)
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

  /** Khung nửa thân trên, tính từ vị trí thật của xương head. */
  function frame(model: VRM) {
    model.scene.updateMatrixWorld(true)
    const head = model.humanoid.getRawBoneNode('head')!.getWorldPosition(new THREE.Vector3())
    const height = head.y * 0.6
    const centerY = head.y + height * 0.42 - height / 2
    const distance = height / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2))
    camera.position.set(0, centerY, distance)
    camera.lookAt(0, centerY, 0)
  }

  function apply(model: VRM, pose: AvatarPose) {
    for (const [name, q] of Object.entries(pose.bones)) {
      model.humanoid.getNormalizedBoneNode(name as keyof AvatarPose['bones'])?.quaternion.set(...q)
    }
    model.scene.position.set(pose.position[0], pose.position[1], 0)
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
        armAngle: config.armAngle,
        moveGain: config.moveGain,
      }))
      vrm.update(delta)
    }
    renderer.render(scene, camera)
  })

  return {
    setConfig(next: Config) {
      config = next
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
