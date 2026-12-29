import type { ClinicalRecord } from './types';
import { clinicalTypeLabel } from './clinicalRecordTypes';
import {
  bodyParameterDefinition, formatBodyParameterValue, parseBodyParameterRecord,
  type BodyParameterKind, type BodyParameterSource,
} from './bodyParameters';

export interface ClinicalRecordPresentation {
  title: string;
  typeLabel: string;
  description: string;
  bodyParameter?: {
    kind: BodyParameterKind;
    label: string;
    value: string;
    unit: string;
    icon: ReturnType<typeof bodyParameterDefinition>['icon'];
    source: BodyParameterSource;
    origin: 'manual' | 'demo';
  };
  source?: BodyParameterSource;
  origin?: 'manual' | 'demo';
}

/** Reserved metadata is never visible, even when corrupt or from an unsupported version. */
function humanDescription(description: string): string {
  const boundary = description.indexOf('[KLINI_BODY_PARAMETER');
  return boundary < 0 ? description : description.slice(0, boundary).replace(/\r?\n$/, '');
}

/** Remove whole generated lines only; preserve other text and its line endings. */
function withoutGeneratedLines(description: string, generated: readonly string[]): string {
  const parts = description.split(/(\r?\n)/);
  const kept: { text: string; separator: string }[] = [];
  for (let index = 0; index < parts.length; index += 2) {
    if (!generated.includes(parts[index])) kept.push({ text: parts[index], separator: parts[index + 1] || '' });
  }
  return kept.map((line, index) => line.text + (index < kept.length - 1 ? line.separator : '')).join('');
}

/** Display only validated measurements, without modifying the underlying clinical record. */
export function getClinicalRecordPresentation(record: ClinicalRecord, now = new Date()): ClinicalRecordPresentation {
  const description = humanDescription(record.description);
  const reading = parseBodyParameterRecord(record, now);
  if (!reading) return { title: record.title, typeLabel: clinicalTypeLabel(record.type), description };

  const definition = bodyParameterDefinition(reading.kind);
  const value = formatBodyParameterValue(reading);
  return {
    title: definition.label,
    typeLabel: 'Parámetro corporal',
    description: withoutGeneratedLines(description, [
      `${definition.label}: ${value} ${reading.unit}.`,
      `Fuente: ${reading.source}.`,
    ]),
    bodyParameter: {
      kind: reading.kind, label: definition.label, value, unit: reading.unit, icon: definition.icon,
      source: reading.source, origin: reading.origin,
    },
    source: reading.source,
    origin: reading.origin,
  };
}
