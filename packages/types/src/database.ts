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
      appareils: {
        Row: {
          created_at: string
          jeton: string
          plateforme: string
          profil_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          jeton: string
          plateforme: string
          profil_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          jeton?: string
          plateforme?: string
          profil_id?: string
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
      categories: {
        Row: {
          created_at: string
          gabarit: Json
          hint: string | null
          id: string
          key: string
          label: string
          parent_id: string | null
          sort_order: number
        }
        Insert: {
          created_at?: string
          gabarit?: Json
          hint?: string | null
          id?: string
          key: string
          label: string
          parent_id?: string | null
          sort_order?: number
        }
        Update: {
          created_at?: string
          gabarit?: Json
          hint?: string | null
          id?: string
          key?: string
          label?: string
          parent_id?: string | null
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
      prestataires: {
        Row: {
          a_partir_de_fcfa: number | null
          capacite: number
          category_id: string
          cover_image_url: string | null
          created_at: string
          description: string | null
          id: string
          nom_entreprise: string
          photos: string[]
          profil_id: string
          quartier: string | null
          recherche_texte: string | null
          recherche_zone: string | null
          region: string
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
          nom_entreprise: string
          photos?: string[]
          profil_id: string
          quartier?: string | null
          recherche_texte?: string | null
          recherche_zone?: string | null
          region?: string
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
          nom_entreprise?: string
          photos?: string[]
          profil_id?: string
          quartier?: string | null
          recherche_texte?: string | null
          recherche_zone?: string | null
          region?: string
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
          champs: Json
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
          champs?: Json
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
          champs?: Json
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
          created_at: string
          id: string
          nom_complet: string | null
          role: string
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          id: string
          nom_complet?: string | null
          role?: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          id?: string
          nom_complet?: string | null
          role?: string
          updated_at?: string
        }
        Relationships: []
      }
      profils_contact: {
        Row: {
          profil_id: string
          telephone: string | null
          updated_at: string
        }
        Insert: {
          profil_id: string
          telephone?: string | null
          updated_at?: string
        }
        Update: {
          profil_id?: string
          telephone?: string | null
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
      propositions: {
        Row: {
          created_at: string
          id: string
          lignes: Json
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
          lignes: Json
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
          lignes?: Json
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
          code: string
          nom: string
          sort_order: number
        }
        Insert: {
          code: string
          nom: string
          sort_order: number
        }
        Update: {
          code?: string
          nom?: string
          sort_order?: number
        }
        Relationships: []
      }
      reservations: {
        Row: {
          acompte_statut: string
          client_id: string
          conversation_id: string | null
          created_at: string
          date_evenement: string
          date_fin: string | null
          duree_heures: number | null
          estimation_fcfa: number | null
          estimation_max_fcfa: number | null
          heure_debut: string | null
          hors_calendrier: boolean
          id: string
          lieu: string | null
          message: string | null
          nb_personnes: number | null
          options_choisies: Json
          prestataire_id: string
          prestation_id: string | null
          prestation_mecanique: string | null
          prestation_titre: string | null
          prix_convenu_fcfa: number | null
          quantite: number | null
          reponse_attendue_avant: string
          reponses: Json
          reponses_libellees: Json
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
          vue_le: string | null
        }
        Insert: {
          acompte_statut?: string
          client_id: string
          conversation_id?: string | null
          created_at?: string
          date_evenement: string
          date_fin?: string | null
          duree_heures?: number | null
          estimation_fcfa?: number | null
          estimation_max_fcfa?: number | null
          heure_debut?: string | null
          hors_calendrier?: boolean
          id?: string
          lieu?: string | null
          message?: string | null
          nb_personnes?: number | null
          options_choisies?: Json
          prestataire_id: string
          prestation_id?: string | null
          prestation_mecanique?: string | null
          prestation_titre?: string | null
          prix_convenu_fcfa?: number | null
          quantite?: number | null
          reponse_attendue_avant?: string
          reponses?: Json
          reponses_libellees?: Json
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
          vue_le?: string | null
        }
        Update: {
          acompte_statut?: string
          client_id?: string
          conversation_id?: string | null
          created_at?: string
          date_evenement?: string
          date_fin?: string | null
          duree_heures?: number | null
          estimation_fcfa?: number | null
          estimation_max_fcfa?: number | null
          heure_debut?: string | null
          hors_calendrier?: boolean
          id?: string
          lieu?: string | null
          message?: string | null
          nb_personnes?: number | null
          options_choisies?: Json
          prestataire_id?: string
          prestation_id?: string | null
          prestation_mecanique?: string | null
          prestation_titre?: string | null
          prix_convenu_fcfa?: number | null
          quantite?: number | null
          reponse_attendue_avant?: string
          reponses?: Json
          reponses_libellees?: Json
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
          vue_le?: string | null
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
      verifications: {
        Row: {
          created_at: string
          examinee_le: string | null
          examinee_par: string | null
          motif_refus: string | null
          prestataire_id: string
          soumise_le: string | null
          statut: string
        }
        Insert: {
          created_at?: string
          examinee_le?: string | null
          examinee_par?: string | null
          motif_refus?: string | null
          prestataire_id: string
          soumise_le?: string | null
          statut?: string
        }
        Update: {
          created_at?: string
          examinee_le?: string | null
          examinee_par?: string | null
          motif_refus?: string | null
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
      calendrier_prestataire: {
        Args: { au: string; du: string; presta: string }
        Returns: {
          etat: string
          jour: string
          occupations: Json
          ouvertures: Json
        }[]
      }
      cloturer_prestations: { Args: never; Returns: number }
      conversation_de: {
        Args: { client: string; prestataire: string }
        Returns: string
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
      decaler_serie: {
        Args: { frequence: string; jour: string; rang: number }
        Returns: string
      }
      dossier_modifiable: { Args: { prestataire: string }; Returns: boolean }
      dossiers_a_examiner: {
        Args: never
        Returns: {
          categorie: string
          nb_pieces: number
          nom_entreprise: string
          prestataire_id: string
          soumise_le: string
          ville: string
        }[]
      }
      est_contrepartie: { Args: { profil: string }; Returns: boolean }
      est_participant: { Args: { reservation: string }; Returns: boolean }
      est_participant_du_chemin: { Args: { chemin: string }; Returns: boolean }
      examiner_verification: {
        Args: { motif?: string; prestataire: string; valider: boolean }
        Returns: undefined
      }
      fcfa_texte: { Args: { montant: number }; Returns: string }
      fil_ouvert: { Args: { reservation: string }; Returns: boolean }
      fin_creneau: {
        Args: { r: Database["public"]["Tables"]["reservations"]["Row"] }
        Returns: string
      }
      heure_courte: { Args: { h: string }; Returns: string }
      is_admin: { Args: never; Returns: boolean }
      jour_court: { Args: { d: string }; Returns: string }
      libelle_serie: {
        Args: { frequence: string; occurrences: number }
        Returns: string
      }
      ma_fiche: { Args: never; Returns: string }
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
      mes_reservations: {
        Args: { avant_date?: string; avant_id?: string; limite?: number }
        Returns: {
          acompte_statut: string
          client_id: string
          conversation_id: string | null
          created_at: string
          date_evenement: string
          date_fin: string | null
          duree_heures: number | null
          estimation_fcfa: number | null
          estimation_max_fcfa: number | null
          heure_debut: string | null
          hors_calendrier: boolean
          id: string
          lieu: string | null
          message: string | null
          nb_personnes: number | null
          options_choisies: Json
          prestataire_id: string
          prestation_id: string | null
          prestation_mecanique: string | null
          prestation_titre: string | null
          prix_convenu_fcfa: number | null
          quantite: number | null
          reponse_attendue_avant: string
          reponses: Json
          reponses_libellees: Json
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
          vue_le: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "reservations"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      nombre_non_lus: { Args: never; Returns: number }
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
      participe_conversation: {
        Args: { conversation: string }
        Returns: boolean
      }
      photos_de_notre_stockage: { Args: { urls: string[] }; Returns: boolean }
      pousser: {
        Args: {
          corps: string
          destinataire: string
          donnees?: Json
          titre: string
        }
        Returns: undefined
      }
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
      purger_appareils_invalides: { Args: never; Returns: number }
      rechercher_prestataires: {
        Args: {
          budget_max?: number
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
          id: string
          metier: string
          nb_avis: number
          nom_entreprise: string
          note_moyenne: number
          photo: string
          quartier: string
          region: string
          ville: string
        }[]
      }
      repondre_devis: {
        Args: { accepter: boolean; proposition: string }
        Returns: undefined
      }
      resume_creneau: {
        Args: { r: Database["public"]["Tables"]["reservations"]["Row"] }
        Returns: string
      }
      sans_accent: { Args: { t: string }; Returns: string }
      saturations_du_jour: {
        Args: { jour: string; presta: string; sauf?: string }
        Returns: {
          debut: number
          fin: number
        }[]
      }
      signaler_demandes_sans_reponse: { Args: never; Returns: number }
      soumettre_verification: { Args: never; Returns: undefined }
      textes_bornes: {
        Args: { maxi: number; valeurs: string[] }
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
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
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
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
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
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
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

