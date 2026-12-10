<?php if($requestType === 'chemo'): ?>
  <?php
    $oncologyMedicines = ['Ciclofosfamida','Ifosfamida','Cisplatino','Carboplatino','Oxaliplatino','Paclitaxel','Docetaxel','Doxorrubicina','Epirrubicina','Fluorouracilo 5-FU','Metotrexato','Gemcitabina','Citarabina','Vincristina','Vinblastina','Etoposido','Irinotecan','Rituximab','Trastuzumab','Pembrolizumab','Nivolumab','Ondansetron','Dexametasona'];
  ?>
  <fieldset class="doctor-specialized-section wide">
    <legend>Paciente y datos de la solicitud</legend>
    <div class="doctor-specialized-grid">
      <label>Fecha de solicitud<input type="date" name="oncology[request_date]" value="<?php echo e(now()->toDateString()); ?>"></label>
      <label>Piso<input name="oncology[floor]"></label><label>Cama<input name="oncology[bed]"></label>
      <label>Sexo<select name="oncology[sex]"><option value="">Seleccionar</option><option>Femenino</option><option>Masculino</option><option>Otro</option></select></label>
      <label>Edad<input type="number" min="0" max="130" name="oncology[age]"></label>
      <label>Peso kg<input type="number" min="0" step="0.01" name="oncology[weight]"></label>
      <label>Fecha de nacimiento<input type="date" name="oncology[birth_date]"></label>
      <label>Superficie corporal<input type="number" min="0" step="0.01" name="oncology[body_surface]"></label>
    </div>
  </fieldset>
  <fieldset class="doctor-specialized-section wide">
    <legend>Solicitud de oncológicos</legend>
    <div class="doctor-oncology-table-scroll"><table class="doctor-oncology-table">
      <thead><tr><th>No.</th><th>Medicamento*</th><th>Dosis</th><th>Diluyente</th><th>Volumen ml</th><th>Bolus/día</th><th>Infusión min</th><th>Vía</th><th>Fechas de entrega</th></tr></thead>
      <tbody><?php for($row = 0; $row < 8; $row++): ?><tr>
        <td><?php echo e($row + 1); ?></td>
        <td><select name="oncology[medications][<?php echo e($row); ?>][medication]"><option value="">Seleccionar</option><?php $__currentLoopData = $oncologyMedicines; $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $medicine): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?><option><?php echo e($medicine); ?></option><?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?></select></td>
        <td><input name="oncology[medications][<?php echo e($row); ?>][dose]"></td>
        <td class="doctor-check-cluster"><?php $__currentLoopData = ['CS','DX','Otro']; $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $diluent): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?><label><input type="checkbox" name="oncology[medications][<?php echo e($row); ?>][diluents][]" value="<?php echo e($diluent); ?>"><?php echo e($diluent); ?></label><?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?></td>
        <td><input type="number" min="0" step="0.01" name="oncology[medications][<?php echo e($row); ?>][dilution_volume]"></td>
        <td><input type="number" min="0" name="oncology[medications][<?php echo e($row); ?>][boluses_per_day]"></td>
        <td><input type="number" min="0" name="oncology[medications][<?php echo e($row); ?>][infusion_minutes]"></td>
        <td class="doctor-check-cluster"><?php $__currentLoopData = ['IV','IM','SC','Otro']; $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $route): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?><label><input type="checkbox" name="oncology[medications][<?php echo e($row); ?>][routes][]" value="<?php echo e($route); ?>"><?php echo e($route); ?></label><?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?></td>
        <td><div class="doctor-date-cluster"><?php for($date = 0; $date < 6; $date++): ?><input type="date" name="oncology[medications][<?php echo e($row); ?>][delivery_dates][]"><?php endfor; ?></div></td>
      </tr><?php endfor; ?></tbody>
    </table></div>
  </fieldset>
  <?php if($doctor->medicalUnit?->cbta_external_code): ?>
    <fieldset class="doctor-specialized-section wide">
      <input type="hidden" name="integration_catalog_version" value="<?php echo e($cbtaCatalogVersions['oncology']); ?>">
      <legend>Catálogo operativo de Mezclas</legend>
      <?php if($cbtaCatalogError): ?>
        <p class="doctor-workspace-error"><?php echo e($cbtaCatalogError); ?></p>
      <?php elseif($cbtaCatalogs['oncology']->isEmpty()): ?>
        <p class="doctor-workspace-error">La unidad no tiene productos oncológicos disponibles en Mezclas.</p>
      <?php else: ?>
        <p>Selecciona la presentación y captura la cantidad exacta que Mezclas debe prevalidar.</p>
        <div class="doctor-specialized-grid">
          <?php for($row = 0; $row < 8; $row++): ?>
            <label>Producto <?php echo e($row + 1); ?>

              <select name="integration_items[<?php echo e($row); ?>][catalog_item]">
                <option value="">Seleccionar</option>
                <?php $__currentLoopData = $cbtaCatalogs['oncology']; $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $item): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?>
                  <option value="<?php echo e($item['product_code']); ?>|<?php echo e($item['presentation_code']); ?>"><?php echo e($item['generic_name']); ?> — <?php echo e($item['presentation']); ?> <?php echo e(data_get($item, 'content.value')); ?> <?php echo e(data_get($item, 'content.unit')); ?></option>
                <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?>
              </select>
            </label>
            <label>Cantidad<input type="number" min="0.01" step="0.01" name="integration_items[<?php echo e($row); ?>][quantity]"></label>
            <label>Unidad<select name="integration_items[<?php echo e($row); ?>][unit]"><option value="mg">mg</option><option value="unit">Frasco / unidad</option></select></label>
          <?php endfor; ?>
        </div>
      <?php endif; ?>
      <?php $__errorArgs = ['integration_items'];
