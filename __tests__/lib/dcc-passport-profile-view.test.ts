/** @jest-environment node */

import {
  atlasPassportHref,
  atlasPassportLabel,
  passportFieldValue,
  passportPersistenceStatus,
} from '@/lib/dcc/passport/profile-view'

describe('Passport profile view helpers', () => {
  it('routes Atlas Start/Edit Passport to the durable Passport', () => {
    expect(atlasPassportHref(false)).toBe('/passport')
    expect(atlasPassportHref(true)).toBe('/passport/me')
    expect(atlasPassportLabel(false)).toBe('Start Passport')
    expect(atlasPassportLabel(true)).toBe('Edit Passport')
  })

  it('distinguishes a local draft from a server save', () => {
    expect(passportPersistenceStatus('draft')).toBe('Local draft only. This is not a server save yet.')
    expect(passportPersistenceStatus('server')).toBe('Saved on the server. This is your durable Passport.')
    expect(passportFieldValue('')).toBe('Not added yet')
    expect(passportFieldValue(' Ceramics ')).toBe('Ceramics')
  })
})
