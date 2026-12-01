import { Geometry, Mesh, Program, Texture, Transform, Triangle } from 'ogl'
import { lerp } from '../../utils'
import devPointFragmentShader from './shaders/dev/dev-points.frag'
import devPointVertexShader from './shaders/dev/dev-points.vert'
import { CompressedMediaGridArrayTexture } from './utils/compressed-media-grid-array-texture'
import { copyRenderTargetToCanvas } from './utils/copy-render-target-to-canvas'
import { NoDepthMultiRenderTarget } from './utils/no-depth-multi-render-target'
import { readPixelsAsync } from './utils/read-pixels-async'
import { setShaderDefines } from './utils/shader-defines'
import { VirtualMediaGridArrayTexture } from './utils/virtual-media-grid-array-texture'

export default class BaseScene {
  mainRenderTargets = null
  postRenderTargets = null
  activeMainRenderTarget = null
  activePostRenderTarget = null

  constructor(app) {
    this.init(app)
  }

  init(app) {
    this.initProperties(app)
    this.initCustom()
    this.initMedia()
    this.initMeshes()
  }

  initProperties(app) {
    this.app = app
    this.store = app.store
    this.ticker = this.store.get('ticker')
    this.globalConfig = this.store.get('config')
    this.appConfig = this.app.config
    this.config = this.appConfig.scene
    this.gl = this.app.renderer.gl
    this.loader = this.store.get('loader')
    this.cells = this.app.cells
    this.pointer = this.store.get('sharedPointer')
    this.sharedData = this.store.get('sharedData')
    this.numCells = this.cells.length
    this.dimensions = this.app.dimensions
    this.camera = this.app.controls?.camera
    this.instance = new Transform()
    this.refreshResolutionUniform(this.dimensions)
  }

  initCustom() {}

  initMeshes() {
    this.initMain()
    this.initPost()
    this.initDev()
  }

  update() {
    this.beforeUpdate()

    this.updateMedia()
    this.updateMain()
    this.updatePost()
    this.updateDev()

    this.afterUpdate()
  }

  beforeUpdate() {
    if (this.mainBaseUniforms) {
      const { rows, cols, cellWidth, cellHeight } = this.globalConfig.lattice

      this.mainBaseUniforms.iLatticeCols.value = cols
      this.mainBaseUniforms.iLatticeRows.value = rows
      this.mainBaseUniforms.fLatticeCellWidth.value = cellWidth
      this.mainBaseUniforms.fLatticeCellHeight.value = cellHeight
    }

    if (this.baseUniforms) {
      if (this.cells.focused)
        this.baseUniforms.iFocusedIndex.value = this.cells.focused.index

      this.baseUniforms.iTime.value = this.ticker.elapsed / 1000
      this.baseUniforms.fPointer.value = this.getPointer()
      this.updateCenterForceUniforms()
    }

    this.beforeUpdateCustom()
  }
  afterUpdate() {
    this.afterUpdateCustom()
  }

  beforeUpdateCustom() {}
  afterUpdateCustom() {}

  resize(dimensions = this.dimensions) {
    this.refreshResolutionUniform(dimensions)
    this.resizeMain()
    this.resizePost()
    this.resizeDev()
    this.refreshCustom()
  }

  initMain() {
    if (!this.config.main?.enabled) return

    this.mainProgram = this.initProgram(
      this.config.main,
      this.initMainUniforms(),
    )

    this.mainMesh = new Mesh(this.gl, {
      geometry: this.initGeometry(this.config.main),
      program: this.mainProgram,
    })

    if (!this.mainRenderTargets && !this.config.post?.enabled)
      this.mainMesh.setParent(this.instance)
  }

  initPost() {
    if (!this.config.post?.enabled) return

    this.postProgram = this.initProgram(
      this.config.post,
      this.initPostUniforms(),
    )

    this.postMesh = new Mesh(this.gl, {
      geometry: this.initGeometry(this.config.post),
      program: this.postProgram,
    })

    if (!this.postRenderTargets) this.postMesh.setParent(this.instance)
  }

