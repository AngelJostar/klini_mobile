import type { PharmacyOrder } from './pharmacy';
import type { RemotePharmacyOrder } from '../services/pharmacy-api';

export type PharmacyPurchase = PharmacyOrder | RemotePharmacyOrder;
export type DemoDelivery = { id: string; destination: string; item: string } & (
  | { status: 'en-route'; minutes: number; courier: string; route: 'roma' | 'condesa' }
  | { status: 'preparing' }
  | { status: 'delivered'; date: string }
);

// Display-only samples. Never insert these in a cart, a profile or the pharmacy API.
const samples: readonly DemoDelivery[] = [
  { id: '2048', status: 'en-route', minutes: 12, courier: 'Diego R.', route: 'roma',
    destination: 'Casa · Roma Norte', item: 'Protector solar FPS 50' },
  { id: '2047', status: 'en-route', minutes: 24, courier: 'Mariana L.', route: 'condesa',
    destination: 'Casa · Roma Norte', item: 'Gel limpiador' },
  { id: '2046', status: 'preparing', destination: 'Casa · Roma Norte', item: 'Tiras de glucosa' },
  { id: '2039', status: 'delivered', date: '22 dic 2026', destination: 'Casa · Roma Norte', item: 'Gel limpiador' },
  { id: '2024', status: 'delivered', date: '14 dic 2026', destination: 'Casa · Roma Norte', item: 'Protector solar FPS 50' },
  { id: '2016', status: 'delivered', date: '5 dic 2026', destination: 'Casa · Roma Norte', item: 'Tiras de glucosa' },
];

export type DeliveryRow = {
  id: string;
  status: 'en-route' | 'preparing' | 'delivered' | 'cancelled' | 'pending';
  summary: string;
} & ({ sample: DemoDelivery } | { purchase: PharmacyPurchase });

function purchaseRow(purchase: PharmacyPurchase): DeliveryRow {
  const { id, status } = purchase;
  if (status === 'delivered') {
    const date = new Date(purchase.createdAt).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' });
    return { purchase, id, status, summary: date };
  }
  if (status === 'cancelled' || status === 'canceled') return { purchase, id, status: 'cancelled', summary: 'Cancelado' };
  if (status === 'preparing') return { purchase, id, status, summary: 'En preparación' };
  if (status === 'in_transit' || status === 'shipped' || status === 'out_for_delivery') {
    return { purchase, id, status: 'en-route', summary: 'En camino' };
  }
  return { purchase, id, status: 'pending', summary: status === 'submitted' ? 'Solicitud enviada' : status };
}

export function deliveryRows(purchases: readonly PharmacyPurchase[], demo: boolean): DeliveryRow[] {
  const rows = purchases.map(purchaseRow);
  if (!demo) return rows;
  const existing = new Set(rows.map(row => row.id));
  for (const sample of samples) {
    if (existing.has(sample.id)) continue;
    const summary = sample.status === 'delivered' ? sample.date
      : sample.status === 'preparing' ? 'En preparación' : `En camino · ${sample.minutes} min`;
    rows.push({ id: sample.id, status: sample.status, summary, sample });
  }
  return rows;
}
