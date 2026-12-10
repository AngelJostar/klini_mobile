import { DEMO_PRODUCTS, getPharmacyOffers, type Product } from './pharmacy';

export type PharmacyDemoImageKey = 'sunscreen' | 'cleanser' | 'glucose' | 'medicine';
const imageKeys: Record<string, PharmacyDemoImageKey> = {
  'demo-sunscreen': 'sunscreen', 'demo-cleanser': 'cleanser',
  'demo-glucose': 'glucose', 'demo-medicine': 'medicine',
};
/** Only known local demo offers get bundled illustration assets. Live catalog images remain authoritative. */
export function pharmacyDemoImageKey(product: Pick<Product, 'id' | 'catalogItemId'>, demo: boolean): PharmacyDemoImageKey | undefined {
  if (!demo) return undefined;
  const match = DEMO_PRODUCTS.find(item => item.id === product.id || item.offers?.some(offer => offer.id === product.id));
  return match && (!product.catalogItemId || product.catalogItemId === match.id) ? imageKeys[match.id] : undefined;
}
/** Advertise only prices that can actually be selected in the seller popup. */
export function pharmacyLowestPriceCents(product: Product): number | undefined {
  return getPharmacyOffers(product).reduce<number | undefined>((lowest, offer) => (
    lowest === undefined || offer.priceCents < lowest ? offer.priceCents : lowest
  ), undefined);
}
