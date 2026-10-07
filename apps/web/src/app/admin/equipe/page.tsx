'use client';
import { useState } from 'react';
import Link from 'next/link';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { membreEquipe } from '@presta/schemas';
import { useOutils } from '@/components/Langue';
import { appeler, useLecture } from '../_lib/rpc';
import { useMoiAdmin } from '../_lib/contexte';
import { libellePermission, libelleRole } from '../_lib/libelles';
import { Charge, Garde } from '../_composants/Etats';
import { Confirmation } from '../_composants/Confirmation';
import { messageErreur, StatutCompte } from '../_composants/Elements';

type Membre = {
  id: string; nom: string | null; email: string; role: string; role_libelle: string; ajoute_par: string | null;
  ajoute_le: string; derniere_connexion: string | null; statut: string; second_facteur?: boolean;
};
type Roles = {
  roles: { cle: string; libelle: string; description: string; permissions: string[] }[];
  permissions: { cle: string; groupe: string; libelle: string }[];
};

export default function Equipe() {
  const o = useOutils();
  const { t } = o;
  const moi = useMoiAdmin();
  const equipe = useLecture<Membre[]>('admin_equipe', {});
  const roles = useLecture<Roles>('admin_roles_permissions', {});
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('support');
  const [ajout, setAjout] = useState(false);
  const [erreurAjout, setErreurAjout] = useState<string | null>(null);
  const [changement, setChangement] = useState<{ membre: Membre; role: string } | null>(null);
  const [retrait, setRetrait] = useState<Membre | null>(null);
  const [facteur, setFacteur] = useState<Membre | null>(null);
  const cles = roles.donnees?.roles.map((r) => r.cle) ?? [];

  return (
    <Garde permission="admins.manage">
      <div className="entete-page">
        <div className="pile">
          <h1>{t('Administrateurs')}</h1>
          <p className="secondaire">{t('Membres de l’équipe, rôles et permissions. Chaque changement est inscrit au journal.')}</p>
        </div>
      </div>

      <section className="carte">
        <h2>{t('Ajouter un membre')}</h2>
        <p className="secondaire petit">{t('La personne doit déjà avoir un compte Presta Konnect. Aucun mot de passe n’est créé ni transmis.')}</p>
        <form
          className="filtres"
          onSubmit={(e) => {
            e.preventDefault();
            const saisie = membreEquipe.safeParse({ email, role });
            if (!saisie.success) return setErreurAjout(t(saisie.error.issues[0].message));
            setErreurAjout(null);
            setAjout(true);
          }}
        >
          <label className="champ large">
            {t('E-mail du compte')}
            <input className="saisie" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
          </label>
          <label className="champ">
            {t('Rôle')}
            <select className="saisie" value={role} onChange={(e) => setRole(e.target.value)}>
              {cles.map((c) => (
                <option key={c} value={c}>
                  {libelleRole(o, c)}
                </option>
              ))}
            </select>
          </label>
          <button className="bouton plein">{t('Ajouter')}</button>
        </form>
        {erreurAjout ? (
          <p className="erreur" role="alert">
            {erreurAjout}
          </p>
        ) : null}
      </section>

      <Charge {...equipe}>
        {(membres) => (
          <div className="tableau-conteneur">
            <table className="tableau">
              <thead>
                <tr>
                  <th scope="col">{t('Membre')}</th>
                  <th scope="col">{t('Rôle')}</th>
                  <th scope="col">{t('Compte')}</th>
                  <th scope="col">{t('Second facteur')}</th>
                  <th scope="col">{t('Ajouté')}</th>
                  <th scope="col">{t('Dernière connexion')}</th>
                  <th scope="col">
                    <span className="visuellement-cache">{t('Actions')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {membres.map((m) => (
                  <tr key={m.id}>
                    <td className="principal" data-label={t('Membre')}>
                      <Link className="lien-ligne" href={`/admin/utilisateurs/${m.id}`}>
                        {m.nom ?? t('Sans nom')}
                      </Link>
                      {m.id === moi.id ? <span className="tertiaire"> ({t('vous')})</span> : null}
                      <div className="tertiaire coupe">{m.email}</div>
                    </td>
                    <td data-label={t('Rôle')}>
                      {m.id === moi.id ? (
                        libelleRole(o, m.role)
                      ) : (
                        <select
                          className="saisie"
                          aria-label={t('Rôle de {nom}', { nom: m.nom ?? m.email })}
                          value={m.role}
                          onChange={(e) => setChangement({ membre: m, role: e.target.value })}
                        >
                          {cles.map((c) => (
                            <option key={c} value={c}>
                              {libelleRole(o, c)}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>
                    <td data-label={t('Compte')}>
                      <StatutCompte statut={m.statut} />
                    </td>
                    <td data-label={t('Second facteur')}>
                      {m.second_facteur ? t('Configuré') : <span className="tertiaire">{t('Pas encore configuré')}</span>}
                      {m.second_facteur && m.id !== moi.id ? (
                        <div>
                          <button className="lien-compact" onClick={() => setFacteur(m)}>
                            {t('Retirer (téléphone perdu)')}
                          </button>
                        </div>
                      ) : null}
                    </td>
                    <td data-label={t('Ajouté')}>
                      {o.dateCourte(m.ajoute_le)}
                      {m.ajoute_par ? <div className="tertiaire">{t('par {nom}', { nom: m.ajoute_par })}</div> : null}
                    </td>
                    <td data-label={t('Dernière connexion')}>{m.derniere_connexion ? o.dateHeure(m.derniere_connexion) : '—'}</td>
                    <td data-label={t('Actions')}>
                      {m.id !== moi.id ? (
                        <button className="bouton danger petit" onClick={() => setRetrait(m)}>
                          {t('Retirer')}
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Charge>

      <section className="pile">
        <h2>{t('Rôles et permissions')}</h2>
        <p className="note-source">{t('Refus par défaut : un rôle n’a que les permissions listées. La base de données les vérifie à chaque action.')}</p>
        <Charge {...roles}>
          {(r) => (
            <div className="grille">
              {r.roles.map((role) => (
                <div key={role.cle} className="carte cadre">
                  <strong>{libelleRole(o, role.cle)}</strong>
                  <ul className="petit secondaire" style={{ margin: 0, paddingLeft: 18 }}>
                    {role.permissions.map((p) => (
                      <li key={p}>{libellePermission(o, p)}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </Charge>
      </section>

      <Confirmation
        ouverte={ajout}
        titre={t('Ajouter à l’équipe ?')}
        texte={t('{email} recevra le rôle « {role} » et ses permissions.', { email: email.trim(), role: libelleRole(o, role) })}
        libelleConfirmer={t('Ajouter')}
        fermer={() => setAjout(false)}
        executer={async () => {
          const { error } = await appeler('admin_ajouter_membre', { email: email.trim(), role });
          if (error) return messageErreur(o, error);
          setEmail('');
          equipe.recharger();
          return null;
        }}
      />
      <Confirmation
        ouverte={!!changement}
        titre={t('Changer le rôle ?')}
        texte={
          changement
            ? t('{nom} passe de « {avant} » à « {apres} ». Ses permissions changent immédiatement.', {
                nom: changement.membre.nom ?? changement.membre.email,
                avant: libelleRole(o, changement.membre.role),
                apres: libelleRole(o, changement.role),
              })
            : ''
        }
        libelleConfirmer={t('Changer le rôle')}
        fermer={() => setChangement(null)}
        executer={async () => {
          if (!changement) return null;
          const { error } = await appeler('admin_changer_role', { personne: changement.membre.id, role: changement.role });
          if (error) return messageErreur(o, error);
          equipe.recharger();
          return null;
        }}
      />
      <Confirmation
        ouverte={!!retrait}
        titre={t('Retirer de l’équipe ?')}
        texte={retrait ? t('{nom} perd immédiatement l’accès à l’administration. Son compte Presta Konnect reste actif.', { nom: retrait.nom ?? retrait.email }) : ''}
        libelleConfirmer={t('Retirer')}
        danger
        fermer={() => setRetrait(null)}
        executer={async () => {
          if (!retrait) return null;
          const { error } = await appeler('admin_retirer_membre', { personne: retrait.id });
          if (error) return messageErreur(o, error);
          equipe.recharger();
          return null;
        }}
      />
      <Confirmation
        ouverte={!!facteur}
        titre={t('Retirer le second facteur ?')}
        texte={
          facteur
            ? t('{nom} devra configurer un nouveau second facteur à sa prochaine connexion à l’administration. À faire seulement si le téléphone a été perdu ou changé.', {
                nom: facteur.nom ?? facteur.email,
              })
            : ''
        }
        libelleConfirmer={t('Retirer le facteur')}
        raison="obligatoire"
        danger
        fermer={() => setFacteur(null)}
        executer={async (raison) => {
          if (!facteur) return null;
          const { error } = await supabaseNavigateur().functions.invoke('admin-actions', {
            body: { action: 'retirer_facteur', personne: facteur.id, raison },
          });
          if (error) {
            const corps = error instanceof FunctionsHttpError ? await (error.context as Response).json().catch(() => null) : null;
            return messageErreur(o, (corps as { erreur?: string } | null)?.erreur ?? null);
          }
          equipe.recharger();
          return null;
        }}
      />
    </Garde>
  );
}