  initDev() {
    if (!this.config.dev?.enabled) return

    if (!this.devPointsMesh) {
      this.devPointsGeometry = new Geometry(this.gl, {
        position: {
          size: 2,
          data: this.store.get('sharedCellCoords'),
        },
      })

      this.devPointsProgram = new Program(this.gl, {
        vertex: devPointVertexShader,
        fragment: devPointFragmentShader,
        uniforms: {
          iResolution: { value: this.resolutionUniform },
        },
        transparent: true,
      })

      this.devPointsMesh = new Mesh(this.gl, {
        geometry: this.devPointsGeometry,
        program: this.devPointsProgram,
        mode: this.gl.POINTS,
      })
    }

    if (!this.mainRenderTargets || this.config.post?.enabled)
      this.devPointsMesh.setParent(this.instance)
  }

  stopDev() {
    if (!this.devPointsMesh) return
    this.devPointsMesh.setParent(null)
  }

  resizeMain() {
    if (!this.config.main?.enabled) return

    this.mainProgram.uniforms.iResolution.value = this.resolutionUniform

    if (this.baseUniforms) {
      // todo hacky solution
      setTimeout(() => this.resetCenterForceUniforms(), 100)
    }

    this.mainRenderTargets?.forEach((target) =>
      target.setSize(this.app.canvas.width, this.app.canvas.height),
    )
  }

  resizePost() {
    if (!this.config.post?.enabled) return

    this.postProgram.uniforms.iResolution.value = this.resolutionUniform
    this.postRenderTargets?.forEach((target) =>
      target.setSize(this.app.canvas.width, this.app.canvas.height),
    )
  }

  resizeDev() {
    if (this.devPointsProgram) {
      this.devPointsProgram.uniforms.iResolution.value = this.resolutionUniform
    }
  }

  updateMain() {
    if (!this.config.main?.enabled) return

    if (this.activeMainRenderTarget) {
      this.app.renderer.instance.render({
        scene: this.mainMesh,
        camera: this.camera,
        target: this.activeMainRenderTarget,
      })

      if (!this.mainMesh.parent && !this.config.post?.enabled) {
        copyRenderTargetToCanvas(
          this.gl,
          this.activeMainRenderTarget,
          this.app.canvas,
        )
      }
    }
  }

  updatePost() {
    if (!this.config.post?.enabled) return

    if (this.activePostRenderTarget) {
      this.app.renderer.instance.render({
        scene: this.postMesh,
        camera: this.camera,
        target: this.activePostRenderTarget,
      })

      if (!this.postMesh.parent) {
        copyRenderTargetToCanvas(
          this.gl,
          this.activePostRenderTarget,
          this.app.canvas,
        )
      }
    }
  }

  updateDev() {
    if (!this.config.dev?.enabled) return
    this.devPointsGeometry.attributes.position.needsUpdate = true

    if (this.activeMainRenderTarget && !this.config.post?.enabled) {
      this.app.renderer.instance.render({
        scene: this.devPointsMesh,
        camera: this.camera,
        target: this.activeMainRenderTarget,
        clear: false,
      })
    }
  }

  refreshCustom() {}

  initGeometry(config) {
    return new Triangle(this.gl, {
      depth: config.depth,
    })
  }

  initProgram(config, uniforms) {
    let fragment = config.fragmentShader
    if (config.defines) fragment = setShaderDefines(fragment, config.defines)
    return new Program(this.gl, {
      vertex: config.vertexShader,
      fragment,
      uniforms,
    })
  }

  initRenderTargets(count = 1, options = {}) {
    return [...Array(count)].map(
      () => new NoDepthMultiRenderTarget(this.gl, options),
    )
  }

  refreshResolutionUniform(dimensions = this.dimensions) {
    this.resolutionUniform = [
      dimensions.width,
      dimensions.height,
      this.appConfig.renderer?.pixelRatio ?? dimensions.pixelRatio,
    ]
  }

