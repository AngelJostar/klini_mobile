<?php
  $consultationTariff = $doctor->currentConsultationTariff;
  $canEditConsultationTariff = auth()->user()?->role === 'doctor'
    && auth()->user()?->status === 'active'
    && $doctor->status === 'active'
    && (int) $doctor->user_id === (int) auth()->id();
?>
<section class="doctor-workspace-card" aria-labelledby="doctor-consultation-tariff-title" data-consultation-tariff>
  <div class="doctor-assistant-native-heading">
    <div><h2 id="doctor-consultation-tariff-title">Tarifa de consulta presencial</h2><p>Importe total por consulta, en MXN.</p></div>
    <strong data-current-consultation-tariff><?php echo e($consultationTariff ? '$'.number_format($consultationTariff->amount_cents / 100, 2).' MXN' : 'Sin tarifa publicada'); ?></strong>
  </div>
  <?php if($canEditConsultationTariff): ?>
    <form method="post" action="<?php echo e(route('doctor.consultation_tariff.update')); ?>" class="doctor-workspace-form" data-consultation-tariff-form>
      <?php echo csrf_field(); ?> <?php echo method_field('PATCH'); ?>
      <input type="hidden" name="action" value="publish">
      <input type="hidden" name="expected_tariff_id" value="<?php echo e($doctor->current_consultation_tariff_id); ?>">
      <label>Tarifa total (MXN)<input name="amount" inputmode="decimal" value="<?php echo e(old('amount', $consultationTariff ? number_format($consultationTariff->amount_cents / 100, 2, '.', '') : '')); ?>" placeholder="Escribe tu tarifa" maxlength="16" required></label>
      <button type="submit"><?php echo e($consultationTariff ? 'Guardar nueva tarifa' : 'Publicar tarifa'); ?></button>
      <small class="wide">De $50 a $10,000 MXN. Se aplica a nuevas cotizaciones; las vigentes conservan su importe.</small>
    </form>
    <?php if($consultationTariff): ?>
      <form method="post" action="<?php echo e(route('doctor.consultation_tariff.update')); ?>" class="doctor-inline-delete" data-consultation-tariff-withdraw>
        <?php echo csrf_field(); ?> <?php echo method_field('PATCH'); ?>
        <input type="hidden" name="action" value="withdraw">
        <input type="hidden" name="expected_tariff_id" value="<?php echo e($consultationTariff->id); ?>">
        <button type="submit" class="doctor-workspace-secondary">Retirar tarifa</button>
      </form>
    <?php endif; ?>
  <?php else: ?>
    <p>El médico define su tarifa desde su propia cuenta activa.</p>
  <?php endif; ?>
</section>
<?php /**PATH C:\laragon\www\dr-sam\resources\views/doctor/partials/consultation-tariff.blade.php ENDPATH**/ ?>