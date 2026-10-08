import { metaServiceRegion, PageServiceRegion } from '../../_seo/pages';

type Params = { params: Promise<{ region: string; service: string }> };

export async function generateMetadata({ params }: Params) {
  const { region, service } = await params;
  return metaServiceRegion(region, service);
}

export default async function Page({ params }: Params) {
  const { region, service } = await params;
  return <PageServiceRegion code={region} slug={service} />;
}
