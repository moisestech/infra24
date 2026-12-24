import { redirect } from 'next/navigation'

type Props = {
  searchParams?: Promise<{ source?: string }>
}

export default async function LegacyArtistIndexRedirect(props: Props) {
  const searchParams = await props.searchParams;
  const params = new URLSearchParams({ pathway: 'index', source: searchParams?.source ?? 'artist-index' })
  redirect(`/dcc/signup?${params.toString()}`)
}
