export type HospitalParameterDevice = Readonly<{ name: string; detail: string; unit: string }>;
export type HospitalEquipmentKind = 'cpap' | 'bpap' | 'incubator' | 'bed';
export type HospitalParameterDefinition = Readonly<{
  kind: string;
  label: string;
  title: string;
  unit: string;
  measurementUnit: string;
  icon: string;
  equipmentSummary: string;
  equipmentIds: readonly HospitalEquipmentKind[];
  devices: readonly HospitalParameterDevice[];
}>;

/** Reference capabilities supplied for the demo. This catalogue does not connect equipment or generate readings. */
export const HOSPITAL_PARAMETERS = [
  {
    kind: 'oxygen', label: 'Saturación de oxígeno (SpO₂)', title: 'Saturación de oxígeno (SpO₂)', unit: '%', measurementUnit: '%', icon: 'water-outline',
    equipmentSummary: 'CPAP, BPAP o incubadora con oxímetro', equipmentIds: ['cpap', 'bpap', 'incubator'],
    devices: [
      { name: 'CPAP', detail: 'Con oxímetro', unit: '%' },
      { name: 'BPAP', detail: 'Con oxímetro', unit: '%' },
      { name: 'Incubadora neonatal', detail: 'Con oxímetro', unit: '%' },
    ],
  },
  {
    kind: 'pulse', label: 'Pulso', title: 'Pulso', unit: 'lpm', measurementUnit: 'latidos/min', icon: 'pulse-outline',
    equipmentSummary: 'CPAP, BPAP o incubadora con oxímetro', equipmentIds: ['cpap', 'bpap', 'incubator'],
    devices: [
      { name: 'CPAP', detail: 'Con oxímetro', unit: 'latidos/min' },
      { name: 'BPAP', detail: 'Con oxímetro', unit: 'latidos/min' },
      { name: 'Incubadora neonatal', detail: 'Con oxímetro', unit: 'latidos/min' },
    ],
  },
  {
    kind: 'heart-rate', label: 'Frecuencia cardiaca', title: 'Frecuencia cardiaca', unit: 'lpm', measurementUnit: 'latidos/min', icon: 'heart-outline',
    equipmentSummary: 'Cama inteligente con sensor cardiaco', equipmentIds: ['bed'],
    devices: [{ name: 'Cama hospitalaria inteligente', detail: 'Con sensor cardiaco', unit: 'latidos/min' }],
  },
  {
    kind: 'respiratory-rate', label: 'Frecuencia respiratoria', title: 'Frecuencia respiratoria', unit: 'resp/min', measurementUnit: 'respiraciones/min', icon: 'pulse-outline',
    equipmentSummary: 'BPAP o cama con sensor respiratorio', equipmentIds: ['bpap', 'bed'],
    devices: [
      { name: 'BPAP', detail: 'Monitoreo de frecuencia respiratoria', unit: 'respiraciones/min' },
      { name: 'Cama hospitalaria inteligente', detail: 'Con sensor respiratorio', unit: 'respiraciones/min' },
    ],
  },
  {
    kind: 'ahi', label: 'Índice de apneas e hipopneas', title: 'Índice de apneas e hipopneas durante la terapia', unit: 'eventos/h', measurementUnit: 'eventos/h', icon: 'analytics-outline',
    equipmentSummary: 'CPAP o BPAP con detección de eventos', equipmentIds: ['cpap', 'bpap'],
    devices: [
      { name: 'CPAP', detail: 'Con detección de eventos durante la terapia', unit: 'eventos/h' },
      { name: 'BPAP', detail: 'Con detección de eventos durante la terapia', unit: 'eventos/h' },
    ],
  },
  {
    kind: 'tidal-volume', label: 'Volumen corriente', title: 'Volumen corriente', unit: 'mL/resp', measurementUnit: 'mL por respiración', icon: 'trending-up-outline',
    equipmentSummary: 'BPAP con monitoreo ventilatorio', equipmentIds: ['bpap'],
    devices: [{ name: 'BPAP', detail: 'Con monitoreo ventilatorio', unit: 'mL por respiración' }],
  },
  {
    kind: 'minute-ventilation', label: 'Ventilación minuto', title: 'Ventilación minuto', unit: 'L/min', measurementUnit: 'L/min', icon: 'swap-horizontal-outline',
    equipmentSummary: 'BPAP con monitoreo ventilatorio', equipmentIds: ['bpap'],
    devices: [{ name: 'BPAP', detail: 'Con monitoreo ventilatorio', unit: 'L/min' }],
  },
  {
    kind: 'inspiratory-time', label: 'Tiempo inspiratorio', title: 'Tiempo inspiratorio', unit: 's', measurementUnit: 'segundos', icon: 'time-outline',
    equipmentSummary: 'BPAP con monitoreo ventilatorio', equipmentIds: ['bpap'],
    devices: [{ name: 'BPAP', detail: 'Con monitoreo ventilatorio', unit: 'segundos' }],
  },
  {
    kind: 'ie-ratio', label: 'Relación inspiración/espiración', title: 'Relación inspiración/espiración (I:E)', unit: 'I:E', measurementUnit: 'I:E', icon: 'swap-horizontal-outline',
    equipmentSummary: 'BPAP con monitoreo ventilatorio', equipmentIds: ['bpap'],
    devices: [{ name: 'BPAP', detail: 'Con monitoreo ventilatorio', unit: 'I:E' }],
  },
  {
    kind: 'trunk-temperature', label: 'Temperatura de la piel del tronco', title: 'Temperatura de la piel del tronco', unit: '°C', measurementUnit: '°C', icon: 'thermometer-outline',
    equipmentSummary: 'Incubadora neonatal · sonda central', equipmentIds: ['incubator'],
    devices: [{ name: 'Incubadora neonatal', detail: 'Con sonda cutánea central', unit: '°C' }],
  },
  {
    kind: 'extremity-temperature', label: 'Temperatura de la piel de una extremidad', title: 'Temperatura de la piel de una extremidad', unit: '°C', measurementUnit: '°C', icon: 'thermometer-outline',
    equipmentSummary: 'Incubadora neonatal · sonda periférica', equipmentIds: ['incubator'],
    devices: [{ name: 'Incubadora neonatal', detail: 'Con sonda cutánea periférica', unit: '°C' }],
  },
  {
    kind: 'weight', label: 'Peso corporal', title: 'Peso corporal', unit: 'g / kg', measurementUnit: 'g / kg', icon: 'scale-outline',
    equipmentSummary: 'Incubadora o cama con báscula', equipmentIds: ['incubator', 'bed'],
    devices: [
      { name: 'Incubadora neonatal', detail: 'Con báscula', unit: 'g' },
      { name: 'Cama hospitalaria', detail: 'Con báscula', unit: 'kg' },
    ],
  },
] as const satisfies readonly HospitalParameterDefinition[];

export type HospitalParameterKind = typeof HOSPITAL_PARAMETERS[number]['kind'];

export function filterHospitalParameters(equipment: HospitalEquipmentKind | 'all' = 'all'): readonly (typeof HOSPITAL_PARAMETERS)[number][] {
  return equipment === 'all' ? HOSPITAL_PARAMETERS : HOSPITAL_PARAMETERS.filter(parameter => (parameter.equipmentIds as readonly HospitalEquipmentKind[]).includes(equipment));
}

export function hospitalParameterDefinition(kind: HospitalParameterKind): HospitalParameterDefinition {
  const definition = HOSPITAL_PARAMETERS.find(item => item.kind === kind);
  if (!definition) throw new Error('Selecciona un parámetro hospitalario.');
  return definition;
}