  getCompressedMediaVersions() {
    const compressedMediaVersions = this.globalConfig.media.versions.filter(
      ({ type }) => !type || type === 'compressed-grid',
    )
    compressedMediaVersions.length = 3 // todo hard limit
    return compressedMediaVersions
  }

  getUnCompressedMediaVersions() {
    const uncompressedMediaVersions = this.globalConfig.media.versions.filter(
      ({ type }) => type && type !== 'compressed-grid',
    )
    uncompressedMediaVersions.length = 1 // todo hard limit
    return uncompressedMediaVersions
  }

  initMedia() {
    if (!this.globalConfig.media?.enabled) {
      const emptyTex = new Texture(this.gl, {})
      this.compressedMediaGridTextures = this.getCompressedMediaVersions().map(
        () => emptyTex,
      )
      this.virtualMediaGridTextures = this.globalConfig.media.versions
        .filter(({ type }) => type && type !== 'compressed-grid')
        .map(() => emptyTex)

      return
    }

    const compressedSupported =
      this.globalConfig.media.compressedFormatsSupported !== false

    // All 3 compression tiers share identical atlas data (low/dds/0..46.dds).
    // Alias v1/v2 to primaryTexture (v0) so the browser never wastes 184MB re-downloading
    // duplicate mid/high DDS atlases and finishes streaming all 47 layers 3x faster.
    // On mobile (compressedSupported === false), low/jpg atlases are 1080x1080 to reduce
    // download size and RGBA8 GPU memory by ~3.4x.
    let primaryTexture = null
    this.compressedMediaGridTextures = this.getCompressedMediaVersions().map(
      (mediaVersion, index) => {
        if (!mediaVersion || index > 0) {
          return primaryTexture
        }
        const width = compressedSupported ? mediaVersion.width : 1080
        const height = compressedSupported ? mediaVersion.height : 1080
        const { layers } = mediaVersion
        const tex = new CompressedMediaGridArrayTexture(this.gl, {
          width,
          height,
          length: layers,
          compressionFormat: this.globalConfig.media.compressionFormat,
        })
        if (!primaryTexture) primaryTexture = tex
        return tex
      },
    )

    // Virtual uncompressed single texture is unused when compressed/grid v0 is present;
    // avoid allocating ~737MB of dead GPU RGBA8 storage.
    this.virtualMediaGridTextures = primaryTexture
      ? []
      : this.getUnCompressedMediaVersions().map((mediaVersion) => {
          const { width, height, layers } = mediaVersion
          return new VirtualMediaGridArrayTexture(this.gl, {
            width,
            height,
            length: layers,
            mediaVersion,
          })
        })

    this.loader.addEventListener(
      'mediaLayerLoaded',
      ({ data: { versionIndex, layerIndex, bytes, type } }) => {
        if (!type || type === 'compressed-grid') {
          const tex = this.compressedMediaGridTextures[versionIndex]
          if (tex) {
            tex.prepareLayerUpdate?.(layerIndex, bytes)
          }
        } else {
          const tex = this.virtualMediaGridTextures[0]
          if (tex) {
            tex.prepareLayerUpdate?.(layerIndex, bytes)
          }
        }
      },
    )

    switch (this.globalConfig.media.preload) {
      case 'v0':
        this.loader.preloadAllMediaLayersVersion0()
        break
      case 'first':
        this.loader.preloadFirstMediaLayerAllGridVersions()
        break
      default:
        // preload: false — if compressed formats aren't supported, still need
        // to unblock the reveal gate and kick off a burst-load of first images
        if (this.globalConfig.media.compressedFormatsSupported === false) {
          this.loader._preloadFirstUncompressedLayer()
        } else {
          // Desktop with preload:false — dispatch preloaded immediately
          this.loader.dispatchPreloaded()
        }
        break
    }
  }

