export const defaultAvatarName = 'Saathi'
const storageKey = 'report-saathi/avatar-name'

export function normalizeAvatarName(value: string) {
  return [...value.replace(/[\p{Cc}\p{Cf}]/gu, '').trim().replace(/\s+/g, ' ')].slice(0, 32).join('') || defaultAvatarName
}

export function loadAvatarName() {
  try {
    return normalizeAvatarName(localStorage.getItem(storageKey) || '')
  } catch {
    return defaultAvatarName
  }
}

export function saveAvatarName(value: string) {
  const name = normalizeAvatarName(value)
  try {
    if (name === defaultAvatarName) localStorage.removeItem(storageKey)
    else localStorage.setItem(storageKey, name)
  } catch {
    // The name still applies to the current workspace.
  }
  return name
}
