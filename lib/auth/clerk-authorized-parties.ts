const PRODUCTION_PARTIES = [
  'https://www.dcc.miami',
  'https://dcc.miami',
  'https://dminti.dcc.miami',
]

export function getClerkAuthorizedParties(): string[] {
  const parties = new Set(PRODUCTION_PARTIES)

  if (process.env.NODE_ENV !== 'production') {
    parties.add('http://localhost:3000')
    parties.add('http://localhost:3024')
    parties.add('http://localhost:3025')
    parties.add('http://localhost:3035')
    parties.add('http://127.0.0.1:3000')
    parties.add('http://127.0.0.1:3035')
    parties.add('http://dminti.localhost:3000')
    parties.add('http://dminti.localhost:3024')
  }

  const vercelUrl = process.env.VERCEL_URL?.trim()
  if (vercelUrl) {
    parties.add(`https://${vercelUrl.replace(/^https?:\/\//, '')}`)
  }

  return [...parties]
}

export function getClerkAllowedRedirectOrigins(): string[] {
  return getClerkAuthorizedParties()
}
