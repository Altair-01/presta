'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useOutils } from '@/components/Langue';
import { Signe } from '@/components/Signe';
import { useMoiAdmin, usePeut } from '../_lib/contexte';
import { libelleRole } from '../_lib/libelles';
import { Icone } from './Icone';
import { RechercheGlobale } from './RechercheGlobale';

type Lien = { href: string; libelle: string; icone: string; permission: string; actif?: (chemin: string, role: string | null) => boolean };

/**
 * Coque de l'espace administrateur : navigation par groupes (seuls les
 * modules autorisés et réellement disponibles y figurent), recherche globale,
 * bandeau hors ligne. Bureau : menu complet ; tablette : menu compact ;
 * téléphone : menu repliable.
 */
export function Coque({ children }: { children: ReactNode }) {
  const o = useOutils();
  const { t } = o;
  const moi = useMoiAdmin();
  const peut = usePeut();
  const chemin = usePathname();
  const params = useSearchParams();
  const [ouvert, setOuvert] = useState(false);
  const [horsLigne, setHorsLigne] = useState(false);
  const principal = useRef<HTMLElement>(null);

  useEffect(() => {
    const maj = () => setHorsLigne(!navigator.onLine);
    maj();
    window.addEventListener('online', maj);
    window.addEventListener('offline', maj);
    return () => {
      window.removeEventListener('online', maj);
      window.removeEventListener('offline', maj);
    };
  }, []);

  // Fermer le menu mobile à chaque navigation.
  useEffect(() => setOuvert(false), [chemin]);

  const tous: { titre: string; liens: Lien[] }[] = [
    {
      titre: t('Activité'),
      liens: [
        { href: '/admin', libelle: t('Tableau de bord'), icone: 'tableau', permission: 'dashboard.read', actif: (c) => c === '/admin' },
        { href: '/admin/reservations', libelle: t('Réservations'), icone: 'calendrier', permission: 'bookings.read' },
        { href: '/admin/paiements', libelle: t('Paiements'), icone: 'portefeuille', permission: 'payments.read' },
        { href: '/admin/statistiques', libelle: t('Statistiques'), icone: 'courbe', permission: 'analytics.read' },
      ],
    },
    {
      titre: t('Utilisateurs'),
      liens: [
        {
          href: '/admin/utilisateurs?role=client',
          libelle: t('Clients'),
          icone: 'personnes',
          permission: 'users.read',
          actif: (c, role) => c.startsWith('/admin/utilisateurs') && role !== 'prestataire',
        },
        { href: '/admin/prestataires', libelle: t('Prestataires'), icone: 'mallette', permission: 'providers.read' },
        { href: '/admin/equipe', libelle: t('Administrateurs'), icone: 'bouclier', permission: 'admins.manage' },
      ],
    },
    {
      titre: t('Contenu'),
      liens: [
        { href: '/admin/catalogue', libelle: t('Catalogue'), icone: 'etiquette', permission: 'catalog.read' },
        { href: '/admin/zones', libelle: t('Zones'), icone: 'carte', permission: 'catalog.read' },
        { href: '/admin/avis', libelle: t('Avis'), icone: 'etoile', permission: 'reviews.read' },
        { href: '/admin/moderation', libelle: t('Modération'), icone: 'drapeau', permission: 'moderation.read' },
      ],
    },
    {
      titre: t('Communication'),
      liens: [{ href: '/admin/notifications', libelle: t('Notifications'), icone: 'cloche', permission: 'notifications.read' }],
    },
    {
      titre: t('Contrôle'),
      liens: [
        { href: '/admin/litiges', libelle: t('Litiges'), icone: 'balance', permission: 'disputes.read' },
        { href: '/admin/donnees', libelle: t('Données personnelles'), icone: 'dossier', permission: 'privacy.read' },
        { href: '/admin/securite', libelle: t('Sécurité'), icone: 'cadenas', permission: 'security.read' },
        { href: '/admin/supervision', libelle: t('Supervision'), icone: 'pouls', permission: 'security.read' },
        { href: '/admin/journal', libelle: t('Journal d’audit'), icone: 'liste', permission: 'audit.read' },
      ],
    },
    {
      titre: t('Configuration'),
      liens: [{ href: '/admin/parametres', libelle: t('Paramètres'), icone: 'reglages', permission: 'settings.read' }],
    },
  ];
  const groupes = tous
    .map((g) => ({ ...g, liens: g.liens.filter((l) => peut(l.permission)) }))
    .filter((g) => g.liens.length > 0);

  const estActif = (l: Lien) =>
    l.actif ? l.actif(chemin, params.get('role')) : chemin === l.href || chemin.startsWith(`${l.href}/`);

  return (
    <div className={`admin ${ouvert ? 'menu-ouvert' : ''}`}>
      <a className="evitement" href="#contenu-admin">
        {t('Aller au contenu')}
      </a>
      <header className="admin-barre">
        <button
          className="bouton vide petit bouton-menu"
          aria-expanded={ouvert}
          aria-controls="admin-navigation"
          onClick={() => setOuvert((v) => !v)}
        >
          <Icone nom={ouvert ? 'fermer' : 'menu'} />
          <span className="visuellement-cache">{t('Menu')}</span>
        </button>
        <Link className="marque" href="/admin">
          <Signe />
          <span>{t('Administration')}</span>
        </Link>
        <RechercheGlobale />
        <div className="admin-moi">
          <span className="coupe petit">{moi.nom ?? t('Équipe')}</span>
          <span className="role-badge">{libelleRole(o, moi.role)}</span>
          <Link className="bouton discret" href="/recherche">
            {t('Quitter')}
          </Link>
        </div>
      </header>
      {horsLigne ? (
        <p className="bandeau-hors-ligne" role="status">
          {t('Hors ligne : les données affichées ne sont plus mises à jour.')}
        </p>
      ) : null}
      <nav id="admin-navigation" className="admin-nav" aria-label={t('Administration')}>
        {groupes.map((g) => (
          <div key={g.titre} className="admin-groupe">
            <span className="admin-groupe-titre">{g.titre}</span>
            {g.liens.map((l) => (
              <Link key={l.href} href={l.href} aria-current={estActif(l) ? 'page' : undefined} title={l.libelle}>
                <Icone nom={l.icone} />
                <span className="admin-nav-libelle">{l.libelle}</span>
              </Link>
            ))}
          </div>
        ))}
      </nav>
      <main id="contenu-admin" ref={principal} className="admin-contenu" tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}
