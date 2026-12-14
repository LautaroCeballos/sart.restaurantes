import type { AllergenCode, DietTag } from './types';

export const allergenLabels: Record<AllergenCode, string> = {
  gluten: 'Glúten',
  lactose: 'Leite',
  crustaceos: 'Crustáceos',
  ovos: 'Ovos',
  peixe: 'Peixe',
  amendoim: 'Amendoim',
  soja: 'Soja',
  castanhas: 'Castanhas',
  sesamo: 'Gergelim',
};

export const dietLabels: Record<DietTag, string> = {
  vegano: 'Vegano',
  vegetariano: 'Vegetariano',
  'sem-gluten': 'Sem glúten',
  'sem-lactose': 'Sem lactose',
  picante: 'Picante',
  novo: 'Novo',
};