  updateMedia() {
    if (!this.globalConfig.media?.enabled) return
    const updatedCompressed = new Set()
    this.compressedMediaGridTextures?.forEach((tex, i) => {
      if (
        tex &&
        !updatedCompressed.has(tex) &&
        (tex.needsUpdate || tex.pendingLayerUpdates?.length > 0)
      ) {
        updatedCompressed.add(tex)
        tex.update?.(i)
      }
    })
    const primaryMask = this.compressedMediaGridTextures?.[0]?.uploadedLayerMask
    if (primaryMask && this.baseUniforms?.iLoadedLayersMask) {
      const curMask = this.baseUniforms.iLoadedLayersMask.value
      if (curMask[0] !== primaryMask[0] || curMask[1] !== primaryMask[1]) {
        this.baseUniforms.iLoadedLayersMask.value = [
          primaryMask[0],
          primaryMask[1],
        ]
      }
    }
    this.virtualMediaGridTextures?.forEach((tex, i) => {
      if (tex && (tex.needsUpdate || tex.pendingLayerUpdates?.length > 0)) {
        tex.update?.(i + 3)
      }
    })
  }

  initBaseMediaUniforms() {
    const compressedMediaVersions = this.getCompressedMediaVersions()
    const uncompressedMediaVersions = this.getUnCompressedMediaVersions()
    const compressedSupported =
      this.globalConfig.media?.compressedFormatsSupported !== false

    const fallbackTexture =
      this.compressedMediaGridTextures[0] ??
      this.virtualMediaGridTextures[0] ??
      new Texture(this.gl, {})

    return {
      bMediaEnabled: { value: this.globalConfig.media?.enabled ?? false },
      uMediaV0Texture: {
        value: this.compressedMediaGridTextures[0] ?? fallbackTexture,
      },
      uMediaV1Texture: {
        value: !compressedSupported
          ? (this.compressedMediaGridTextures[0] ?? fallbackTexture)
          : (this.compressedMediaGridTextures[1] ??
            this.compressedMediaGridTextures[0] ??
            fallbackTexture),
      },
      uMediaV2Texture: {
        value: !compressedSupported
          ? (this.compressedMediaGridTextures[0] ?? fallbackTexture)
          : (this.compressedMediaGridTextures[2] ??
            this.compressedMediaGridTextures[0] ??
            fallbackTexture),
      },
      uMediaV3Texture: {
        value: this.compressedMediaGridTextures[0] ?? fallbackTexture,
      },
      iLoadedLayersMask: {
        value: this.compressedMediaGridTextures[0]?.uploadedLayerMask
          ? [...this.compressedMediaGridTextures[0].uploadedLayerMask]
          : [0, 0],
      },
      iStdMediaVersionNumCols: {
        value: !compressedSupported
          ? [18, 18, 18]
          : (compressedMediaVersions?.map((v) => v?.cols ?? 0) ?? [0, 0, 0]),
      },
      iStdMediaVersionNumRows: {
        value: !compressedSupported
          ? [12, 12, 12]
          : (compressedMediaVersions?.map((v) => v?.rows ?? 0) ?? [0, 0, 0]),
      },
      iStdMediaVersionNumLayers: {
        value:
          compressedMediaVersions?.map((v) => v?.layers ?? 0) ?? [0, 0, 0],
      },
      iVirtMediaVersionNumCols: {
        value: uncompressedMediaVersions[0]?.virtualCols ?? 18,
      },
      iVirtMediaVersionNumRows: {
        value: uncompressedMediaVersions[0]?.virtualRows ?? 12,
      },
      iVirtMediaVersionNumLayers: {
        value: uncompressedMediaVersions[0]?.virtualLayers ?? 1,
      },
    }
  }

  getPointer() {
    return [
      this.pointer?.x ?? this.cells?.focused?.x ?? 0,
      this.pointer?.y ?? this.cells?.focused?.y ?? 0,
    ]
  }

  getCenterForce() {
    return [
      !Number.isNaN(this.sharedData?.centerForceX) &&
      this.sharedData?.centerForceX
        ? this.sharedData.centerForceX
        : this.dimensions.width / 2,
      !Number.isNaN(this.sharedData?.centerForceY) &&
      this.sharedData?.centerForceY
        ? this.sharedData.centerForceY
        : this.dimensions.height / 2,
    ]
  }

