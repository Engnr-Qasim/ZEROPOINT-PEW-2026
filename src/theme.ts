export type Theme = 'light' | 'dark' | 'system'
export const themeKey = 'zp-theme'
export function readTheme(storage: Pick<Storage, 'getItem'>): Theme {
  try {
    const value = storage.getItem(themeKey)
    if (value === 'light' || value === 'system') return value
  } catch { /* Appearance remains available without storage. */ }
  return 'dark'
}
export function resolveTheme(theme: Theme, systemDark: boolean) {
  return theme === 'system' ? systemDark ? 'dark' : 'light' : theme
}
