export const PUBLIC_COVERAGE_INSTITUTIONS = [
  { id: 'imss-bienestar', name: 'IMSS Bienestar' },
  { id: 'imss', name: 'IMSS' },
  { id: 'issste', name: 'ISSSTE' },
] as const;

export type PublicInstitutionId = typeof PUBLIC_COVERAGE_INSTITUTIONS[number]['id'];
export type PublicCoverage = Readonly<{
  id: string;
  institutionId: PublicInstitutionId;
  holder: string;
}>;

export function isPublicInstitutionId(value: unknown): value is PublicInstitutionId {
  return PUBLIC_COVERAGE_INSTITUTIONS.some(institution => institution.id === value);
}

export function publicInstitutionName(id: PublicInstitutionId): string {
  return PUBLIC_COVERAGE_INSTITUTIONS.find(institution => institution.id === id)?.name ?? 'Institución pública';
}

/** A local presentation record, without an affiliation number or verified eligibility. */
export function createPublicCoverage(institutionId: PublicInstitutionId, holder: string): PublicCoverage {
  if (!isPublicInstitutionId(institutionId)) throw new Error('Elige una institución pública.');
  const name = holder.trim();
  if (!name || name.length > 255) throw new Error('El perfil necesita un nombre válido.');
  return { id: `demo-public-coverage-${institutionId}`, institutionId, holder: name };
}

/** Seed only the existing fictional owner. Other profiles start without public coverage. */
export function createPublicCoverageDemo(profile: { id: string; name: string }): PublicCoverage[] {
  return profile.id === 'patient-sofia' && profile.name.trim()
    ? [createPublicCoverage('imss-bienestar', profile.name)] : [];
}

/** Add once per institution. The caller owns the current profile's temporary collection. */
export function addPublicCoverageDemo(current: readonly PublicCoverage[], coverage: PublicCoverage): readonly PublicCoverage[] {
  const normalized = createPublicCoverage(coverage.institutionId, coverage.holder);
  if (current.some(item => item.institutionId === normalized.institutionId)) return current;
  return [...current, normalized];
}