  getCenterForceStrengthMod() {
    return this.sharedData?.centerForceStrengthMod ?? 0
  }

  initCenterForceUniforms() {
    const centerForce = this.getCenterForce()
    const centerForceStrengthMod = this.getCenterForceStrengthMod()
    return {
      fCenterForce: { value: centerForce },
      fCenterForceStrengthMod: {
        value: centerForceStrengthMod,
      },
      fCenterForce2: { value: centerForce },
      fCenterForceStrengthMod2: {
        value: centerForceStrengthMod,
      },
      fCenterForce3: { value: centerForce },
      fCenterForceStrengthMod3: {
        value: centerForceStrengthMod,
      },
    }
  }

  updateCenterForceUniforms() {
    const centerForce = this.getCenterForce()
    const centerForceStrengthMod = this.getCenterForceStrengthMod()

    this.baseUniforms.fCenterForce.value = centerForce
    this.baseUniforms.fCenterForceStrengthMod.value = centerForceStrengthMod

    this.baseUniforms.fCenterForce2.value = [
      lerp(this.baseUniforms.fCenterForce2.value[0], centerForce[0], 0.125),
      lerp(this.baseUniforms.fCenterForce2.value[1], centerForce[1], 0.125),
    ]
    this.baseUniforms.fCenterForceStrengthMod2.value = lerp(
      this.baseUniforms.fCenterForceStrengthMod2.value,
      centerForceStrengthMod,
      0.125,
    )

    this.baseUniforms.fCenterForce3.value = [
      lerp(this.baseUniforms.fCenterForce3.value[0], centerForce[0], 0.075),
      lerp(this.baseUniforms.fCenterForce3.value[1], centerForce[1], 0.075),
    ]
    this.baseUniforms.fCenterForceStrengthMod3.value = lerp(
      this.baseUniforms.fCenterForceStrengthMod3.value,
      centerForceStrengthMod,
      0.075,
    )
  }

  resetCenterForceUniforms() {
    const centerForce = this.getCenterForce()
    const centerForceStrengthMod = this.getCenterForceStrengthMod()

    this.baseUniforms.fCenterForce.value = centerForce
    this.baseUniforms.fCenterForceStrengthMod.value = centerForceStrengthMod
    this.baseUniforms.fCenterForce2.value = centerForce
    this.baseUniforms.fCenterForceStrengthMod2.value = centerForceStrengthMod
    this.baseUniforms.fCenterForce3.value = centerForce
    this.baseUniforms.fCenterForceStrengthMod3.value = centerForceStrengthMod
  }

  initBaseUniforms() {
    if (!this.baseUniforms) {
      this.baseUniforms = {
        ...this.initBaseMediaUniforms(),
        iResolution: {
          value: this.resolutionUniform,
        },
        iFocusedIndex: { value: this.cells?.focused?.index ?? -1 },
        iNumCells: {
          value: this.cells.length,
        },
        iTime: { value: 0 },
        fPointer: { value: this.getPointer() },
        ...this.initCenterForceUniforms(),
      }
    }

    return this.baseUniforms
  }

  getConfigUniforms(config) {
    const uniforms = config.uniforms ?? {}
    Object.entries(uniforms).forEach(([k, v]) => {
      if (k.startsWith('iChannel')) {
        uniforms[k] = {
          value: new Texture(this.gl, {
            width: v.width,
            height: v.height,
            wrapS: this.gl.MIRRORED_REPEAT,
            wrapT: this.gl.MIRRORED_REPEAT,
          }),
        }
        const u = uniforms[k]
        this.loader.load(v.src, (image) => {
          u.value.image = image
        })
      }
    })

    // return kVsToUniforms(config.uniforms)
    return uniforms
  }

  initConfigUniforms() {
    if (!this.configUniforms)
      this.configUniforms = this.getConfigUniforms(this.config)

    return this.configUniforms
  }

