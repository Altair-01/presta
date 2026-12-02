export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      admin_membres: {
        Row: {
          ajoute_par: string | null
          created_at: string
          profil_id: string
          role_cle: string
        }
        Insert: {
          ajoute_par?: string | null
          created_at?: string
          profil_id: string
          role_cle: string
        }
        Update: {
          ajoute_par?: string | null
          created_at?: string
          profil_id?: string
          role_cle?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_membres_ajoute_par_fkey"
            columns: ["ajoute_par"]
            isOneToOne: false
            referencedRelation: "profils"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admin_membres_profil_id_fkey"
            columns: ["profil_id"]
            isOneToOne: true
            referencedRelation: "profils"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admin_membres_role_cle_fkey"
            columns: ["role_cle"]
            isOneToOne: false
            referencedRelation: "admin_roles"
            referencedColumns: ["cle"]
          },
        ]
      }
      admin_permissions: {
        Row: {
          cle: string
          groupe: string
          libelle: string
        }
        Insert: {
          cle: string
          groupe: string
          libelle: string
        }
        Update: {
          cle?: string
          groupe?: string
          libelle?: string
        }
        Relationships: []
      }
      admin_role_permissions: {
        Row: {
          permission_cle: string
          role_cle: string
        }
        Insert: {
          permission_cle: string
          role_cle: string
        }
        Update: {
          permission_cle?: string
          role_cle?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_role_permissions_permission_cle_fkey"
            columns: ["permission_cle"]
            isOneToOne: false
            referencedRelation: "admin_permissions"
            referencedColumns: ["cle"]
          },
          {
            foreignKeyName: "admin_role_permissions_role_cle_fkey"
            columns: ["role_cle"]
            isOneToOne: false
            referencedRelation: "admin_roles"
            referencedColumns: ["cle"]
          },
        ]
      }
      admin_roles: {
        Row: {
          cle: string
          description: string
          libelle: string
          ordre: number
        }
        Insert: {
          cle: string
          description: string
          libelle: string
          ordre: number
        }
        Update: {
          cle?: string
          description?: string
          libelle?: string
          ordre?: number
        }
        Relationships: []
      }
      alertes_supervision: {
        Row: {
          cle: string
          cree_le: string
          id: number
          resume: string
          type: string
        }
        Insert: {
          cle: string
          cree_le?: string
          id?: never
          resume: string
          type: string
        }
        Update: {
          cle?: string
          cree_le?: string
          id?: never
          resume?: string
          type?: string
        }
        Relationships: []
      }
      annonces_conditions: {
        Row: {
          corps_en: string
          corps_fr: string
          created_at: string
          date_effet: string | null
          date_version: string
          delai_jours: number | null
          notifiees: number | null
          publiee_le: string | null
          titre_en: string
          titre_fr: string
          version: string
        }
        Insert: {
          corps_en: string
          corps_fr: string
          created_at?: string
          date_effet?: string | null
          date_version: string
          delai_jours?: number | null
          notifiees?: number | null
          publiee_le?: string | null
          titre_en: string
          titre_fr: string
          version: string
        }
        Update: {
          corps_en?: string
          corps_fr?: string
          created_at?: string
          date_effet?: string | null
          date_version?: string
          delai_jours?: number | null
          notifiees?: number | null
          publiee_le?: string | null
          titre_en?: string
          titre_fr?: string
          version?: string
        }
        Relationships: []
      }
      annonces_presentations: {
        Row: {
          build_presentation: string | null
          canal_fermeture: string | null
          canal_presentation: string
          fermee_le: string | null
          presentee_le: string
          profil_id: string
          version: string
        }
        Insert: {
          build_presentation?: string | null
          canal_fermeture?: string | null
          canal_presentation: string
          fermee_le?: string | null
          presentee_le?: string
          profil_id: string
          version: string
        }
        Update: {
          build_presentation?: string | null
          canal_fermeture?: string | null
          canal_presentation?: string
          fermee_le?: string | null
          presentee_le?: string
          profil_id?: string
          version?: string
        }
        Relationships: [
          {
            foreignKeyName: "annonces_presentations_profil_id_fkey"
            columns: ["profil_id"]
            isOneToOne: false
            referencedRelation: "profils"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "annonces_presentations_version_fkey"
            columns: ["version"]
            isOneToOne: false
            referencedRelation: "annonces_conditions"
            referencedColumns: ["version"]
          },
        ]
      }
      appareils: {
        Row: {
          created_at: string
          jeton: string
          plateforme: string
          profil_id: string
          session_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          jeton: string
          plateforme: string
          profil_id: string
          session_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          jeton?: string
          plateforme?: string
          profil_id?: string
          session_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "appareils_profil_id_fkey"
            columns: ["profil_id"]
            isOneToOne: false
            referencedRelation: "profils"
            referencedColumns: ["id"]
          },
        ]
      }
      avis: {
        Row: {
          client_id: string
          commentaire: string | null
          created_at: string
          id: string
          masque_le: string | null
          masque_motif: string | null
          masque_par: string | null
          note: number
          prestataire_id: string
          reservation_id: string
          updated_at: string
        }
        Insert: {
          client_id: string
          commentaire?: string | null
          created_at?: string
          id?: string
          masque_le?: string | null
          masque_motif?: string | null
          masque_par?: string | null
          note: number
          prestataire_id: string
          reservation_id: string
          updated_at?: string
        }
        Update: {
          client_id?: string
          commentaire?: string | null
          created_at?: string
          id?: string
          masque_le?: string | null
          masque_motif?: string | null
          masque_par?: string | null
          note?: number
          prestataire_id?: string
          reservation_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "avis_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profils"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "avis_prestataire_id_fkey"
            columns: ["prestataire_id"]
            isOneToOne: false
            referencedRelation: "prestataires"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "avis_prestataire_id_fkey"
            columns: ["prestataire_id"]
            isOneToOne: false
            referencedRelation: "prestataires_notes"
            referencedColumns: ["prestataire_id"]
          },
          {
            foreignKeyName: "avis_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: true
            referencedRelation: "reservations"
            referencedColumns: ["id"]
          },
        ]
      }
      blocages: {
        Row: {
          bloque_id: string
          bloqueur_id: string
          created_at: string
        }
        Insert: {
          bloque_id: string
          bloqueur_id: string
          created_at?: string
        }
        Update: {
          bloque_id?: string
          bloqueur_id?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "blocages_bloque_id_fkey"
            columns: ["bloque_id"]
            isOneToOne: false
            referencedRelation: "profils"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blocages_bloqueur_id_fkey"
            columns: ["bloqueur_id"]
            isOneToOne: false
            referencedRelation: "profils"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          actif: boolean
          created_at: string
          gabarit: NonNullable<Json>
          hint: string | null
          id: string
          key: string
          label: string
          parent_id: string | null
          slug: string
          sort_order: number
        }
        Insert: {
          actif?: boolean
          created_at?: string
          gabarit?: NonNullable<Json>
          hint?: string | null
          id?: string
          key: string
          label: string
          parent_id?: string | null
          slug: string
          sort_order?: number
        }
        Update: {
          actif?: boolean
          created_at?: string
          gabarit?: NonNullable<Json>
          hint?: string | null
          id?: string
          key?: string
          label?: string
          parent_id?: string | null
          slug?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      clotures: {
        Row: {
          cloturee_le: string
          hash_evenement: string
          hash_paquet: string
          identifiant: string
          issue: string
          mode: string
          montant_final_fcfa: number | null
          paquet: NonNullable<Json>
          reservation_id: string
        }
        Insert: {
          cloturee_le?: string
          hash_evenement: string
          hash_paquet: string
          identifiant: string
          issue: string
          mode: string
          montant_final_fcfa?: number | null
          paquet: NonNullable<Json>
          reservation_id: string
        }
        Update: {
          cloturee_le?: string
          hash_evenement?: string
          hash_paquet?: string
          identifiant?: string
          issue?: string
          mode?: string
          montant_final_fcfa?: number | null
          paquet?: NonNullable<Json>
          reservation_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "clotures_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: true
            referencedRelation: "reservations"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          activite_at: string | null
          client_id: string
          created_at: string
          dernier_message_at: string | null
          id: string
          prestataire_id: string
          prestataire_profil_id: string
        }
        Insert: {
          activite_at?: string | null
          client_id: string
          created_at?: string
          dernier_message_at?: string | null
          id?: string
          prestataire_id: string
          prestataire_profil_id: string
        }
        Update: {
          activite_at?: string | null
          client_id?: string
          created_at?: string
          dernier_message_at?: string | null
          id?: string
          prestataire_id?: string
          prestataire_profil_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversations_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profils"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_prestataire_id_fkey"
            columns: ["prestataire_id"]
            isOneToOne: false
            referencedRelation: "prestataires"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_prestataire_id_fkey"
            columns: ["prestataire_id"]
            isOneToOne: false
            referencedRelation: "prestataires_notes"
            referencedColumns: ["prestataire_id"]
          },
        ]
      }
      coordonnees_masquees: {
        Row: {
          auteur_id: string | null
          conversation_id: string | null
          cree_le: string
          id: number
          source: string
        }
        Insert: {
          auteur_id?: string | null
          conversation_id?: string | null
          cree_le?: string
          id?: never
          source: string
        }
        Update: {
          auteur_id?: string | null
          conversation_id?: string | null
          cree_le?: string
          id?: never
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "coordonnees_masquees_auteur_id_fkey"
            columns: ["auteur_id"]
            isOneToOne: false
            referencedRelation: "profils"
            referencedColumns: ["id"]
          },
        ]
      }
      demandes_donnees: {
        Row: {
          created_at: string
          cree_par: string | null
          details: string | null
          echeance: string
          email: string | null
          id: string
          origine: string
          profil_id: string | null
          reponse: string | null
          statut: string
          traite_le: string | null
          traite_par: string | null
          type: string
        }
        Insert: {
          created_at?: string
          cree_par?: string | null
          details?: string | null
          echeance: string
          email?: string | null
          id?: string
          origine?: string
          profil_id?: string | null
          reponse?: string | null
          statut?: string
          traite_le?: string | null
          traite_par?: string | null
          type: string
        }
        Update: {
          created_at?: string
          cree_par?: string | null
          details?: string | null
          echeance?: string
          email?: string | null
          id?: string
          origine?: string
          profil_id?: string | null
          reponse?: string | null
          statut?: string
          traite_le?: string | null
          traite_par?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "demandes_donnees_profil_id_fkey"
            columns: ["profil_id"]
            isOneToOne: false
            referencedRelation: "profils"
            referencedColumns: ["id"]
          },
        ]
      }
      disponibilites: {
        Row: {
          created_at: string
          date: string
          disponible: boolean
          heure_debut: string | null
          heure_fin: string | null
          id: string
          note: string | null
          prestataire_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          date: string
          disponible?: boolean
          heure_debut?: string | null
          heure_fin?: string | null
          id?: string
          note?: string | null
          prestataire_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          date?: string
          disponible?: boolean
          heure_debut?: string | null
          heure_fin?: string | null
          id?: string
          note?: string | null
          prestataire_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "disponibilites_prestataire_id_fkey"
            columns: ["prestataire_id"]
            isOneToOne: false
            referencedRelation: "prestataires"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "disponibilites_prestataire_id_fkey"
            columns: ["prestataire_id"]
            isOneToOne: false
            referencedRelation: "prestataires_notes"
            referencedColumns: ["prestataire_id"]
          },
        ]
      }
      disponibilites_hebdo: {
        Row: {
          created_at: string
          heure_debut: string
          heure_fin: string
          id: string
          jour_semaine: number
          prestataire_id: string
        }
        Insert: {
          created_at?: string
          heure_debut: string
          heure_fin: string
          id?: string
          jour_semaine: number
          prestataire_id: string
        }
        Update: {
          created_at?: string
          heure_debut?: string
          heure_fin?: string
          id?: string
          jour_semaine?: number
          prestataire_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "disponibilites_hebdo_prestataire_id_fkey"
            columns: ["prestataire_id"]
            isOneToOne: false
            referencedRelation: "prestataires"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "disponibilites_hebdo_prestataire_id_fkey"
            columns: ["prestataire_id"]
            isOneToOne: false
            referencedRelation: "prestataires_notes"
            referencedColumns: ["prestataire_id"]
          },
        ]
      }
      envois_email: {
        Row: {
          created_at: string
          destinataire_id: string | null
          id: number
          requete_id: number | null
          reservation_id: string | null
          type: string
        }
        Insert: {
          created_at?: string
          destinataire_id?: string | null
          id?: never
          requete_id?: number | null
          reservation_id?: string | null
          type: string
        }
        Update: {
          created_at?: string
          destinataire_id?: string | null
          id?: never
          requete_id?: number | null
          reservation_id?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "envois_email_destinataire_id_fkey"
            columns: ["destinataire_id"]
            isOneToOne: false
            referencedRelation: "profils"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "envois_email_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "reservations"
            referencedColumns: ["id"]
          },
        ]
      }
      envois_push: {
        Row: {
          code_http: number | null
          created_at: string
          destinataire_id: string | null
          erreur: string | null
          id: number
          nb_appareils: number
          origine: string
          requete_id: number | null
          statut: string
          tickets_erreur: number | null
          tickets_ok: number | null
          titre: string | null
          verifie_le: string | null
        }
        Insert: {
          code_http?: number | null
          created_at?: string
          destinataire_id?: string | null
          erreur?: string | null
          id?: never
          nb_appareils: number
          origine: string
          requete_id?: number | null
          statut?: string
          tickets_erreur?: number | null
          tickets_ok?: number | null
          titre?: string | null
          verifie_le?: string | null
        }
        Update: {
          code_http?: number | null
          created_at?: string
          destinataire_id?: string | null
          erreur?: string | null
          id?: never
          nb_appareils?: number
          origine?: string
          requete_id?: number | null
          statut?: string
          tickets_erreur?: number | null
          tickets_ok?: number | null
          titre?: string | null
          verifie_le?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "envois_push_destinataire_id_fkey"
            columns: ["destinataire_id"]
            isOneToOne: false
            referencedRelation: "profils"
            referencedColumns: ["id"]
          },
        ]
      }
      erreurs_applicatives: {
        Row: {
          adresse: string | null
          cree_le: string
          empreinte: string
          id: number
          message: string
          pile: string | null
          plateforme: string | null
          profil_id: string | null
          source: string
          version: string | null
        }
        Insert: {
          adresse?: string | null
          cree_le?: string
          empreinte: string
          id?: never
          message: string
          pile?: string | null
          plateforme?: string | null
          profil_id?: string | null
          source: string
          version?: string | null
        }
        Update: {
          adresse?: string | null
          cree_le?: string
          empreinte?: string
          id?: never
          message?: string
          pile?: string | null
          plateforme?: string | null
          profil_id?: string | null
          source?: string
          version?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "erreurs_applicatives_profil_id_fkey"
            columns: ["profil_id"]
            isOneToOne: false
            referencedRelation: "profils"
            referencedColumns: ["id"]
          },
        ]
      }
      evenements_reservation: {
        Row: {
          acteur_id: string | null
          acteur_role: string
          agent: string | null
          cree_le: string
          donnees: NonNullable<Json>
          hash: string
          hash_precedent: string | null
          id: number
          ip: string | null
          methode: string | null
          rang: number
          reservation_id: string
          session_id: string | null
          type: string
          empreinte_evenement: string | null
        }
        Insert: {
          acteur_id?: string | null
          acteur_role: string
          agent?: string | null
          cree_le?: string
          donnees?: NonNullable<Json>
          hash: string
          hash_precedent?: string | null
          id?: never
          ip?: string | null
          methode?: string | null
          rang: number
          reservation_id: string
          session_id?: string | null
          type: string
        }
        Update: {
          acteur_id?: string | null
          acteur_role?: string
          agent?: string | null
          cree_le?: string
          donnees?: NonNullable<Json>
          hash?: string
          hash_precedent?: string | null
          id?: never
          ip?: string | null
          methode?: string | null
          rang?: number
          reservation_id?: string
          session_id?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "evenements_reservation_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "reservations"
            referencedColumns: ["id"]
          },
        ]
      }
      favoris: {
        Row: {
          created_at: string
          prestataire_id: string
          profil_id: string
        }
        Insert: {
          created_at?: string
          prestataire_id: string
          profil_id: string
        }
        Update: {
          created_at?: string
          prestataire_id?: string
          profil_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "favoris_prestataire_id_fkey"
            columns: ["prestataire_id"]
            isOneToOne: false
            referencedRelation: "prestataires"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "favoris_prestataire_id_fkey"
            columns: ["prestataire_id"]
            isOneToOne: false
            referencedRelation: "prestataires_notes"
            referencedColumns: ["prestataire_id"]
          },
          {
            foreignKeyName: "favoris_profil_id_fkey"
            columns: ["profil_id"]
            isOneToOne: false
            referencedRelation: "profils"
            referencedColumns: ["id"]
          },
        ]
      }
      fichiers_a_effacer: {
        Row: {
          bucket: string
          chemin: string
          depuis: string
          essais: number
          id: number
        }
        Insert: {
          bucket: string
          chemin: string
          depuis?: string
          essais?: number
          id?: never
        }
        Update: {
          bucket?: string
          chemin?: string
          depuis?: string
          essais?: number
          id?: never
        }
        Relationships: []
      }
      historique_telephone: {
        Row: {
          ancien: string | null
          cree_le: string
          id: number
          nouveau: string | null
          profil_id: string
          source: string
        }
        Insert: {
          ancien?: string | null
          cree_le?: string
          id?: never
          nouveau?: string | null
          profil_id: string
          source: string
        }
        Update: {
          ancien?: string | null
          cree_le?: string
          id?: never
          nouveau?: string | null
          profil_id?: string
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "historique_telephone_profil_id_fkey"
            columns: ["profil_id"]
            isOneToOne: false
            referencedRelation: "profils"
            referencedColumns: ["id"]
          },
        ]
      }
      journal_admin: {
        Row: {
          acteur_id: string | null
          acteur_role: string | null
          action: string
          agent: string | null
          apres: Json | null
          avant: Json | null
          created_at: string
          id: number
          ip: string | null
          raison: string | null
          ressource: string
          ressource_id: string | null
          resultat: string
        }
        Insert: {
          acteur_id?: string | null
          acteur_role?: string | null
          action: string
          agent?: string | null
          apres?: Json | null
          avant?: Json | null
          created_at?: string
          id?: never
          ip?: string | null
          raison?: string | null
          ressource: string
          ressource_id?: string | null
          resultat?: string
        }
        Update: {
          acteur_id?: string | null
          acteur_role?: string | null
          action?: string
          agent?: string | null
          apres?: Json | null
          avant?: Json | null
          created_at?: string
          id?: never
          ip?: string | null
          raison?: string | null
          ressource?: string
          ressource_id?: string | null
          resultat?: string
        }
        Relationships: []
      }
      langues_profils: {
        Row: {
          langue: string
          maj_le: string
          profil_id: string
        }
        Insert: {
          langue: string
          maj_le?: string
          profil_id: string
        }
        Update: {
          langue?: string
          maj_le?: string
          profil_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "langues_profils_profil_id_fkey"
            columns: ["profil_id"]
            isOneToOne: true
            referencedRelation: "profils"
            referencedColumns: ["id"]
          },
        ]
      }
      litige_messages: {
        Row: {
          auteur_id: string | null
          auteur_role: string
          contenu: string
          created_at: string
          id: string
          interne: boolean
          litige_id: string
          piece_chemin: string | null
        }
        Insert: {
          auteur_id?: string | null
          auteur_role: string
          contenu: string
          created_at?: string
          id?: string
          interne?: boolean
          litige_id: string
          piece_chemin?: string | null
        }
        Update: {
          auteur_id?: string | null
          auteur_role?: string
          contenu?: string
          created_at?: string
          id?: string
          interne?: boolean
          litige_id?: string
          piece_chemin?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "litige_messages_litige_id_fkey"
            columns: ["litige_id"]
            isOneToOne: false
            referencedRelation: "litiges"
            referencedColumns: ["id"]
          },
        ]
      }
      litiges: {
        Row: {
          created_at: string
          decision: string | null
          description: string
          id: string
          maj_le: string
          motif: string
          ouvert_par: string | null
          partie_adverse: string | null
          remboursement_propose_fcfa: number | null
          reservation_id: string
          statut: string
          traite_le: string | null
          traite_par: string | null
        }
        Insert: {
          created_at?: string
          decision?: string | null
          description: string
          id?: string
          maj_le?: string
          motif: string
          ouvert_par?: string | null
          partie_adverse?: string | null
          remboursement_propose_fcfa?: number | null
          reservation_id: string
          statut?: string
          traite_le?: string | null
          traite_par?: string | null
        }
        Update: {
          created_at?: string
          decision?: string | null
          description?: string
          id?: string
          maj_le?: string
          motif?: string
          ouvert_par?: string | null
          partie_adverse?: string | null
          remboursement_propose_fcfa?: number | null
          reservation_id?: string
          statut?: string
          traite_le?: string | null
          traite_par?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "litiges_ouvert_par_fkey"
            columns: ["ouvert_par"]
            isOneToOne: false
            referencedRelation: "profils"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "litiges_partie_adverse_fkey"
            columns: ["partie_adverse"]
            isOneToOne: false
            referencedRelation: "profils"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "litiges_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "reservations"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          auteur_id: string
          contenu: string
          conversation_id: string
          created_at: string
          id: string
          lu_le: string | null
          media_chemin: string | null
          media_type: string | null
          proposition_id: string | null
          reservation_id: string | null
          type: string
        }
        Insert: {
          auteur_id: string
          contenu?: string
          conversation_id: string
          created_at?: string
          id?: string
          lu_le?: string | null
          media_chemin?: string | null
          media_type?: string | null
          proposition_id?: string | null
          reservation_id?: string | null
          type?: string
        }
        Update: {
          auteur_id?: string
          contenu?: string
          conversation_id?: string
          created_at?: string
          id?: string
          lu_le?: string | null
          media_chemin?: string | null
          media_type?: string | null
          proposition_id?: string | null
          reservation_id?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_auteur_id_fkey"
            columns: ["auteur_id"]
            isOneToOne: false
            referencedRelation: "profils"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_proposition_id_fkey"
            columns: ["proposition_id"]
            isOneToOne: false
            referencedRelation: "propositions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "reservations"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          corps: string
          created_at: string
          destinataire_id: string
          id: string
          lue_le: string | null
          reservation_id: string | null
          titre: string
          type: string
        }
        Insert: {
          corps: string
          created_at?: string
          destinataire_id: string
          id?: string
          lue_le?: string | null
          reservation_id?: string | null
          titre: string
          type: string
        }
        Update: {
          corps?: string
          created_at?: string
          destinataire_id?: string
          id?: string
          lue_le?: string | null
          reservation_id?: string | null
          titre?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_destinataire_id_fkey"
            columns: ["destinataire_id"]
            isOneToOne: false
            referencedRelation: "profils"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "reservations"
            referencedColumns: ["id"]
          },
        ]
      }
      parametres: {
        Row: {
          cle: string
          libelle: string
          maj_le: string
          maj_par: string | null
          maximum: number | null
          minimum: number | null
          section: string
          valeur: NonNullable<Json>
        }
        Insert: {
          cle: string
          libelle: string
          maj_le?: string
          maj_par?: string | null
          maximum?: number | null
          minimum?: number | null
          section: string
          valeur: NonNullable<Json>
        }
        Update: {
          cle?: string
          libelle?: string
          maj_le?: string
          maj_par?: string | null
          maximum?: number | null
          minimum?: number | null
          section?: string
          valeur?: NonNullable<Json>
        }
        Relationships: []
      }
      pieces_verification: {
        Row: {
          chemin: string
          created_at: string
          id: string
          prestataire_id: string
          type: string
        }
        Insert: {
          chemin: string
          created_at?: string
          id?: string
          prestataire_id: string
          type: string
        }
        Update: {
          chemin?: string
          created_at?: string
          id?: string
          prestataire_id?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "pieces_verification_prestataire_id_fkey"
            columns: ["prestataire_id"]
            isOneToOne: false
            referencedRelation: "prestataires"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pieces_verification_prestataire_id_fkey"
            columns: ["prestataire_id"]
            isOneToOne: false
            referencedRelation: "prestataires_notes"
            referencedColumns: ["prestataire_id"]
          },
        ]
      }
      preferences_notifications: {
        Row: {
          demandes: boolean
          emails_reservations: boolean
          litiges: boolean
          maj_le: string
          messages: boolean
          profil_id: string
          reservations: boolean
        }
        Insert: {
          demandes?: boolean
          emails_reservations?: boolean
          litiges?: boolean
          maj_le?: string
          messages?: boolean
          profil_id: string
          reservations?: boolean
        }
        Update: {
          demandes?: boolean
          emails_reservations?: boolean
          litiges?: boolean
          maj_le?: string
          messages?: boolean
          profil_id?: string
          reservations?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "preferences_notifications_profil_id_fkey"
            columns: ["profil_id"]
            isOneToOne: true
            referencedRelation: "profils"
            referencedColumns: ["id"]
          },
        ]
      }
      prestataires: {
        Row: {
          a_partir_de_fcfa: number | null
          capacite: number
          category_id: string
          cover_image_url: string | null
          created_at: string
          description: string | null
          id: string
          metier_libre: string | null
          nom_entreprise: string
          photos: string[]
          profil_id: string
          quartier: string | null
          recherche_texte: string | null
          recherche_zone: string | null
          region: string
          slug: string
          updated_at: string
          verifie: boolean
          verifie_at: string | null
          ville: string | null
          zones_intervention: string[]
        }
        Insert: {
          a_partir_de_fcfa?: number | null
          capacite?: number
          category_id: string
          cover_image_url?: string | null
          created_at?: string
          description?: string | null
          id?: string
          metier_libre?: string | null
          nom_entreprise: string
          photos?: string[]
          profil_id: string
          quartier?: string | null
          recherche_texte?: string | null
          recherche_zone?: string | null
          region?: string
          slug?: string
          updated_at?: string
          verifie?: boolean
          verifie_at?: string | null
          ville?: string | null
          zones_intervention?: string[]
        }
        Update: {
          a_partir_de_fcfa?: number | null
          capacite?: number
          category_id?: string
          cover_image_url?: string | null
          created_at?: string
          description?: string | null
          id?: string
          metier_libre?: string | null
          nom_entreprise?: string
          photos?: string[]
          profil_id?: string
          quartier?: string | null
          recherche_texte?: string | null
          recherche_zone?: string | null
          region?: string
          slug?: string
          updated_at?: string
          verifie?: boolean
          verifie_at?: string | null
          ville?: string | null
          zones_intervention?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "prestataires_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prestataires_profil_id_fkey"
            columns: ["profil_id"]
            isOneToOne: true
            referencedRelation: "profils"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prestataires_region_fkey"
            columns: ["region"]
            isOneToOne: false
            referencedRelation: "regions"
            referencedColumns: ["code"]
          },
        ]
      }
      prestataires_entreprise: {
        Row: {
          modifie_le: string
          ninea: string | null
          prestataire_id: string
          rccm: string | null
          verifie_le: string | null
          verifie_par: string | null
        }
        Insert: {
          modifie_le?: string
          ninea?: string | null
          prestataire_id: string
          rccm?: string | null
          verifie_le?: string | null
          verifie_par?: string | null
        }
        Update: {
          modifie_le?: string
          ninea?: string | null
          prestataire_id?: string
          rccm?: string | null
          verifie_le?: string | null
          verifie_par?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "prestataires_entreprise_prestataire_id_fkey"
            columns: ["prestataire_id"]
            isOneToOne: true
            referencedRelation: "prestataires"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prestataires_entreprise_prestataire_id_fkey"
            columns: ["prestataire_id"]
            isOneToOne: true
            referencedRelation: "prestataires_notes"
            referencedColumns: ["prestataire_id"]
          },
          {
            foreignKeyName: "prestataires_entreprise_verifie_par_fkey"
            columns: ["verifie_par"]
            isOneToOne: false
            referencedRelation: "profils"
            referencedColumns: ["id"]
          },
        ]
      }
      prestataires_stats: {
        Row: {
          nb_avis: number
          note_moyenne: number | null
          prestataire_id: string
        }
        Insert: {
          nb_avis?: number
          note_moyenne?: number | null
          prestataire_id: string
        }
        Update: {
          nb_avis?: number
          note_moyenne?: number | null
          prestataire_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "prestataires_stats_prestataire_id_fkey"
            columns: ["prestataire_id"]
            isOneToOne: true
            referencedRelation: "prestataires"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prestataires_stats_prestataire_id_fkey"
            columns: ["prestataire_id"]
            isOneToOne: true
            referencedRelation: "prestataires_notes"
            referencedColumns: ["prestataire_id"]
          },
        ]
      }
      prestation_options: {
        Row: {
          actif: boolean
          created_at: string
          duree_minutes: number
          id: string
          libelle: string
          ordre: number
          prestation_id: string
          prix_fcfa: number
          quantite_max: number
        }
        Insert: {
          actif?: boolean
          created_at?: string
          duree_minutes?: number
          id?: string
          libelle: string
          ordre?: number
          prestation_id: string
          prix_fcfa?: number
          quantite_max?: number
        }
        Update: {
          actif?: boolean
          created_at?: string
          duree_minutes?: number
          id?: string
          libelle?: string
          ordre?: number
          prestation_id?: string
          prix_fcfa?: number
          quantite_max?: number
        }
        Relationships: [
          {
            foreignKeyName: "prestation_options_prestation_id_fkey"
            columns: ["prestation_id"]
            isOneToOne: false
            referencedRelation: "prestations"
            referencedColumns: ["id"]
          },
        ]
      }
      prestations: {
        Row: {
          accepte_recurrence: boolean
          accepte_urgence: boolean
          actif: boolean
          champs: NonNullable<Json>
          created_at: string
          description: string | null
          duree_minutes: number | null
          forme: string
          id: string
          mecanique: string
          ordre: number
          prestataire_id: string
          prix_fcfa: number | null
          prix_max_fcfa: number | null
          regle_prix: string
          titre: string
          unite: string | null
          updated_at: string
        }
        Insert: {
          accepte_recurrence?: boolean
          accepte_urgence?: boolean
          actif?: boolean
          champs?: NonNullable<Json>
          created_at?: string
          description?: string | null
          duree_minutes?: number | null
          forme?: string
          id?: string
          mecanique?: string
          ordre?: number
          prestataire_id: string
          prix_fcfa?: number | null
          prix_max_fcfa?: number | null
          regle_prix?: string
          titre: string
          unite?: string | null
          updated_at?: string
        }
        Update: {
          accepte_recurrence?: boolean
          accepte_urgence?: boolean
          actif?: boolean
          champs?: NonNullable<Json>
          created_at?: string
          description?: string | null
          duree_minutes?: number | null
          forme?: string
          id?: string
          mecanique?: string
          ordre?: number
          prestataire_id?: string
          prix_fcfa?: number | null
          prix_max_fcfa?: number | null
          regle_prix?: string
          titre?: string
          unite?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "prestations_prestataire_id_fkey"
            columns: ["prestataire_id"]
            isOneToOne: false
            referencedRelation: "prestataires"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prestations_prestataire_id_fkey"
            columns: ["prestataire_id"]
            isOneToOne: false
            referencedRelation: "prestataires_notes"
            referencedColumns: ["prestataire_id"]
          },
        ]
      }
      profils: {
        Row: {
          avatar_url: string | null
          banniere_url: string | null
          bio: string | null
          conditions_acceptees_le: string | null
          conditions_version: string | null
          created_at: string
          id: string
          nom: string | null
          nom_affichage: string | null
          nom_complet: string | null
          prenom: string | null
          region: string | null
          role: string
          statut_compte: string
          statut_depuis: string | null
          statut_motif: string | null
          updated_at: string
          ville: string | null
        }
        Insert: {
          avatar_url?: string | null
          banniere_url?: string | null
          bio?: string | null
          conditions_acceptees_le?: string | null
          conditions_version?: string | null
          created_at?: string
          id: string
          nom?: string | null
          nom_affichage?: string | null
          nom_complet?: string | null
          prenom?: string | null
          region?: string | null
          role?: string
          statut_compte?: string
          statut_depuis?: string | null
          statut_motif?: string | null
          updated_at?: string
          ville?: string | null
        }
        Update: {
          avatar_url?: string | null
          banniere_url?: string | null
          bio?: string | null
          conditions_acceptees_le?: string | null
          conditions_version?: string | null
          created_at?: string
          id?: string
          nom?: string | null
          nom_affichage?: string | null
          nom_complet?: string | null
          prenom?: string | null
          region?: string | null
          role?: string
          statut_compte?: string
          statut_depuis?: string | null
          statut_motif?: string | null
          updated_at?: string
          ville?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profils_region_fkey"
            columns: ["region"]
            isOneToOne: false
            referencedRelation: "regions"
            referencedColumns: ["code"]
          },
        ]
      }
      profils_contact: {
        Row: {
          profil_id: string
          telephone: string | null
          telephone_verifie_le: string | null
          updated_at: string
        }
        Insert: {
          profil_id: string
          telephone?: string | null
          telephone_verifie_le?: string | null
          updated_at?: string
        }
        Update: {
          profil_id?: string
          telephone?: string | null
          telephone_verifie_le?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profils_contact_profil_id_fkey"
            columns: ["profil_id"]
            isOneToOne: true
            referencedRelation: "profils"
            referencedColumns: ["id"]
          },
        ]
      }
      profils_moderation: {
        Row: {
          depuis: string
          motif: string
          profil_id: string
        }
        Insert: {
          depuis?: string
          motif: string
          profil_id: string
        }
        Update: {
          depuis?: string
          motif?: string
          profil_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profils_moderation_profil_id_fkey"
            columns: ["profil_id"]
            isOneToOne: true
            referencedRelation: "profils"
            referencedColumns: ["id"]
          },
        ]
      }
      propositions: {
        Row: {
          created_at: string
          id: string
          lignes: NonNullable<Json>
          message: string | null
          repondue_le: string | null
          reservation_id: string
          statut: string
          total_fcfa: number
          valable_jusqu_au: string
        }
        Insert: {
          created_at?: string
          id?: string
          lignes: NonNullable<Json>
          message?: string | null
          repondue_le?: string | null
          reservation_id: string
          statut?: string
          total_fcfa: number
          valable_jusqu_au: string
        }
        Update: {
          created_at?: string
          id?: string
          lignes?: NonNullable<Json>
          message?: string | null
          repondue_le?: string | null
          reservation_id?: string
          statut?: string
          total_fcfa?: number
          valable_jusqu_au?: string
        }
        Relationships: [
          {
            foreignKeyName: "propositions_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "reservations"
            referencedColumns: ["id"]
          },
        ]
      }
      regions: {
        Row: {
          actif: boolean
          code: string
          nom: string
          sort_order: number
        }
        Insert: {
          actif?: boolean
          code: string
          nom: string
          sort_order: number
        }
        Update: {
          actif?: boolean
          code?: string
          nom?: string
          sort_order?: number
        }
        Relationships: []
      }
      relances_demandes: {
        Row: {
          a_echeance_le: string | null
          avant_echeance_le: string | null
          reservation_id: string
        }
        Insert: {
          a_echeance_le?: string | null
          avant_echeance_le?: string | null
          reservation_id: string
        }
        Update: {
          a_echeance_le?: string | null
          avant_echeance_le?: string | null
          reservation_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "relances_demandes_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: true
            referencedRelation: "reservations"
            referencedColumns: ["id"]
          },
        ]
      }
      reports: {
        Row: {
          ancienne_date: string
          ancienne_heure: string | null
          auteur_id: string | null
          cree_le: string
          id: string
          message: string | null
          nouvelle_date: string
          nouvelle_heure: string | null
          portee: string
          propose_par: string
          repondu_le: string | null
          reservation_id: string
          statut: string
          tardif: boolean
          valable_jusqu_au: string
        }
        Insert: {
          ancienne_date: string
          ancienne_heure?: string | null
          auteur_id?: string | null
          cree_le?: string
          id?: string
          message?: string | null
          nouvelle_date: string
          nouvelle_heure?: string | null
          portee?: string
          propose_par: string
          repondu_le?: string | null
          reservation_id: string
          statut?: string
          tardif?: boolean
          valable_jusqu_au: string
        }
        Update: {
          ancienne_date?: string
          ancienne_heure?: string | null
          auteur_id?: string | null
          cree_le?: string
          id?: string
          message?: string | null
          nouvelle_date?: string
          nouvelle_heure?: string | null
          portee?: string
          propose_par?: string
          repondu_le?: string | null
          reservation_id?: string
          statut?: string
          tardif?: boolean
          valable_jusqu_au?: string
        }
        Relationships: [
          {
            foreignKeyName: "reports_auteur_id_fkey"
            columns: ["auteur_id"]
            isOneToOne: false
            referencedRelation: "profils"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "reservations"
            referencedColumns: ["id"]
          },
        ]
      }
      reservations: {
        Row: {
          acompte_statut: string
          client_id: string
          cloturee_le: string | null
          conversation_id: string | null
          created_at: string
          date_evenement: string
          date_fin: string | null
          declaree_par: string | null
          declaree_terminee_le: string | null
          duree_heures: number | null
          estimation_fcfa: number | null
          estimation_max_fcfa: number | null
          etat_cloture: string
          etat_prestation: string
          heure_debut: string | null
          hors_calendrier: boolean
          id: string
          lieu: string | null
          message: string | null
          nb_personnes: number | null
          options_choisies: NonNullable<Json>
          partage_adresse: boolean
          prestataire_id: string
          prestation_id: string | null
          prestation_mecanique: string | null
          prestation_titre: string | null
          prix_convenu_fcfa: number | null
          quantite: number | null
          rappel_envoye_le: string | null
          reponse_attendue_avant: string
          reponses: NonNullable<Json>
          reponses_libellees: NonNullable<Json>
          serie_frequence: string | null
          serie_id: string | null
          serie_occurrences: number | null
          serie_rang: number | null
          signalee_sans_reponse_le: string | null
          statut: string
          terminee_le: string | null
          type_creneau: string
          updated_at: string
          urgence: boolean
          validation_echeance: string | null
          validation_methode: string | null
          validation_rappel_le: string | null
          validee_le: string | null
          vue_le: string | null
          zone: string | null
          activite_ligne: Json | null
          debut_creneau: string | null
          demande_depassee: boolean | null
          etat_de_cloture: Json | null
          fin_creneau: string | null
          montant_reservation: number | null
          motif_creneau_refuse: string | null
          objet_reservation: string | null
          preavis_report: number | null
          raisons_de_ne_pas_cloturer: string[] | null
          resume_creneau: string | null
          tete_de_serie: boolean | null
          voit_la_reservation: boolean | null
        }
        Insert: {
          acompte_statut?: string
          client_id: string
          cloturee_le?: string | null
          conversation_id?: string | null
          created_at?: string
          date_evenement: string
          date_fin?: string | null
          declaree_par?: string | null
          declaree_terminee_le?: string | null
          duree_heures?: number | null
          estimation_fcfa?: number | null
          estimation_max_fcfa?: number | null
          etat_cloture?: string
          etat_prestation?: string
          heure_debut?: string | null
          hors_calendrier?: boolean
          id?: string
          lieu?: string | null
          message?: string | null
          nb_personnes?: number | null
          options_choisies?: NonNullable<Json>
          partage_adresse?: boolean
          prestataire_id: string
          prestation_id?: string | null
          prestation_mecanique?: string | null
          prestation_titre?: string | null
          prix_convenu_fcfa?: number | null
          quantite?: number | null
          rappel_envoye_le?: string | null
          reponse_attendue_avant?: string
          reponses?: NonNullable<Json>
          reponses_libellees?: NonNullable<Json>
          serie_frequence?: string | null
          serie_id?: string | null
          serie_occurrences?: number | null
          serie_rang?: number | null
          signalee_sans_reponse_le?: string | null
          statut?: string
          terminee_le?: string | null
          type_creneau?: string
          updated_at?: string
          urgence?: boolean
          validation_echeance?: string | null
          validation_methode?: string | null
          validation_rappel_le?: string | null
          validee_le?: string | null
          vue_le?: string | null
          zone?: string | null
        }
        Update: {
          acompte_statut?: string
          client_id?: string
          cloturee_le?: string | null
          conversation_id?: string | null
          created_at?: string
          date_evenement?: string
          date_fin?: string | null
          declaree_par?: string | null
          declaree_terminee_le?: string | null
          duree_heures?: number | null
          estimation_fcfa?: number | null
          estimation_max_fcfa?: number | null
          etat_cloture?: string
          etat_prestation?: string
          heure_debut?: string | null
          hors_calendrier?: boolean
          id?: string
          lieu?: string | null
          message?: string | null
          nb_personnes?: number | null
          options_choisies?: NonNullable<Json>
          partage_adresse?: boolean
          prestataire_id?: string
          prestation_id?: string | null
          prestation_mecanique?: string | null
          prestation_titre?: string | null
          prix_convenu_fcfa?: number | null
          quantite?: number | null
          rappel_envoye_le?: string | null
          reponse_attendue_avant?: string
          reponses?: NonNullable<Json>
          reponses_libellees?: NonNullable<Json>
          serie_frequence?: string | null
          serie_id?: string | null
          serie_occurrences?: number | null
          serie_rang?: number | null
          signalee_sans_reponse_le?: string | null
          statut?: string
          terminee_le?: string | null
          type_creneau?: string
          updated_at?: string
          urgence?: boolean
          validation_echeance?: string | null
          validation_methode?: string | null
          validation_rappel_le?: string | null
          validee_le?: string | null
          vue_le?: string | null
          zone?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reservations_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profils"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservations_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservations_prestataire_id_fkey"
            columns: ["prestataire_id"]
            isOneToOne: false
            referencedRelation: "prestataires"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservations_prestataire_id_fkey"
            columns: ["prestataire_id"]
            isOneToOne: false
            referencedRelation: "prestataires_notes"
            referencedColumns: ["prestataire_id"]
          },
          {
            foreignKeyName: "reservations_prestation_id_fkey"
            columns: ["prestation_id"]
            isOneToOne: false
            referencedRelation: "prestations"
            referencedColumns: ["id"]
          },
        ]
      }
      reservations_adresses: {
        Row: {
          adresse: string
          cree_le: string
          partage_anticipe: boolean
          reservation_id: string
        }
        Insert: {
          adresse: string
          cree_le?: string
          partage_anticipe?: boolean
          reservation_id: string
        }
        Update: {
          adresse?: string
          cree_le?: string
          partage_anticipe?: boolean
          reservation_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reservations_adresses_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: true
            referencedRelation: "reservations"
            referencedColumns: ["id"]
          },
        ]
      }
      signalements: {
        Row: {
          auteur_id: string | null
          cible_id: string
          cible_profil_id: string | null
          cible_type: string
          created_at: string
          decision: string | null
          details: string | null
          extrait: string | null
          gravite: string
          id: string
          motif: string
          statut: string
          traite_le: string | null
          traite_par: string | null
        }
        Insert: {
          auteur_id?: string | null
          cible_id: string
          cible_profil_id?: string | null
          cible_type: string
          created_at?: string
          decision?: string | null
          details?: string | null
          extrait?: string | null
          gravite?: string
          id?: string
          motif: string
          statut?: string
          traite_le?: string | null
          traite_par?: string | null
        }
        Update: {
          auteur_id?: string | null
          cible_id?: string
          cible_profil_id?: string | null
          cible_type?: string
          created_at?: string
          decision?: string | null
          details?: string | null
          extrait?: string | null
          gravite?: string
          id?: string
          motif?: string
          statut?: string
          traite_le?: string | null
          traite_par?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "signalements_auteur_id_fkey"
            columns: ["auteur_id"]
            isOneToOne: false
            referencedRelation: "profils"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "signalements_cible_profil_id_fkey"
            columns: ["cible_profil_id"]
            isOneToOne: false
            referencedRelation: "profils"
            referencedColumns: ["id"]
          },
        ]
      }
      slugs_prestataires: {
        Row: {
          cree_le: string
          prestataire_id: string
          slug: string
        }
        Insert: {
          cree_le?: string
          prestataire_id: string
          slug: string
        }
        Update: {
          cree_le?: string
          prestataire_id?: string
          slug?: string
        }
        Relationships: [
          {
            foreignKeyName: "slugs_prestataires_prestataire_id_fkey"
            columns: ["prestataire_id"]
            isOneToOne: false
            referencedRelation: "prestataires"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "slugs_prestataires_prestataire_id_fkey"
            columns: ["prestataire_id"]
            isOneToOne: false
            referencedRelation: "prestataires_notes"
            referencedColumns: ["prestataire_id"]
          },
        ]
      }
      verifications: {
        Row: {
          created_at: string
          examinee_le: string | null
          examinee_par: string | null
          identite_mode: string | null
          identite_piece: string | null
          motif_refus: string | null
          pieces_effacees_le: string | null
          prestataire_id: string
          soumise_le: string | null
          statut: string
        }
        Insert: {
          created_at?: string
          examinee_le?: string | null
          examinee_par?: string | null
          identite_mode?: string | null
          identite_piece?: string | null
          motif_refus?: string | null
          pieces_effacees_le?: string | null
          prestataire_id: string
          soumise_le?: string | null
          statut?: string
        }
        Update: {
          created_at?: string
          examinee_le?: string | null
          examinee_par?: string | null
          identite_mode?: string | null
          identite_piece?: string | null
          motif_refus?: string | null
          pieces_effacees_le?: string | null
          prestataire_id?: string
          soumise_le?: string | null
          statut?: string
        }
        Relationships: [
          {
            foreignKeyName: "verifications_examinee_par_fkey"
            columns: ["examinee_par"]
            isOneToOne: false
            referencedRelation: "profils"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "verifications_prestataire_id_fkey"
            columns: ["prestataire_id"]
            isOneToOne: true
            referencedRelation: "prestataires"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "verifications_prestataire_id_fkey"
            columns: ["prestataire_id"]
            isOneToOne: true
            referencedRelation: "prestataires_notes"
            referencedColumns: ["prestataire_id"]
          },
        ]
      }
    }
    Views: {
      avis_publics: {
        Row: {
          commentaire: string | null
          created_at: string | null
          id: string | null
          initiales: string | null
          note: number | null
          prenom: string | null
          prestataire_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "avis_prestataire_id_fkey"
            columns: ["prestataire_id"]
            isOneToOne: false
            referencedRelation: "prestataires"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "avis_prestataire_id_fkey"
            columns: ["prestataire_id"]
            isOneToOne: false
            referencedRelation: "prestataires_notes"
            referencedColumns: ["prestataire_id"]
          },
        ]
      }
      prestataires_notes: {
        Row: {
          nb_avis: number | null
          note_moyenne: number | null
          prestataire_id: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      a_la_permission: { Args: { permission: string }; Returns: boolean }
      acompte_possible: { Args: { prestataire: string }; Returns: boolean }
      activite_ligne: {
        Args: { r: Database["public"]["Tables"]["reservations"]["Row"] }
        Returns: Json
      }
      admin_actions_requises: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_activer_categorie: {
        Args: { actif: boolean; categorie: string; raison: string }
        Returns: undefined
      }
      admin_activer_prestation: {
        Args: { actif: boolean; prestation: string; raison: string }
        Returns: undefined
      }
      admin_activer_region: {
        Args: { actif: boolean; code: string; raison: string }
        Returns: undefined
      }
      admin_ajouter_membre: {
        Args: { email: string; role: string }
        Returns: undefined
      }
      admin_annonce_conditions_suivi: {
        Args: { v: string }
        Returns: {
          concernes: number
          fermes: number
          notifies: number
          par_l_application: number
          par_le_site: number
          presentes: number
        }[]
      }
      admin_annuler_reservation: {
        Args: { raison: string; reservation: string }
        Returns: undefined
      }
      admin_avis: {
        Args: {
          filtre_statut?: string
          note?: number
          page?: number
          prestataire?: string
          recherche?: string
          signales?: boolean
          taille?: number
        }
        Returns: Json
      }
      admin_bloquer: {
        Args: {
          acteur: string
          agent?: string
          bloquer: boolean
          ip?: string
          personne: string
          raison: string
        }
        Returns: Json
      }
      admin_catalogue: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_changer_role: {
        Args: { personne: string; role: string }
        Returns: undefined
      }
      admin_changer_statut_compte: {
        Args: { personne: string; raison?: string; statut: string }
        Returns: Json
      }
      admin_clients_du_prestataire: {
        Args: { fiche: string; page?: number; taille?: number }
        Returns: Json
      }
      admin_cloturer_reservation: {
        Args: { issue: string; raison: string; reservation: string }
        Returns: Json
      }
      admin_consulter_piece: { Args: { piece: string }; Returns: string }
      admin_contact: { Args: { personne: string }; Returns: Json }
      admin_coordonnees_masquees: { Args: { jours?: number }; Returns: Json }
      admin_creer_demande_donnees: {
        Args: { details?: string; email: string; type: string }
        Returns: string
      }
      admin_decider_litige: {
        Args: {
          decision?: string
          litige: string
          remboursement_propose?: number
          statut: string
        }
        Returns: undefined
      }
      admin_demandes_donnees: {
        Args: {
          filtre_statut?: string
          filtre_type?: string
          page?: number
          taille?: number
        }
        Returns: Json
      }
      admin_ecrire_litige: {
        Args: { contenu: string; interne?: boolean; litige: string }
        Returns: undefined
      }
      admin_enregistrer_categorie: {
        Args: {
          categorie: string
          hint?: string
          label: string
          ordre?: number
          parent: string
        }
        Returns: string
      }
      admin_entreprise: { Args: { prestataire: string }; Returns: Json }
      admin_envois_push: {
        Args: {
          au?: string
          du?: string
          filtre_statut?: string
          origine?: string
          page?: number
          taille?: number
        }
        Returns: Json
      }
      admin_equipe: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_exporter: {
        Args: { au?: string; du?: string; type: string }
        Returns: Json
      }
      admin_exporter_donnees: { Args: { demande: string }; Returns: Json }
      admin_indicateurs_contenu: {
        Args: { au: string; du: string }
        Returns: Json
      }
      admin_journal: {
        Args: {
          acteur?: string
          au?: string
          du?: string
          filtre_action?: string
          filtre_ressource?: string
          page?: number
          recherche?: string
          ressource_id?: string
          taille?: number
        }
        Returns: Json
      }
      admin_litige: { Args: { litige: string }; Returns: Json }
      admin_litiges: {
        Args: {
          filtre_statut?: string
          motif?: string
          page?: number
          taille?: number
        }
        Returns: Json
      }
      admin_moderer_avis: {
        Args: { avis: string; masquer: boolean; motif: string }
        Returns: undefined
      }
      admin_modifier_parametre: {
        Args: { cle: string; raison: string; valeur: number }
        Returns: undefined
      }
      admin_moi: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_notifications: {
        Args: {
          au?: string
          destinataire?: string
          du?: string
          filtre_type?: string
          lue?: string
          page?: number
          taille?: number
        }
        Returns: Json
      }
      admin_parametres: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_prestataire: { Args: { fiche: string }; Returns: Json }
      admin_prestataires: {
        Args: {
          famille?: string
          filtre_region?: string
          filtre_statut?: string
          page?: number
          recherche?: string
          taille?: number
          tri?: string
          verification?: string
        }
        Returns: Json
      }
      admin_prestations: {
        Args: {
          famille?: string
          filtre_actif?: boolean
          mecanique?: string
          page?: number
          recherche?: string
          taille?: number
        }
        Returns: Json
      }
      admin_publier_annonce_conditions: {
        Args: { raison: string; v: string }
        Returns: number
      }
      admin_recherche: { Args: { q: string }; Returns: Json }
      admin_reservation: { Args: { reservation: string }; Returns: Json }
      admin_reservation_cloture: {
        Args: { reservation: string }
        Returns: Json
      }
      admin_reservations: {
        Args: {
          acompte?: string
          au?: string
          client?: string
          du?: string
          famille?: string
          filtre_statut?: string
          montant_max?: number
          montant_min?: number
          page?: number
          prestataire?: string
          recherche?: string
          sans_reponse?: boolean
          taille?: number
          tri?: string
        }
        Returns: Json
      }
      admin_retirer_facteur: {
        Args: {
          acteur: string
          agent?: string
          echec?: boolean
          ip?: string
          personne: string
          raison: string
        }
        Returns: Json
      }
      admin_retirer_membre: { Args: { personne: string }; Returns: undefined }
      admin_revoquer_sessions: {
        Args: { personne: string; raison?: string; session?: string }
        Returns: number
      }
      admin_roles_permissions: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_securite: { Args: { au: string; du: string }; Returns: Json }
      admin_sessions: { Args: { personne: string }; Returns: Json }
      admin_signalement: { Args: { signalement: string }; Returns: Json }
      admin_signalements: {
        Args: {
          filtre_statut?: string
          filtre_type?: string
          gravite?: string
          page?: number
          taille?: number
        }
        Returns: Json
      }
      admin_statistiques: { Args: { au: string; du: string }; Returns: Json }
      admin_supervision: { Args: { jours?: number }; Returns: Json }
      admin_tableau_de_bord: { Args: { au: string; du: string }; Returns: Json }
      admin_traiter_demande_donnees: {
        Args: { demande: string; reponse?: string; statut: string }
        Returns: undefined
      }
      admin_traiter_signalement: {
        Args: {
          decision?: string
          gravite?: string
          signalement: string
          statut: string
          toute_la_cible?: boolean
        }
        Returns: undefined
      }
      admin_utilisateur: { Args: { personne: string }; Returns: Json }
      admin_utilisateurs: {
        Args: {
          filtre_role?: string
          filtre_statut?: string
          page?: number
          recherche?: string
          taille?: number
          tri?: string
        }
        Returns: Json
      }
      admin_verifier_entreprise: {
        Args: { prestataire: string; raison?: string; valide: boolean }
        Returns: undefined
      }
      admin_zones: { Args: Record<PropertyKey, never>; Returns: Json }
      adresse_reservation: { Args: { reservation: string }; Returns: string }
      adresse_site: { Args: Record<PropertyKey, never>; Returns: string }
      alerter: {
        Args: { cle: string; resume: string; titre: string; type: string }
        Returns: undefined
      }
      annonce_concerne: {
        Args: { personne: string; v: string }
        Returns: boolean
      }
      annonce_date_effet: {
        Args: { date_fixe: string; delai: number; presentee: string }
        Returns: string
      }
      anonymiser_compte: { Args: { personne: string }; Returns: undefined }
      appareil_actif: { Args: { session: string }; Returns: boolean }
      bloque_entre: { Args: { a: string; b: string }; Returns: boolean }
      calendrier_prestataire: {
        Args: { au: string; du: string; presta: string }
        Returns: {
          etat: string
          horaires_publies: boolean
          jour: string
          occupations: Json
          ouvertures: Json
        }[]
      }
      categorie_notification: { Args: { type: string }; Returns: string }
      cloturer: {
        Args: { issue: string; mode: string; reservation: string }
        Returns: {
          cloturee_le: string
          hash_evenement: string
          hash_paquet: string
          identifiant: string
          issue: string
          mode: string
          montant_final_fcfa: number | null
          paquet: NonNullable<Json>
          reservation_id: string
        }
        SetofOptions: {
          from: "*"
          to: "clotures"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      cloturer_prestations: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      cloturer_si_possible: { Args: { reservation: string }; Returns: boolean }
      compte_actif: { Args: { personne: string }; Returns: boolean }
      consigner_evenement: {
        Args: {
          donnees?: Json
          methode?: string
          reservation: string
          type: string
        }
        Returns: {
          acteur_id: string | null
          acteur_role: string
          agent: string | null
          cree_le: string
          donnees: NonNullable<Json>
          hash: string
          hash_precedent: string | null
          id: number
          ip: string | null
          methode: string | null
          rang: number
          reservation_id: string
          session_id: string | null
          type: string
        }
        SetofOptions: {
          from: "*"
          to: "evenements_reservation"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      consigner_purge_fichiers: {
        Args: {
          acteur: string
          echecs: Json
          effaces: number
          restants: number
        }
        Returns: undefined
      }
      consigner_suppression_compte: {
        Args: { mode: string }
        Returns: undefined
      }
      conversation_de: {
        Args: { client: string; prestataire: string }
        Returns: string
      }
      coordonnees_autorisees: {
        Args: { conversation: string }
        Returns: boolean
      }
      creneau_dans_les_horaires: {
        Args: {
          date_debut: string
          date_fin: string
          duree_heures: number
          heure_debut: string
          presta: string
          type_creneau: string
        }
        Returns: boolean
      }
      creneau_disponible: {
        Args: {
          date_debut: string
          date_fin: string
          duree_heures: number
          heure_debut: string
          presta: string
          sauf?: string
          type_creneau: string
        }
        Returns: boolean
      }
      debut_creneau: {
        Args: { r: Database["public"]["Tables"]["reservations"]["Row"] }
        Returns: string
      }
      decaler_serie: {
        Args: { frequence: string; jour: string; rang: number }
        Returns: string
      }
      declarer_entreprise: {
        Args: { ninea: string; rccm: string }
        Returns: undefined
      }
      declarer_prestation_terminee: {
        Args: { reservation: string }
        Returns: Json
      }
      definir_exception: {
        Args: { disponible?: boolean; jour: string }
        Returns: undefined
      }
      definir_langue: { Args: { langue: string }; Returns: undefined }
      demande_depassee: {
        Args: { r: Database["public"]["Tables"]["reservations"]["Row"] }
        Returns: boolean
      }
      demander_mes_donnees: {
        Args: { details?: string; type: string }
        Returns: string
      }
      depot_dans_le_quota: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      depot_message_permis: { Args: { chemin: string }; Returns: boolean }
      details_reservation: {
        Args: {
          langue: string
          r: Database["public"]["Tables"]["reservations"]["Row"]
        }
        Returns: string[]
      }
      dossier_cloture: { Args: { reservation: string }; Returns: Json }
      dossier_modifiable: { Args: { prestataire: string }; Returns: boolean }
      dossier_uuid: { Args: { chemin: string }; Returns: string }
      dossiers_a_examiner: {
        Args: Record<PropertyKey, never>
        Returns: {
          categorie: string
          nb_pieces: number
          nom_entreprise: string
          prestataire_id: string
          soumise_le: string
          ville: string
        }[]
      }
      effacer_pieces_identite: { Args: { fiche: string }; Returns: number }
      email_envoyable: { Args: { adresse: string }; Returns: boolean }
      email_html: {
        Args: {
          bouton: string
          details: string[]
          intro: string
          langue: string
          lien: string
          note: string
          titre: string
        }
        Returns: string
      }
      email_par_telephone: { Args: { numero: string }; Returns: string }
      email_souhaite: { Args: { personne: string }; Returns: boolean }
      email_texte: {
        Args: {
          details: string[]
          intro: string
          lien: string
          note: string
          titre: string
        }
        Returns: string
      }
      empreinte_evenement: {
        Args: {
          e: Database["public"]["Tables"]["evenements_reservation"]["Row"]
        }
        Returns: string
      }
      empreinte_paquet: { Args: { paquet: Json }; Returns: string }
      enregistrer_semaine: {
        Args: { capacite?: number; plages: Json }
        Returns: undefined
      }
      envoyer_email: {
        Args: {
          destinataire: string
          html: string
          reservation: string
          sujet: string
          texte: string
          type: string
        }
        Returns: undefined
      }
      envoyer_expo: {
        Args: {
          destinataire: string
          envois: Json
          origine: string
          titre: string
        }
        Returns: undefined
      }
      envoyer_rappels: { Args: Record<PropertyKey, never>; Returns: number }
      est_contrepartie: { Args: { profil: string }; Returns: boolean }
      est_participant: { Args: { reservation: string }; Returns: boolean }
      est_participant_du_chemin: { Args: { chemin: string }; Returns: boolean }
      etat_de_cloture: {
        Args: { r: Database["public"]["Tables"]["reservations"]["Row"] }
        Returns: Json
      }
      etat_emails: { Args: { depuis: string }; Returns: Json }
      examiner_verification: {
        Args: {
          mode?: string
          motif?: string
          piece?: string
          prestataire: string
          valider: boolean
        }
        Returns: undefined
      }
      exiger: { Args: { permission: string }; Returns: undefined }
      expirer_demandes: { Args: Record<PropertyKey, never>; Returns: number }
      expirer_pieces_identite: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      expirer_reports: { Args: Record<PropertyKey, never>; Returns: number }
      fcfa_texte:
        | { Args: { montant: number }; Returns: string }
        | { Args: { langue: string; montant: number }; Returns: string }
      fermer_une_session: { Args: { session: string }; Returns: undefined }
      fil_ouvert: { Args: { reservation: string }; Returns: boolean }
      fin_creneau: {
        Args: { r: Database["public"]["Tables"]["reservations"]["Row"] }
        Returns: string
      }
      heure_courte:
        | { Args: { h: string }; Returns: string }
        | { Args: { h: string; langue: string }; Returns: string }
      historique_reservation: { Args: { reservation: string }; Returns: Json }
      historique_reservation_page: {
        Args: { apres?: number; limite?: number; reservation: string }
        Returns: Json
      }
      horaires_publies: {
        Args: { jour: string; presta: string }
        Returns: boolean
      }
      html_echappe: { Args: { t: string }; Returns: string }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      jeton_purge_valide: { Args: { jeton: string }; Returns: boolean }
      jour_court:
        | { Args: { d: string }; Returns: string }
        | { Args: { d: string; langue: string }; Returns: string }
      journaliser: {
        Args: {
          acteur?: string
          action: string
          agent?: string
          apres?: Json
          avant?: Json
          ip?: string
          raison?: string
          ressource: string
          ressource_id: string
          resultat?: string
        }
        Returns: undefined
      }
      lancer_purge_fichiers: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      langue_de: { Args: { personne: string }; Returns: string }
      libelle_cible: {
        Args: { cible_id: string; cible_type: string }
        Returns: string
      }
      libelle_serie:
        | { Args: { frequence: string; occurrences: number }; Returns: string }
        | {
            Args: { frequence: string; langue: string; occurrences: number }
            Returns: string
          }
      limites_session: { Args: Record<PropertyKey, never>; Returns: Json }
      litige_actif: { Args: { reservation: string }; Returns: boolean }
      ma_fiche: { Args: Record<PropertyKey, never>; Returns: string }
      mes_blocages: {
        Args: Record<PropertyKey, never>
        Returns: {
          bloque_le: string
          nom: string
          personne: string
        }[]
      }
      mes_conversations: {
        Args: { avant?: string; limite?: number }
        Returns: {
          categorie: string
          client_id: string
          client_nom: string
          created_at: string
          dernier: Json
          dernier_message_at: string
          id: string
          non_lus: number
          prestataire_id: string
          prestataire_nom: string
          prestataire_profil_id: string
        }[]
      }
      mes_demandes_donnees: {
        Args: Record<PropertyKey, never>
        Returns: {
          creee_le: string
          echeance: string
          id: string
          reponse: string
          statut: string
          type: string
        }[]
      }
      mes_litiges: { Args: Record<PropertyKey, never>; Returns: Json }
      mes_reservations: {
        Args: { avant_date?: string; avant_id?: string; limite?: number }
        Returns: {
          acompte_statut: string
          client_id: string
          cloturee_le: string | null
          conversation_id: string | null
          created_at: string
          date_evenement: string
          date_fin: string | null
          declaree_par: string | null
          declaree_terminee_le: string | null
          duree_heures: number | null
          estimation_fcfa: number | null
          estimation_max_fcfa: number | null
          etat_cloture: string
          etat_prestation: string
          heure_debut: string | null
          hors_calendrier: boolean
          id: string
          lieu: string | null
          message: string | null
          nb_personnes: number | null
          options_choisies: NonNullable<Json>
          partage_adresse: boolean
          prestataire_id: string
          prestation_id: string | null
          prestation_mecanique: string | null
          prestation_titre: string | null
          prix_convenu_fcfa: number | null
          quantite: number | null
          rappel_envoye_le: string | null
          reponse_attendue_avant: string
          reponses: NonNullable<Json>
          reponses_libellees: NonNullable<Json>
          serie_frequence: string | null
          serie_id: string | null
          serie_occurrences: number | null
          serie_rang: number | null
          signalee_sans_reponse_le: string | null
          statut: string
          terminee_le: string | null
          type_creneau: string
          updated_at: string
          urgence: boolean
          validation_echeance: string | null
          validation_methode: string | null
          validation_rappel_le: string | null
          validee_le: string | null
          vue_le: string | null
          zone: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "reservations"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      mes_sessions: {
        Args: Record<PropertyKey, never>
        Returns: {
          active_le: string
          adresse: string
          appareil: string
          courante: boolean
          creee_le: string
          id: string
        }[]
      }
      mes_statistiques: {
        Args: { depuis: string; jusqua: string }
        Returns: Json
      }
      moment_reservation: {
        Args: {
          langue: string
          r: Database["public"]["Tables"]["reservations"]["Row"]
        }
        Returns: string
      }
      mon_activite: { Args: Record<PropertyKey, never>; Returns: Json }
      mon_annonce_conditions: {
        Args: Record<PropertyKey, never>
        Returns: {
          corps_en: string
          corps_fr: string
          date_effet: string
          date_version: string
          delai_jours: number
          presentee_le: string
          titre_en: string
          titre_fr: string
          version: string
        }[]
      }
      mon_entreprise: { Args: Record<PropertyKey, never>; Returns: Json }
      mon_litige: { Args: { litige: string }; Returns: Json }
      montant_reservation: {
        Args: { r: Database["public"]["Tables"]["reservations"]["Row"] }
        Returns: number
      }
      motif_contient: { Args: { saisie: string }; Returns: string }
      motif_creneau_refuse: {
        Args: { r: Database["public"]["Tables"]["reservations"]["Row"] }
        Returns: string
      }
      nom_client: { Args: { profil: string }; Returns: string }
      nombre_non_lus: { Args: Record<PropertyKey, never>; Returns: number }
      noter_annonce_conditions: {
        Args: {
          build?: string
          canal: string
          evenement: string
          pour: string
          v: string
        }
        Returns: string
      }
      noter_masquage: {
        Args: { auteur: string; conversation: string; source: string }
        Returns: undefined
      }
      notifier_litige: {
        Args: {
          corps: string
          corps_en: string
          destinataire: string
          reservation: string
          titre: string
          titre_en: string
        }
        Returns: undefined
      }
      notifier_report: {
        Args: {
          destinataire: string
          en: string
          en_titre: string
          fr: string
          fr_titre: string
          r: Database["public"]["Tables"]["reservations"]["Row"]
        }
        Returns: undefined
      }
      numero_masque: { Args: { numero: string }; Returns: string }
      objet_reservation: {
        Args: { r: Database["public"]["Tables"]["reservations"]["Row"] }
        Returns: string
      }
      occupations_du_jour: {
        Args: { jour: string; presta: string; sauf?: string }
        Returns: {
          debut: number
          fin: number
        }[]
      }
      ouvertures_du_jour: {
        Args: { jour: string; presta: string }
        Returns: {
          debut: number
          fin: number
        }[]
      }
      ouvrir_conversation: { Args: { prestataire: string }; Returns: string }
      ouvrir_litige: {
        Args: { description: string; motif: string; reservation: string }
        Returns: string
      }
      parametre_entier: {
        Args: { cle: string; defaut: number }
        Returns: number
      }
      participe_conversation: {
        Args: { conversation: string }
        Returns: boolean
      }
      partie_du_litige: { Args: { litige: string }; Returns: boolean }
      permission_de: {
        Args: { permission: string; personne: string }
        Returns: boolean
      }
      peut_cloturer: { Args: { reservation: string }; Returns: Json }
      peut_lire_adresse: { Args: { reservation: string }; Returns: boolean }
      photo_de_son_profil: {
        Args: { proprietaire: string; url: string }
        Returns: boolean
      }
      photos_de_notre_stockage: { Args: { urls: string[] }; Returns: boolean }
      photos_de_sa_fiche: {
        Args: { proprietaire: string; urls: string[] }
        Returns: boolean
      }
      piece_consultee: { Args: { objet: string }; Returns: boolean }
      piece_publiee: {
        Args: { bucket: string; chemin: string }
        Returns: boolean
      }
      pousser: {
        Args: {
          corps: string
          destinataire: string
          donnees?: Json
          titre: string
        }
        Returns: undefined
      }
      preavis_report: {
        Args: { r: Database["public"]["Tables"]["reservations"]["Row"] }
        Returns: number
      }
      preparer_suppression_compte: { Args: { personne: string }; Returns: Json }
      prestataires_stats_calculer: {
        Args: { presta: string }
        Returns: undefined
      }
      proposer_devis: {
        Args: {
          lignes: Json
          message?: string
          reservation: string
          validite_jours?: number
        }
        Returns: string
      }
      proposer_report: {
        Args: {
          message?: string
          nouvelle_date: string
          nouvelle_heure?: string
          portee?: string
          reservation: string
        }
        Returns: string
      }
      purger_appareils_invalides: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      purger_donnees_conservees: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      push_souhaite: {
        Args: { categorie: string; personne: string }
        Returns: boolean
      }
      raisons_de_ne_pas_cloturer: {
        Args: { r: Database["public"]["Tables"]["reservations"]["Row"] }
        Returns: string[]
      }
      rechercher_prestataires: {
        Args: {
          budget_max?: number
          categorie?: string
          dispo_seulement?: boolean
          jour?: string
          limite?: number
          note_min?: number
          region?: string
          terme?: string
          urgence?: boolean
          zone?: string
        }
        Returns: {
          a_partir_de_fcfa: number
          etat_jour: string
          horaires_publies: boolean
          id: string
          metier: string
          nb_avis: number
          nom_entreprise: string
          note_moyenne: number
          photo: string
          quartier: string
          region: string
          slug: string
          ville: string
        }[]
      }
      relancer_prestataires: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      reperer_pieces_orphelines: {
        Args: { deposees_depuis?: string }
        Returns: number
      }
      repondre_devis: {
        Args: { accepter: boolean; proposition: string }
        Returns: undefined
      }
      repondre_litige: {
        Args: { contenu: string; litige: string; piece?: string }
        Returns: undefined
      }
      repondre_report: {
        Args: { accepter: boolean; report: string }
        Returns: undefined
      }
      resume_creneau:
        | {
            Args: { r: Database["public"]["Tables"]["reservations"]["Row"] }
            Returns: string
          }
        | {
            Args: {
              langue: string
              r: Database["public"]["Tables"]["reservations"]["Row"]
            }
            Returns: string
          }
      retirer_report: { Args: { report: string }; Returns: undefined }
      role_dans_reservation: {
        Args: {
          qui: string
          r: Database["public"]["Tables"]["reservations"]["Row"]
        }
        Returns: string
      }
      sans_accent: { Args: { t: string }; Returns: string }
      sans_coordonnees: { Args: { t: string }; Returns: string }
      saturations_du_jour: {
        Args: { jour: string; presta: string; sauf?: string }
        Returns: {
          debut: number
          fin: number
        }[]
      }
      second_facteur_valide: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      selon_langue: {
        Args: { en: string; fr: string; langue: string }
        Returns: string
      }
      seo_fiches: {
        Args: Record<PropertyKey, never>
        Returns: {
          famille: string
          maj: string
          metier: string
          region: string
          slug: string
        }[]
      }
      session_ouverte: { Args: Record<PropertyKey, never>; Returns: boolean }
      signaler: {
        Args: {
          cible_id: string
          cible_type: string
          details?: string
          motif: string
        }
        Returns: string
      }
      signaler_demandes_sans_reponse: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      signaler_erreur: {
        Args: {
          adresse?: string
          message: string
          pile?: string
          plateforme?: string
          source: string
          version?: string
        }
        Returns: undefined
      }
      signature_avis: {
        Args: { avis: string }
        Returns: {
          initiales: string
          prenom: string
        }[]
      }
      slug_fiche_libre: {
        Args: { fiche: string; nom: string; region: string }
        Returns: string
      }
      slugifier: { Args: { t: string }; Returns: string }
      soumettre_verification: { Args: { piece?: string }; Returns: undefined }
      suivre_envois_push: { Args: Record<PropertyKey, never>; Returns: number }
      superviser: { Args: Record<PropertyKey, never>; Returns: undefined }
      tete_de_serie: {
        Args: { r: Database["public"]["Tables"]["reservations"]["Row"] }
        Returns: boolean
      }
      texte_erreur_masque: {
        Args: { longueur: number; t: string }
        Returns: string
      }
      textes_bornes: {
        Args: { maxi: number; valeurs: string[] }
        Returns: boolean
      }
      valider_prestation: { Args: { reservation: string }; Returns: Json }
      verifier_chaine_reservation: {
        Args: { reservation: string }
        Returns: Json
      }
      verifier_cloture: { Args: { reservation: string }; Returns: Json }
      verifier_session: { Args: Record<PropertyKey, never>; Returns: undefined }
      voit_la_reservation: {
        Args: { r: Database["public"]["Tables"]["reservations"]["Row"] }
        Returns: boolean
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const
