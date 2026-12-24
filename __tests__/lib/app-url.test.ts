/** @jest-environment node */
import vercelConfig from '../../vercel.json'

describe('NEXT_PUBLIC_APP_URL', () => {
  it('points the deployed app origin at the DCC marketing host', () => {
    expect(vercelConfig.env.NEXT_PUBLIC_APP_URL).toBe('https://www.dcc.miami')
  })
})
