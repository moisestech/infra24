import { DigitalLabCatalogClient } from '@/components/workshops/digital-lab-catalog/DigitalLabCatalogClient'

export default async function DigitalLabWorkshopsCatalogPage(
  props: {
    params: Promise<{ slug: string }>
  }
) {
  const params = await props.params;
  return <DigitalLabCatalogClient slug={params.slug} />
}
