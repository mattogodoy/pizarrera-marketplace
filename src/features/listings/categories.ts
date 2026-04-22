export const PRODUCT_CATEGORIES = [
  'FURNITURE',
  'APPLIANCES',
  'ELECTRONICS',
  'COMPUTING',
  'CLOTHING',
  'TOOLS',
  'TOYS',
  'BOOKS',
  'OTHER',
] as const;

export const SERVICE_CATEGORIES = [
  'GARDENING',
  'ELECTRICAL_PLUMBING',
  'CLEANING',
  'REPAIRS',
  'CARE',
  'OTHER',
] as const;

export type ProductCategory = typeof PRODUCT_CATEGORIES[number];
export type ServiceCategory = typeof SERVICE_CATEGORIES[number];
export type ListingKind = 'product' | 'service';

export function isValidCategoryForKind(category: string, kind: ListingKind): boolean {
  const list: readonly string[] = kind === 'product' ? PRODUCT_CATEGORIES : SERVICE_CATEGORIES;
  return list.includes(category);
}

export function categoriesFor(kind: ListingKind): readonly string[] {
  return kind === 'product' ? PRODUCT_CATEGORIES : SERVICE_CATEGORIES;
}
