import { useShallowState } from '@/store'
import { Download, RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { THEME } from '../../../consts'
import { reload } from '../../../utils/misc'
import {
  applyPwaUpdate,
  promptPwaInstall,
  usePwaStatus,
} from '../../../utils/pwa'
import { VOROFORCE_PRESET } from '../../../vf'
import { CoreSettingsWidget } from '../../common/core-settings/core-settings-widget'
import { Modal } from '../../common/modal'
import { SmallScreenWarning } from '../../common/small-screen-warning'
import { useTheme } from '../../layout'
import { Button } from '../../ui/button'
import { Label } from '../../ui/label'
import { ScrollArea } from '../../ui/scroll-area'
import { Switch } from '../../ui/switch'

export const Settings = () => {
  const {
    open,
    setOpen,
    voroforce,
    userConfig,
    setUserConfig,
    setPlayedIntro,
    voroforceDevSceneEnabled,
    setVoroforceDevSceneEnabled,
    canChangeTheme,
  } = useShallowState((state) => ({
    open: state.settingsOpen,
    setOpen: state.setSettingsOpen,
    voroforce: state.voroforce,
    userConfig: state.userConfig,
    setUserConfig: state.setUserConfig,
    setPlayedIntro: state.setPlayedIntro,
    voroforceDevSceneEnabled: state.voroforceDevSceneEnabled,
    setVoroforceDevSceneEnabled: state.setVoroforceDevSceneEnabled,
    canChangeTheme:
      state.preset === VOROFORCE_PRESET.minimal ||
      state.preset === VOROFORCE_PRESET.mobile,
  }))

  const { theme, setTheme } = useTheme()
  const { canInstall, isStandalone, isIos, updateAvailable } = usePwaStatus()

  const [fullscreen, setFullscreen] = useState(false)

  // Sync with native fullscreen changes (e.g. Esc key or browser UI)
  useEffect(() => {
    const handleFullscreenChange = () => {
      setFullscreen(Boolean(document.fullscreenElement))
    }
    document.addEventListener('fullscreenchange', handleFullscreenChange)
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange)
    }
  }, [])

  return (
    <Modal
      rootProps={{
        open: open,
        onClose: () => setOpen(false),
      }}
      overlay
      footer={
        <div className='flex w-full flex-row justify-between gap-3 p-4 md:gap-6 md:p-6'>
          <Button variant='outline' onClick={() => setOpen(false)}>
            Close
          </Button>
          <Button
            variant='outline'
            onClick={() => {
              setPlayedIntro(false)
              reload()
            }}
          >
            Replay Intro
          </Button>
        </div>
      }
    >
      <ScrollArea
        className='not-landscape:w-full bg-background/60 lg:w-full landscape:h-full'
        innerClassName='max-h-[calc(100vh-var(--spacing)*12)]'
      >
        <div className='flex w-full flex-col gap-4 p-4 pb-18 md:gap-6 md:p-6 md:pr-10 md:pb-24 lg:pt-12 lg:pb-24'>
          <SmallScreenWarning />
          <CoreSettingsWidget onSubmit={() => window.location.reload()} />
          <div className='flex flex-row flex-wrap gap-6'>
            {canChangeTheme && (
              <div className='flex flex-row items-center gap-2'>
                <Switch
                  id='light-mode'
                  checked={theme === THEME.light}
                  onCheckedChange={(checked) => {
                    setTheme(checked ? THEME.light : THEME.dark)
                  }}
                />
                <Label htmlFor='light-mode'>Bright mode</Label>
              </div>
            )}
            <div className='flex flex-row items-center gap-2 max-md:hidden'>
              <Switch
                id='dev-tools'
                checked={Boolean(userConfig.devTools)}
                onCheckedChange={(checked) => {
                  setUserConfig({
                    ...userConfig,
                    devTools: checked,
                  })
                  if (checked) {
                    voroforce?.initDevTools(true)
                  } else {
                    voroforce?.disposeDevTools()
                  }
                }}
              />
              <Label htmlFor='dev-tools'>Dev tools</Label>
            </div>
            <div className='flex flex-row items-center gap-2'>
              <Switch
                id='show-cell-seeds'
                checked={voroforceDevSceneEnabled}
                onCheckedChange={(checked) => {
                  setVoroforceDevSceneEnabled(checked)
                }}
              />
              <Label htmlFor='show-cell-seeds'>Cell seeds</Label>
            </div>
            <div className='flex flex-row items-center gap-2 max-md:hidden'>
              <Switch
                id='fullscreen'
                checked={fullscreen}
                onCheckedChange={(checked) => {
                  if (checked) {
                    document.documentElement
                      .requestFullscreen({ navigationUI: 'show' })
                      .catch(() => {})
                  } else if (document.fullscreenElement) {
                    document.exitFullscreen().catch(() => {})
                  }
                }}
              />
              <Label htmlFor='fullscreen'>Fullscreen</Label>
            </div>
          </div>

          {(canInstall || updateAvailable || isStandalone || isIos) && (
            <div className='flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/60 bg-muted/20 p-3'>
              <div className='flex flex-col gap-0.5'>
                <span className='font-semibold text-foreground text-xs'>
                  {isStandalone ? 'Installed App Mode' : 'Install as App'}
                </span>
                <span className='text-[11px] text-muted-foreground'>
                  {isStandalone
                    ? 'Updates sync automatically with every release & daily catalog refresh.'
                    : canInstall
                      ? 'Add Nothing to Listen To to your home screen or desktop.'
                      : isIos
                        ? 'In Safari, tap Share then "Add to Home Screen".'
                        : 'Works offline with cached audio and auto-updates.'}
                </span>
              </div>
              <div className='flex items-center gap-2'>
                {updateAvailable && (
                  <Button
                    size='sm'
                    variant='outline'
                    onClick={applyPwaUpdate}
                    className='cursor-pointer gap-1.5 border-emerald-500/40 text-emerald-500 text-xs hover:bg-emerald-500/10'
                  >
                    <RefreshCw className='size-3.5' />
                    Update Ready
                  </Button>
                )}
                {!isStandalone && canInstall && (
                  <Button
                    size='sm'
                    onClick={() => void promptPwaInstall()}
                    className='cursor-pointer gap-1.5 text-xs'
                  >
                    <Download className='size-3.5' />
                    Install App
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>
      </ScrollArea>
    </Modal>
  )
}
