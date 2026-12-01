import { useSyncExternalStore } from 'react'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

interface PwaSnapshot {
  canInstall: boolean
  isStandalone: boolean
  isIos: boolean
  updateAvailable: boolean
}

let deferredPrompt: BeforeInstallPromptEvent | null = null
let registrationRef: ServiceWorkerRegistration | null = null
let initialized = false

const listeners = new Set<() => void>()

function computeStandalone(): boolean {
  if (typeof window === 'undefined') return false
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    (window.navigator as unknown as { standalone?: boolean }).standalone ===
      true ||
    '__TAURI_INTERNALS__' in window
  )
}

function computeIos(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent || ''
  return /iphone|ipad|ipod/i.test(ua)
}

let snapshot: PwaSnapshot = {
  canInstall: false,
  isStandalone: computeStandalone(),
  isIos: computeIos(),
  updateAvailable: false,
}

function emit(next: Partial<PwaSnapshot>) {
  snapshot = { ...snapshot, ...next }
  listeners.forEach((fn) => fn())
}

export function initPwaListeners() {
  if (typeof window === 'undefined' || initialized) return
  initialized = true

  emit({
    isStandalone: computeStandalone(),
    isIos: computeIos(),
  })

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferredPrompt = e as BeforeInstallPromptEvent
    emit({ canInstall: true })
  })

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null
    emit({ canInstall: false, isStandalone: true })
  })

  const checkUpdates = () => {
    if (document.visibilityState === 'visible') {
      void registrationRef?.update().catch(() => {})
    }
  }
  document.addEventListener('visibilitychange', checkUpdates)
  window.addEventListener('online', () => {
    void registrationRef?.update().catch(() => {})
  })
}

export function registerAppServiceWorker(swUrl: string) {
  if (
    typeof window === 'undefined' ||
    !('serviceWorker' in navigator) ||
    '__TAURI_INTERNALS__' in window
  ) {
    return
  }

  window.addEventListener(
    'load',
    () => {
      navigator.serviceWorker
        .register(swUrl)
        .then((reg) => {
          registrationRef = reg
          if (reg.waiting && navigator.serviceWorker.controller) {
            emit({ updateAvailable: true })
          }
          reg.addEventListener('updatefound', () => {
            const installing = reg.installing
            if (!installing) return
            installing.addEventListener('statechange', () => {
              if (
                installing.state === 'installed' &&
                navigator.serviceWorker.controller
              ) {
                emit({ updateAvailable: true })
              }
            })
          })
        })
        .catch(() => {})
    },
    { once: true },
  )
}

export async function promptPwaInstall(): Promise<boolean> {
  if (!deferredPrompt) return false
  try {
    await deferredPrompt.prompt()
    const choice = await deferredPrompt.userChoice
    if (choice.outcome === 'accepted') {
      deferredPrompt = null
      emit({ canInstall: false })
      return true
    }
  } catch {}
  return false
}

export function applyPwaUpdate() {
  const waiting = registrationRef?.waiting
  if (waiting) {
    waiting.postMessage({ type: 'SKIP_WAITING' })
  }
  window.location.reload()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function usePwaStatus(): PwaSnapshot {
  return useSyncExternalStore(
    subscribe,
    () => snapshot,
    () => snapshot,
  )
}
