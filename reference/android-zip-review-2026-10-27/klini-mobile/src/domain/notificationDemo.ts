import { addDays, parseDate, todayISO, toISO } from './dates';

export type NotificationDemo = Readonly<{
  id: string;
  title: string;
  summary: string;
  detail: string;
  icon: string;
  date: string;
  time: string;
  received?: boolean;
}>;

export type Inbox = Readonly<{ notices: readonly NotificationDemo[]; hasNew: boolean }>;

/** Acknowledging the list and opening an individual notice are independent actions. */
export function updateInbox(inbox: Inbox, notice: NotificationDemo | 'seen'): Inbox {
  if (notice === 'seen') return inbox.hasNew ? { ...inbox, hasNew: false } : inbox;
  if (inbox.notices.some(item => item.id === notice.id)) return inbox;
  return { notices: [notice, ...inbox.notices].slice(0, 100), hasNew: true };
}

/** Never copy clinical details or untrusted notification payloads into the inbox. */
export function receivedNotice(id: string, delivered: Date, reminder = false): NotificationDemo {
  const time = [delivered.getHours(), delivered.getMinutes()].map(n => String(n).padStart(2, '0')).join(':');
  return {
    id, received: true, date: toISO(delivered), time, icon: 'notifications-outline',
    title: reminder ? 'Recordatorio de Klini' : 'Notificación de Klini',
    summary: reminder ? 'Alerta de medicamento' : 'Aviso recibido en este dispositivo',
    detail: reminder ? 'Puedes consultar tus recordatorios en Archivo → Alertas.' : 'Recibiste un aviso de Klini en este dispositivo.',
  };
}

/** Local examples for interface review, independent of appointments, orders and wallet state. */
export function createNotificationDemo(anchor = todayISO()): readonly NotificationDemo[] {
  const eventDate = (days: number) => parseDate(addDays(anchor, days))
    .toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' });
  return [
    { id: 'appointment-scheduled', title: 'Consulta agendada', summary: 'Consultorio Roma',
      detail: `Se agendó una consulta de demostración para el ${eventDate(2)} a las 10:30 h, en Consultorio Roma. Folio de ejemplo DEMO-C101.`,
      icon: 'calendar', date: anchor, time: '12:20' },
    { id: 'appointment-cancelled', title: 'Consulta cancelada', summary: 'Folio DEMO-C098',
      detail: `La consulta de demostración del ${eventDate(1)} a las 09:00 h fue cancelada. Folio de ejemplo DEMO-C098. No se modifica ninguna cita del calendario.`,
      icon: 'close-circle-outline', date: anchor, time: '11:45' },
    { id: 'order-progress', title: 'Pedido en curso', summary: 'Preparando tu pedido',
      detail: 'El pedido de demostración DEMO-P203 está en preparación con el distribuidor de ejemplo. Este aviso permite revisar el diseño del estado En curso.',
      icon: 'bag-handle-outline', date: anchor, time: '10:30' },
    { id: 'order-shipped', title: 'Pedido enviado', summary: 'En camino · DEMO-P202',
      detail: `El pedido de demostración DEMO-P202 salió del distribuidor de ejemplo. Su entrega estimada es el ${eventDate(1)}. No contiene una guía de seguimiento real.`,
      icon: 'cube-outline', date: addDays(anchor, -1), time: '18:20' },
    { id: 'order-delivered', title: 'Pedido entregado', summary: 'Entregado · DEMO-P201',
      detail: 'Se registró una entrega de demostración para el pedido DEMO-P201. El estado mostrado es Entregado y no corresponde a una compra o entrega real.',
      icon: 'checkmark-circle-outline', date: addDays(anchor, -1), time: '16:35' },
    { id: 'procedure-scheduled', title: 'Procedimiento agendado', summary: 'Hospital San Gabriel',
      detail: `Se programó un procedimiento de demostración para el ${eventDate(7)} a las 08:00 h, en Hospital San Gabriel. Folio de ejemplo DEMO-Q015. No reserva un servicio hospitalario real.`,
      icon: 'medical-outline', date: addDays(anchor, -1), time: '12:10' },
    { id: 'wallet-movement', title: 'Movimiento de billetera', summary: 'Recarga · $200 MXN',
      detail: 'Movimiento de demostración: recarga de $200 MXN con folio DEMO-B087. Es un aviso local para revisar la interfaz y no modifica el saldo de tu billetera.',
      icon: 'wallet', date: addDays(anchor, -2), time: '08:05' },
  ];
}

export function notificationDateLabel(date: string, anchor = todayISO()): string {
  if (date === anchor) return 'Hoy';
  if (date === addDays(anchor, -1)) return 'Ayer';
  return parseDate(date).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' });
}
