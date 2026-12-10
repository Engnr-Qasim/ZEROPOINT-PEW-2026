export function loadLocal<T>(storage: Pick<Storage, 'getItem'>, key: string, fallback: () => T, validate?: (value: T) => T) {
  try {
    const value = storage.getItem(key)
    if (value !== null) {
      const parsed = JSON.parse(value) as T
      return { value: validate ? validate(parsed) : parsed, error: '' }
    }
    return { value: fallback(), error: '' }
  } catch {
    return { value: fallback(), error: 'Saved data could not be read. Changes stay in this session until storage is available.' }
  }
}
export function saveLocal<T>(storage: Pick<Storage, 'setItem'>, key: string, value: T) {
  try { storage.setItem(key, JSON.stringify(value)); return '' }
  catch { return 'Browser storage is unavailable. Changes are available for this session.' }
}
