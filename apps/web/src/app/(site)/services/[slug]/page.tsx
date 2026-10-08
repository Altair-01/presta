import { metaService, PageService } from '../../_seo/pages';

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params) {
  return metaService((await params).slug);
}

export default async function Page({ params }: Params) {
  return <PageService slug={(await params).slug} />;
}
