import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { useTheme } from '../theme';

export type NomIcone = ComponentProps<typeof Ionicons>['name'];

interface IconeProps {
  nom: NomIcone;
  taille?: number;
  couleur?: string;
}

/**
 * Famille d'icônes unique. Convention de la maquette : contour à l'état
 * inactif, plein à l'état actif — c'est le remplissage, pas la couleur seule,
 * qui signale la sélection.
 */
export function Icone({ nom, taille = 20, couleur }: IconeProps) {
  const { c } = useTheme();
  return <Ionicons name={nom} size={taille} color={couleur ?? c.texteSecondaire} />;
}
