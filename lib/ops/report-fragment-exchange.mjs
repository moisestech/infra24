export function tokenFromFragment(hash) {
  const token = String(hash || '').replace(/^#/, '').trim()
  return token
}

export function issuedReportAccessPath(token) {
  return `/reports/access#${token}`
}

export async function exchangeFragmentInBrowser({
  hash,
  replaceState,
  postToken,
  assign,
}) {
  const token = tokenFromFragment(hash)
  replaceState('/reports/access')
  if (!token) {
    assign('/reports/view')
    return { exchanged: false, historyPath: '/reports/access' }
  }
  await postToken(token)
  assign('/reports/view')
  return { exchanged: true, historyPath: '/reports/access' }
}
