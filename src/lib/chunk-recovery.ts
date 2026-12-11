const RELOADED_KEY = 'sensorium:chunk-reload:'

const loadErrors = new WeakSet<Error>()

export function isChunkLoadError(error: Error): boolean {
  return loadErrors.has(error)
}

// One automatic reload per failing file, so a file that stays broken cannot loop.
function claimReload(error: Error): boolean {
  try {
    const key = RELOADED_KEY + error.message
    if (sessionStorage.getItem(key)) return false
    sessionStorage.setItem(key, '1')
    return true
  } catch {
    return false
  }
}

// https://vite.dev/guide/build#load-error-handling
// No preventDefault: it would resolve the import to undefined instead of throwing.
export function installChunkRecovery(): void {
  window.addEventListener('vite:preloadError', (event) => {
    loadErrors.add(event.payload)
    if (navigator.onLine && claimReload(event.payload)) window.location.reload()
  })
}
