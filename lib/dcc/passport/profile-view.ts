export function atlasPassportHref(isSignedIn: boolean): '/passport/me' | '/passport' {
  return isSignedIn ? '/passport/me' : '/passport'
}

export function atlasPassportLabel(isSignedIn: boolean): 'Edit Passport' | 'Start Passport' {
  return isSignedIn ? 'Edit Passport' : 'Start Passport'
}

export function passportPersistenceStatus(persistence: 'server' | 'draft'): string {
  return persistence === 'server'
    ? 'Saved on the server. This is your durable Passport.'
    : 'Local draft only. This is not a server save yet.'
}

export function passportFieldValue(value: string | null | undefined): string {
  const trimmed = value?.trim() || ''
  return trimmed || 'Not added yet'
}
