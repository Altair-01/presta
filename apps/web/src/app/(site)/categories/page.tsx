import { permanentRedirect } from 'next/navigation';

/** Ancienne adresse du catalogue (jusqu'au 08/10/2026) : le catalogue vit sur /services. */
export default function Categories() {
  permanentRedirect('/services');
}