$__bag = $errors->getBag($__errorArgs[1] ?? 'default');
if ($__bag->has($__errorArgs[0])) :
if (isset($message)) { $__messageOriginal = $message; }
$message = $__bag->first($__errorArgs[0]); ?><p class="doctor-workspace-error"><?php echo e($message); ?></p><?php unset($message);
if (isset($__messageOriginal)) { $message = $__messageOriginal; }
endif;
unset($__errorArgs, $__bag); ?>
    </fieldset>
  <?php endif; ?>
  <fieldset class="doctor-specialized-section wide">
    <legend>Entrega y responsable médico</legend>
    <div class="doctor-specialized-grid">
      <label>Horario preferido de infusión<input type="time" name="oncology[preferred_infusion_time]"></label>
      <label>Nombre del médico<input name="oncology[doctor_name]" value="<?php echo e($doctor->full_name); ?>"></label>
      <label>Cédula profesional<input name="oncology[professional_license]" value="<?php echo e($doctor->professional_license); ?>"></label>
      <label>Carta de autorización<input type="file" name="authorization_file" accept=".pdf,.jpg,.jpeg,.png"></label>
    </div>
  </fieldset>
<?php elseif($requestType === 'npt'): ?>
  <?php
    $nptProducts = [
      'amino_acids_standard_10'=>'Aminoácidos estándar al 10% g/kg','amino_acids_pediatric_10'=>'Aminoácidos pediátricos al 10% g/kg','amino_acids_branched_8'=>'Aminoácidos al 8% de cadena ramificada g/kg','amino_acids_nephropathy_5_4'=>'Aminoácidos para nefropatías 5.4% g/kg','glucose_50'=>'Solución glucosada al 50% g/kg','lipids_20'=>'Lípidos de cadena media y larga al 20% g/kg','omega3_lipids_20'=>'Lípidos con Omega 3 al 20% g/kg','sodium_chloride_17_7'=>'Cloruro de sodio 17.7% mEq/kg','potassium_acetate_2'=>'Acetato de potasio 2 mEq/ml','sodium_acetate_4'=>'Acetato de sodio 4 mEq/ml','potassium_phosphate_2'=>'Fosfato de potasio 2 mEq/ml','magnesium_sulfate_0_81'=>'Sulfato de magnesio 0.81 mEq/ml','calcium_gluconate_0_465'=>'Gluconato de calcio 0.465 mEq/ml','potassium_chloride_4'=>'Cloruro de potasio 4 mEq/ml','fish_oil_10'=>'Emulsión de aceite de pescado al 10%','folinic_acid_12_5'=>'Ácido folínico 12.5 mg/ml','albumin_25'=>'Albúmina 25%','vitamin_c_100'=>'Vitamina C 100 mg/ml','glutamine_20'=>'Glutamina 20%','vitamin_k_10'=>'Vitamina K 10 mg/ml','chromium_4'=>'Cromo 4 mcg/ml','zinc_1'=>'Zinc 1 mg/ml','heparin_1000'=>'Heparina 1000 UI/ml','l_cysteine_50'=>'L-Cisteína 50 mg/ml','l_carnitine_200'=>'L-Carnitina 200 mg/ml','insulin_100'=>'Insulina 100 UI/ml','multivitamin'=>'Multivitamínico ml','pediatric_multivitamin'=>'Multivitamínico pediátrico ml','trace_elements'=>'Oligoelementos ml',
    ];
    $classifyNptItem = static function (array $item): ?string {
      $category = str(data_get($item, 'category', ''))->lower()->ascii()->toString();
      $text = str(data_get($item, 'generic_name', '').' '.data_get($item, 'commercial_name', '').' '.data_get($item, 'product_code', ''))->lower()->ascii()->toString();

      return match (true) {
        str_contains($category, 'bolsa'), str_contains($category, 'set de infusion'), str_contains($category, 'servicio'), $category === 'otra' => null,
        str_contains($category, 'aditivo') => 'additives',
        str_contains($category, 'amino') => 'amino_acids',
        str_contains($category, 'carbo'), str_contains($category, 'glucos'), str_contains($category, 'dextros') => 'carbohydrates',
        str_contains($category, 'lipid') => 'lipids',
        str_contains($category, 'electrolito'), str_contains($category, 'cloruro de sodio') => 'electrolytes',
        str_contains($text, 'amino') => 'amino_acids',
        str_contains($text, 'glucos'), str_contains($text, 'dextros'), str_contains($text, 'carbo') => 'carbohydrates',
        str_contains($text, 'lipid'), str_contains($text, 'omega'), str_contains($text, 'aceite de pescado') => 'lipids',
        str_contains($text, 'sodio'), str_contains($text, 'potasio'), str_contains($text, 'fosfato'), str_contains($text, 'magnesio'), str_contains($text, 'calcio'), str_contains($text, 'cloruro'), str_contains($text, 'acetato') => 'electrolytes',
        default => null,
      };
    };
    $externalNptGroups = collect($cbtaCatalogs['npt'] ?? [])->groupBy(fn (array $item) => $classifyNptItem($item));
    // Los aditivos catalogados como medicamentos sí forman parte de la captura.
    // Los materiales auxiliares se determinan durante la materialización.
    $nptGroupLabels = ['amino_acids' => 'Aminoácidos', 'carbohydrates' => 'Carbohidratos', 'lipids' => 'Lípidos', 'electrolytes' => 'Electrolitos', 'additives' => 'Aditivos'];
  ?>
  <fieldset class="doctor-specialized-section doctor-npt-form-section wide"><legend>Datos del paciente y servicio</legend><div class="doctor-specialized-grid">
    <label class="doctor-npt-patient-field">Paciente*<select name="patient_id" required><option value="">Seleccionar paciente</option><?php $__currentLoopData = $patients; $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $patient): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?><option value="<?php echo e($patient->id); ?>" <?php if((string) old('patient_id') === (string) $patient->id): echo 'selected'; endif; ?>><?php echo e($patient->full_name); ?> - <?php echo e($patient->platform_number); ?></option><?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?></select></label>
    <label>Servicio*<input name="service" value="<?php echo e(old('service', 'Nutrición parenteral')); ?>" maxlength="100" required></label><label>Cama<input name="npt[bed]" value="<?php echo e(old('npt.bed')); ?>" maxlength="50"></label><label>Piso<input name="npt[floor]" value="<?php echo e(old('npt.floor')); ?>" maxlength="50"></label>
    <label>Registro<input name="npt[registration]" value="<?php echo e(old('npt.registration')); ?>" maxlength="50"></label><label class="doctor-npt-diagnosis-field">Diagnóstico<textarea name="diagnosis" rows="2" maxlength="255"><?php echo e(old('diagnosis')); ?></textarea></label>
    <label>Peso (kg)*<input type="number" min="0" step="0.001" name="npt[weight]" value="<?php echo e(old('npt.weight')); ?>" required></label>
    <label>Sexo<select name="npt[sex]"><option value="">Seleccionar sexo</option><?php $__currentLoopData = ['Femenino','Masculino']; $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $sex): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?><option <?php if(old('npt.sex') === $sex): echo 'selected'; endif; ?>><?php echo e($sex); ?></option><?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?></select></label><label>Fecha de nacimiento*<input type="date" name="npt[birth_date]" value="<?php echo e(old('npt.birth_date')); ?>" max="<?php echo e(now()->toDateString()); ?>" required></label>
  </div></fieldset>
  <fieldset class="doctor-specialized-section doctor-npt-form-section wide"><legend>Administración de la mezcla</legend><div class="doctor-specialized-grid">
    <label>Vía de administración*<select name="npt[route]" required><option value="Central" <?php if(old('npt.route', 'Central') === 'Central'): echo 'selected'; endif; ?>>Central</option><option value="Periferica" <?php if(old('npt.route') === 'Periferica'): echo 'selected'; endif; ?>>Periférica</option></select></label><label>Tiempo de infusión (h)<input type="number" min="0" step="0.01" name="npt[infusion_hours]" value="<?php echo e(old('npt.infusion_hours', 24)); ?>" data-npt-infusion-time></label>
    <label>Velocidad de infusión (ml/h)<input type="number" min="0" step="0.001" name="npt[infusion_rate]" value="<?php echo e(old('npt.infusion_rate')); ?>" data-npt-infusion-rate></label><label>Sobrellenado (ml)<input type="number" min="0" step="0.0001" name="npt[overfill]" value="<?php echo e(old('npt.overfill')); ?>"></label>
    <label>Volumen total (ml)<input type="number" min="0" step="0.0001" name="npt[total_volume]" value="<?php echo e(old('npt.total_volume')); ?>"></label><label>NPT*<select name="npt[npt_type]" required><?php $__currentLoopData = ['Individualizada'=>'ADULTO','Pediatrica'=>'PEDIÁTRICO']; $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $value=>$label): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?><option value="<?php echo e($value); ?>" <?php if(old('npt.npt_type', 'Individualizada') === $value): echo 'selected'; endif; ?>><?php echo e($label); ?></option><?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?></select></label>
  </div></fieldset>
  <fieldset class="doctor-specialized-section doctor-npt-catalog-section wide"><legend>Componentes de la nutrición parenteral</legend>
    <?php if($doctor->medicalUnit?->cbta_external_code): ?>
      <input type="hidden" name="integration_catalog_version" value="<?php echo e($cbtaCatalogVersions['npt']); ?>">
      <?php if($cbtaCatalogError): ?>
        <p class="doctor-workspace-error"><?php echo e($cbtaCatalogError); ?></p>
      <?php elseif($cbtaCatalogs['npt']->isEmpty()): ?>
        <p class="doctor-workspace-error">La unidad no tiene productos NPT disponibles en Mezclas.</p>
      <?php else: ?>
        <p class="doctor-npt-catalog-help">Las presentaciones y su disponibilidad provienen del catálogo habilitado en CBTA para esta unidad.</p>
        <div class="doctor-npt-groups">
          <?php $__currentLoopData = $nptGroupLabels; $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $groupKey => $groupLabel): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?>
            <?php ($groupItems = $externalNptGroups->get($groupKey, collect())); ?>
            <?php if($groupItems->isEmpty()) continue; ?>
            <section class="doctor-npt-product-group"><h3><?php echo e($groupLabel); ?></h3><div class="doctor-products-grid">
              <?php $__currentLoopData = $groupItems; $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $item): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?>
                <?php ($row = collect($cbtaCatalogs['npt'])->search(fn ($catalogItem) => data_get($catalogItem, 'product_code') === data_get($item, 'product_code') && data_get($catalogItem, 'presentation_code') === data_get($item, 'presentation_code'))); ?>
                <label><span><?php echo e($item['generic_name']); ?></span><small><?php echo e($item['commercial_name'] ?: $item['presentation']); ?></small>
                  <input type="hidden" name="integration_items[<?php echo e($row); ?>][catalog_item]" value="<?php echo e($item['product_code']); ?>|<?php echo e($item['presentation_code']); ?>"><input type="hidden" name="integration_items[<?php echo e($row); ?>][unit]" value="ml">
                  <span class="doctor-npt-quantity"><input type="number" min="0.01" step="0.01" name="integration_items[<?php echo e($row); ?>][quantity]" value="<?php echo e(old('integration_items.'.$row.'.quantity')); ?>" placeholder="0.00"><b>ml</b></span>
                </label>
              <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?>
            </div></section>
          <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?>
        </div>
      <?php endif; ?>
      <?php $__errorArgs = ['integration_items'];
