/** The same names Klini Web and MezclasPro use, for the codes that arrive without one. */
const labels: Record<string, string> = {
  requested: 'Registrada', pending: 'Pendiente', received: 'Pendiente', materialized: 'Pendiente', accepted: 'Aprobada', authorized: 'Aprobada', approved: 'Aprobada',
  dispensed: 'Dispensada', preparing: 'Preparada', ready: 'Inspeccionada', in_route: 'En ruta', delivered: 'Entregada', completed: 'Entregada',
  rejected: 'No aprobada', cancelled: 'Cancelada', materialization_failed: 'Error de integración',
  queued: 'En espera de envío', synced: 'Enviada', sent: 'Enviada', failed: 'Envío no confirmado',
};

export const statusLabel = (code: string) => labels[code] ?? 'Estado actualizado';
