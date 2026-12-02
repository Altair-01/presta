import Link from 'next/link';
import { ADRESSE_CONTACT, adresseTexteJuridique } from '@presta/schemas';
import { Entete } from '@/components/Entete';
import { HorsLigne } from '@/components/HorsLigne';
import { Signe } from '@/components/Signe';
import { ChoixLangue } from '@/components/ChoixLangue';
import { SynchroLangue } from '@/components/SynchroLangue';
import { TelephoneRequis } from '@/components/TelephoneRequis';
import { GererCookies } from '@/components/BandeauCookies';
import { langueServeur, tServeur } from '@/lib/langue-serveur';
import { lien } from '@/lib/seo';
import { moiServeur } from '@/lib/session-serveur';
import { FournisseurActivite } from '@/components/FournisseurActivite';
import { AnnonceConditions } from '@/components/AnnonceConditions';
import { annonceServeur } from '@/lib/annonce-serveur';

/** La plateforme : en-tête, contenu, pied de page (aide, textes juridiques, contact, langue). */
export default async function Site({ children }: { children: React.ReactNode }) {
  const [moi, t, langue] = await Promise.all([moiServeur(), tServeur(), langueServeur()]);
  const annonce = moi ? await annonceServeur() : null;
  const contenu = (
    <>
      <Entete moi={moi} />
      <SynchroLangue compte={moi?.id ?? null} />
      <TelephoneRequis manquant={!!moi && !moi.telephone} />
      <main className="contenu-page">
        <AnnonceConditions key={moi?.id ?? 'visiteur'} annonce={annonce} profil={moi?.id ?? null} />
        {children}
      </main>
      {/* L'administration a son propre bandeau (Coque). */}
      <HorsLigne />
      {/* Pied de page allégé (08/10/2026) : une rangée (marque, aide et textes juridiques, contact,
          langue), puis une ligne discrète. La navigation reste dans l'en-tête. */}
      <footer className="pied border-t border-border bg-card">
        <div className="mx-auto flex max-w-[var(--large)] flex-wrap items-center gap-x-7 gap-y-3 px-[var(--gouttiere)] py-6 text-[14px] text-muted-foreground">
          <Link className="marque !text-[17px]" href={lien(langue, '/')}>
            <Signe />
            <span>Presta Konnect</span>
          </Link>
          <nav aria-label={t('Liens utiles')} className="flex flex-wrap gap-x-5 gap-y-1">
            <Link href={lien(langue, '/services')} className="hover:text-foreground">{t('Services')}</Link>
            <Link href={lien(langue, '/aide')} className="hover:text-foreground">{t('Aide')}</Link>
            <Link href={adresseTexteJuridique('', 'conditions', langue)} className="hover:text-foreground">{t('Conditions')}</Link>
            <Link href={adresseTexteJuridique('', 'confidentialite', langue)} className="hover:text-foreground">{t('Confidentialité')}</Link>
            <Link href={adresseTexteJuridique('', 'mentions-legales', langue)} className="hover:text-foreground">{t('Mentions légales')}</Link>
            <GererCookies />
          </nav>
          <span className="flex-1 max-sm:hidden" />
          <a className="lien" href={`mailto:${ADRESSE_CONTACT}`}>
            {ADRESSE_CONTACT}
          </a>
          <ChoixLangue />
        </div>
        <p className="mx-auto max-w-[var(--large)] px-[var(--gouttiere)] pb-6 text-[13px] leading-relaxed text-muted-foreground">
          {t('Presta Konnect met en relation des clients et des prestataires indépendants ; elle n’exécute pas les prestations et n’emploie pas les professionnels inscrits.')}{' '}
          © {new Date().getFullYear()} Presta Konnect
        </p>
      </footer>
    </>
  );
  return moi ? <FournisseurActivite compteInitial={moi.id}>{contenu}</FournisseurActivite> : contenu;
}