$__bag = $errors->getBag($__errorArgs[1] ?? 'default');
if ($__bag->has($__errorArgs[0])) :
if (isset($message)) { $__messageOriginal = $message; }
$message = $__bag->first($__errorArgs[0]); ?><p class="doctor-workspace-error"><?php echo e($message); ?></p><?php unset($message);
if (isset($__messageOriginal)) { $message = $__messageOriginal; }
endif;
unset($__errorArgs, $__bag); ?>
    <?php else: ?>
      <div class="doctor-products-grid"><?php $__currentLoopData = collect($nptProducts)->only(['amino_acids_standard_10','amino_acids_pediatric_10','amino_acids_branched_8','amino_acids_nephropathy_5_4','glucose_50','lipids_20','omega3_lipids_20','sodium_chloride_17_7','potassium_acetate_2','sodium_acetate_4','potassium_phosphate_2','magnesium_sulfate_0_81','calcium_gluconate_0_465','potassium_chloride_4']); $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $key=>$label): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?><label><?php echo e($label); ?><input type="number" min="0" step="0.01" name="npt[products][<?php echo e($key); ?>]"></label><?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?></div>
    <?php endif; ?>
  </fieldset>
  <fieldset class="doctor-specialized-section doctor-npt-form-section wide"><legend>Entrega y responsable médico</legend><div class="doctor-specialized-grid">
    <input type="hidden" name="npt[destination_hospital]" value="<?php echo e(old('npt.destination_hospital', $doctor->medicalUnit?->name)); ?>">
    <label>Fecha y hora de entrega*<input type="datetime-local" name="npt[delivery_at]" value="<?php echo e(old('npt.delivery_at')); ?>" min="<?php echo e(now()->format('Y-m-d\TH:i')); ?>" required></label>
    <label>Nombre del médico*<input name="npt[doctor_name]" value="<?php echo e(old('npt.doctor_name', $doctor->full_name)); ?>" maxlength="255" required></label><label>Cédula profesional*<input name="npt[professional_license]" value="<?php echo e(old('npt.professional_license', $doctor->professional_license)); ?>" maxlength="50" required></label>
  </div></fieldset>
<?php else: ?>
  <label>Estudio o procedimiento<input name="medication" placeholder="Ej. Biometría hemática"></label>
  <label>Indicaciones de muestra<input name="dose" placeholder="Ayuno, tipo de muestra..."></label>
<?php endif; ?>
<?php /**PATH C:\laragon\www\dr-sam\resources\views/doctor/partials/specialized-request-fields.blade.php ENDPATH**/ ?>