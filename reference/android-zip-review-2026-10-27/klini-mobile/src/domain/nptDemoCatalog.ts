export type NptGroup = 'macros' | 'electrolytes' | 'additives' | 'diluents';
export type NptIngredient = { id: string; name: string; detail?: string; unit: string };

export const nptTypes: readonly string[] = ['Adulto', 'Pediátrico'];

// Display labels only, from the Klini mockup, Dr. Sam's NPT form and MezclasPro's nutrition export.
// Each presentation has its own draft key, including those with the same name.
export const nptCatalog: Record<NptGroup, readonly NptIngredient[]> = {
  macros: [
    { id: 'amino_acids_nephropathy_5_4', name: 'Aminoácidos para nefrópatas', detail: '5.4%', unit: 'g/kg' },
    { id: 'amino_acids_branched_8', name: 'Aminoácidos de cadena ramificada', detail: '8%', unit: 'g/kg' },
    { id: 'amino_acids_crystalline_8_5', name: 'Aminoácidos cristalinos', detail: '8.5%', unit: 'g/kg' },
    { id: 'amino_acids_crystalline_10', name: 'Aminoácidos cristalinos', detail: '10%', unit: 'g/kg' },
    { id: 'amino_acids_pediatric_10', name: 'Aminoácidos pediátricos', detail: '10%', unit: 'g/kg' },
    { id: 'glucose_50', name: 'Solución glucosada', detail: '50%', unit: 'g/kg' },
    { id: 'lipids_20', name: 'Lípidos de cadena media y larga', detail: '20%', unit: 'g/kg' },
    { id: 'omega3_lipids_20', name: 'Lípidos con omega 3', detail: '20%', unit: 'g/kg' },
  ],
  electrolytes: [
    { id: 'sodium_chloride_17_7', name: 'Cloruro de sodio al 17.7%', detail: '3 mEq/mL', unit: 'mEq/kg' },
    { id: 'sodium_acetate_4', name: 'Acetato de sodio', detail: '4 mEq/mL', unit: 'mEq/kg' },
    { id: 'magnesium_sulfate_0_81', name: 'Sulfato de magnesio', detail: '0.81 mEq/mL', unit: 'mEq/kg' },
    { id: 'potassium_chloride_4', name: 'Cloruro de potasio', detail: '4 mEq/mL', unit: 'mEq/kg' },
    { id: 'potassium_acetate_2', name: 'Acetato de potasio', detail: '2 mEq/mL', unit: 'mEq/kg' },
    { id: 'potassium_phosphate_2', name: 'Fosfato de potasio', detail: '2 mEq/mL', unit: 'mEq/kg' },
    { id: 'calcium_gluconate_0_465', name: 'Gluconato de calcio', detail: '0.465 mEq/mL', unit: 'mEq/kg' },
  ],
  additives: [
    { id: 'omega_3', name: 'Ácidos grasos omega 3', unit: 'mL' },
    { id: 'albumin_20', name: 'Albúmina 20%', detail: '0.2 g/mL', unit: 'g' },
    { id: 'albumin_25', name: 'Albúmina 25%', detail: '0.25 g/mL', unit: 'g' },
    { id: 'copper_0_4', name: 'Cobre', detail: '0.4 mg/mL · 10 mL', unit: 'mg' },
    { id: 'pediatric_multivitamin', name: 'Multivitamínico pediátrico', unit: 'mL' },
    { id: 'folinic_acid_12_5', name: 'Ácido folínico', detail: '12.5 mg/mL', unit: 'mg' },
    { id: 'chromium_4', name: 'Cromo', detail: '4 mcg/mL', unit: 'mcg' },
    { id: 'glutamine_20', name: 'Glutamina 20%', unit: 'g' },
    { id: 'heparin_1000', name: 'Heparina', detail: '1000 UI/mL', unit: 'UI' },
    { id: 'insulin_100', name: 'Insulina', detail: '100 UI/mL', unit: 'UI' },
    { id: 'l_carnitine_200', name: 'L-Carnitina', detail: '200 mg/mL', unit: 'mg' },
    { id: 'l_cysteine_50', name: 'L-Cisteína', detail: '50 mg/mL', unit: 'mg' },
    { id: 'manganese_100', name: 'Manganeso', detail: '100 mcg/mL', unit: 'mcg' },
    { id: 'multivitamin', name: 'Multivitamínico adulto', unit: 'mL' },
    { id: 'trace_elements', name: 'Oligoelementos', unit: 'mL' },
    { id: 'selenium_40', name: 'Selenio', detail: '40 mcg/mL', unit: 'mcg' },
    { id: 'vitamin_c_100', name: 'Vitamina C', detail: '100 mg/mL', unit: 'mg' },
    { id: 'vitamin_k_10', name: 'Vitamina K', detail: '10 mg/mL', unit: 'mg' },
    { id: 'zinc_1', name: 'Zinc', detail: '1 mg/mL', unit: 'mg' },
  ],
  diluents: [
    { id: 'injectable_water', name: 'Agua inyectable', unit: 'mL' },
    { id: 'sodium_chloride_0_9', name: 'Cloruro de sodio 0.9%', unit: 'mL' },
  ],
};
