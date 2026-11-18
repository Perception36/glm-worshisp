import { useColorScheme } from 'react-native';

// Systeme de themes de GLM Worship.
// Un theme est un simple objet de donnees : les ecrans lisent les couleurs
// par leur nom via useTheme(), sans jamais ecrire de couleur en dur.
// Plus tard, un themeStore pourra ajouter / supprimer des themes sans toucher aux ecrans.

export type ThemeMode = 'dark' | 'light';

export interface ThemeColors {
  background: string;
  card: string;
  cardElevated: string;
  border: string;
  primary: string;       // or / flamme
  onPrimary: string;     // texte sur fond primary (sombre pour bien lire)
  flame: [string, string, string]; // degrade de la flamme du logo
  accent: string;        // violet GLM
  accentSoft: string;    // violet clair (texte, icones)
  text: string;
  textSecondary: string;
  danger: string;
  success: string;
}

export interface Theme {
  id: string;
  name: string;
  mode: ThemeMode;
  builtIn: boolean;      // un theme integre ne peut pas etre supprime
  colors: ThemeColors;
}

export const radius = { sm: 8, md: 14, lg: 20, pill: 999 } as const;
export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;

export const glmFlamme: Theme = {
  id: 'glm-flamme',
  name: 'GLM Flamme',
  mode: 'dark',
  builtIn: true,
  colors: {
    background: '#14121A',
    card: '#1E1A27',
    cardElevated: '#272233',
    border: '#332D40',
    primary: '#F5A524',
    onPrimary: '#1A1206',
    flame: ['#FFC93C', '#F58220', '#E8431B'],
    accent: '#8B4797',
    accentSoft: '#B879C6',
    text: '#F6F2FA',
    textSecondary: '#A9A1B8',
    danger: '#FF6B6B',
    success: '#4ADE80',
  },
};

export const glmAube: Theme = {
  id: 'glm-aube',
  name: 'GLM Aube',
  mode: 'light',
  builtIn: true,
  colors: {
    background: '#FBF8FD',
    card: '#FFFFFF',
    cardElevated: '#F3EDF7',
    border: '#E4DBEA',
    primary: '#7A3A87',
    onPrimary: '#FFFFFF',
    flame: ['#FFC93C', '#F58220', '#E8431B'],
    accent: '#F5A524',
    accentSoft: '#8B4797',
    text: '#1E1A27',
    textSecondary: '#6B6378',
    danger: '#D93F3F',
    success: '#1F9D55',
  },
};

export const builtInThemes: Theme[] = [glmFlamme, glmAube];
export const defaultTheme = glmFlamme;

/**
 * Suit le reglage du telephone : mode clair -> GLM Aube, mode sombre -> GLM Flamme.
 * Plus tard : un themeStore pourra permettre un choix manuel.
 */
export function useTheme(): Theme {
  const scheme = useColorScheme();
  return scheme === 'light' ? glmAube : glmFlamme;
}