  initMainBaseUniforms() {
    const { cellWidth, cellHeight, rows, cols } = this.globalConfig.lattice

    this.mainBaseUniforms = {
      fLatticeCellWidth: { value: cellWidth },
      fLatticeCellHeight: { value: cellHeight },
      iLatticeCols: { value: cols },
      iLatticeRows: { value: rows },
      iForcedMaxNeighborLevel: { value: 0 },
      fBorderRoundnessMod: { value: 1 },
      fBorderSmoothnessMod: { value: 1 },
      fBorderThicknessMod: { value: 1 },
      fBaseColor: { value: [0, 0, 0] },
      bDrawEdges: { value: !this.config.post?.enabled },
      bVoroEdgeBufferOutput: { value: this.config.post?.enabled },
    }
    return {
      ...this.initBaseUniforms(),
      ...this.mainBaseUniforms,
    }
  }

  initMainCustomUniforms() {
    return {}
  }

  initMainConfigUniforms() {
    return {
      ...this.initConfigUniforms(),
      ...this.getConfigUniforms(this.config.main),
    }
  }

  initMainUniforms() {
    this.mainUniforms = {
      ...this.initMainBaseUniforms(),
      ...this.initMainCustomUniforms(),
      ...this.initMainConfigUniforms(),
    }
    return this.mainUniforms
  }

  initPostBaseUniforms() {
    return this.initBaseUniforms()
  }

  initPostCustomUniforms() {
    return {}
  }

  initPostConfigUniforms() {
    return {
      ...this.initConfigUniforms(),
      ...this.getConfigUniforms(this.config.post),
    }
  }

  initPostUniforms() {
    return {
      ...this.initPostBaseUniforms(),
      ...this.initPostCustomUniforms(),
      ...this.initPostConfigUniforms(),
    }
  }

  initCellCoordsTexture() {
    this.cellCoordsTexture = new Texture(this.gl, {
      width: this.store.get('sharedCellCoordsTextureWidth'),
      height: this.store.get('sharedCellCoordsTextureHeight'),
      image: this.store.get('sharedCellCoords'),
      format: this.gl.RG,
      internalFormat: this.gl.RG32F,
      type: this.gl.FLOAT,
      wrapS: this.gl.CLAMP_TO_EDGE,
      wrapT: this.gl.CLAMP_TO_EDGE,
      minFilter: this.gl.NEAREST,
      magFilter: this.gl.NEAREST,
      generateMipmaps: false,
      flipY: false,
    })
  }

  getPositionRenderTarget() {
    return this.mainRenderTargets?.[0]
  }

  getPositionRenderTargetColorTexture(rt) {
    return rt.voroIndexBuffer?.index ?? 0
  }

  async getPositionCellIndices(position) {
    const rt = this.getPositionRenderTarget()
    if (!rt) return

    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, rt.buffer)

    if (rt.textures.length > 1) {
      this.gl.readBuffer(
        this.gl.COLOR_ATTACHMENT0 +
          this.getPositionRenderTargetColorTexture(rt),
      )
    }
    const px = Math.min(
      Math.max(Math.floor(position.x * (rt.width / this.dimensions.width)), 0),
      Math.max(rt.width - 1, 0),
    )
    const py = Math.min(
      Math.max(
        Math.floor(
          rt.height - position.y * (rt.height / this.dimensions.height),
        ),
        0,
      ),
      Math.max(rt.height - 1, 0),
    )
    const data = new Uint32Array(4) // Float32Array texture with normalized bit-packed cell indices
    await readPixelsAsync(
      this.gl,
      px,
      py,
      1,
      1,
      data,
      this.gl.RGBA,
      this.gl.FLOAT,
    )

    const decodeIndex = (raw) => (!raw ? -1 : (raw & 0x007fffff) - 1)
    const index = decodeIndex(data[0])
    const index2 = decodeIndex(data[1])
    const index3 = decodeIndex(data[2])
    const index4 = decodeIndex(data[3])
    if (index >= 0) {
      return [index, index2, index3, index4]
    }
  }

  dispose() {}
}
