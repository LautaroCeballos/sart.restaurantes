export type FoodShape = 'steak' | 'bowl' | 'sushi' | 'dessert' | 'drink' | 'plate';

export type AllergenCode =
  | 'gluten'
  | 'lactose'
  | 'crustaceos'
  | 'ovos'
  | 'peixe'
  | 'amendoim'
  | 'soja'
  | 'castanhas'
  | 'sesamo';

export type DietTag =
  | 'vegano'
  | 'vegetariano'
  | 'sem-gluten'
  | 'sem-lactose'
  | 'picante'
  | 'novo';

export interface Table {
  id: string;
  number: number;
  label: string;
  seats: number;
}

export interface Restaurant {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  address: string;
  city: string;
  phone: string;
  whatsapp: string;
  instagram?: string;
  hours: string;
  tables: Table[];
}

export interface Category {
  id: string;
  restaurantId: string;
  name: string;
  order: number;
}

export interface Dish {
  id: string;
  restaurantId: string;
  categoryId: string;
  slug: string;
  name: string;
  description: string;
  priceCents: number;
  emoji: string;
  tags: DietTag[];
  allergens: AllergenCode[];
  hologram: {
    shape: FoodShape;
    color: string;
  };
  available: boolean;
  featured?: boolean;
  pairing?: string;
}

export interface MenuSection {
  category: Category;
  dishes: Dish[];
}
