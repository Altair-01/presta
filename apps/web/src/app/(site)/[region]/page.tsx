import { metaRegion, PageRegion } from '../_seo/pages';

/** Une région du Sénégal (/dakar, /thies…) ; tout autre premier segment inconnu donne une 404. */
type Params = { params: Promise<{ region: string }> };

export async function generateMetadata({ params }: Params) {
  return metaRegion((await params).region);
}

export default async function Page({ params }: Params) {
  return <PageRegion code={(await params).region} />;
}
