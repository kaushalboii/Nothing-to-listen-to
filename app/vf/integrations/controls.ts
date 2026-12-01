import { mergeConfigs } from '√'
import { store } from '../../store'
import { VOROFORCE_MODE } from '../consts'
import type { VoroforceCell, VoroforceInstance } from '../types'
import { getCellFilm, resolveCatalogIndex } from '../utils'

export const handleControls = () => {
  const {
    setFilm,
    voroforce,
    filmBatches,
    configUniforms: {
      main: mainUniforms,
      transitioning: transitioningUniforms,
    },
  } = store.getState()

  if (!voroforce?.controls) return

  const { controls } = voroforce

  let filmRequestSeq = 0

  controls.listen('focused', (async ({ cell }: { cell: VoroforceCell }) => {
    if (store.getState().mode === VOROFORCE_MODE.select) return
    if (cell) {
      const seq = ++filmRequestSeq
      if (typeof cell.id === 'number' && voroforce.loader) {
        const mappedId = resolveCatalogIndex(cell.id, 10000)
        const layerIdx = Math.floor(mappedId / 216) % 47
        void voroforce.loader.loadMediaLayer(0, layerIdx)
      }
      const film = await getCellFilm(cell, filmBatches)
      if (
        seq === filmRequestSeq &&
        store.getState().mode !== VOROFORCE_MODE.select &&
        film
      ) {
        setFilm(film)
      }
    }
  }) as unknown as EventListener)

  controls.listen('selected', (async ({ cell }: { cell: VoroforceCell }) => {
    if (cell) {
      const seq = ++filmRequestSeq
      if (typeof cell.id === 'number' && voroforce.loader) {
        const mappedId = resolveCatalogIndex(cell.id, 10000)
        const layerIdx = Math.floor(mappedId / 216) % 47
        void voroforce.loader.loadMediaLayer(0, layerIdx)
      }
      const film = await getCellFilm(cell, filmBatches)
      if (seq === filmRequestSeq && film) setFilm(film)
      // controls.pinPointer()
    } else {
      // controls.unpinPointer()
    }
  }) as unknown as EventListener)

  controls.listen('pointerFrozenChange', (async ({
    frozen,
  }: { frozen: boolean }) => {
    const uniformKey = 'fUnweightedEffectMod'
    const uniform = mainUniforms.get(uniformKey)
    if (!uniform) return
    const currentMode = store.getState().mode
    const value =
      [VOROFORCE_MODE.preview, VOROFORCE_MODE.select].includes(currentMode) &&
      frozen
        ? 1
        : 0
    if (transitioningUniforms && uniform.transition) {
      if (uniform.value !== value) {
        uniform.targetValue = value
        if (!transitioningUniforms.has(uniformKey)) {
          transitioningUniforms.set(uniformKey, uniform)
        }
      }
    } else {
      uniform.value = value
    }
  }) as unknown as EventListener)
}

export const updateControlsByMode = (
  controls: VoroforceInstance['controls'],
  mode: VOROFORCE_MODE,
  controlsConfig: VoroforceInstance['config']['controls'],
) => {
  controls.updateConfig(
    mergeConfigs(controlsConfig.default, controlsConfig.modes?.[mode]),
  )
}
