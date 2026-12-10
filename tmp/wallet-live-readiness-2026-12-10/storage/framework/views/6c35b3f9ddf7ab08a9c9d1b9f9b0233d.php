
<?php $__env->startSection('body_class', 'doctor-office-body'); ?>
<?php $__env->startPush('styles'); ?>
<link rel="stylesheet" href="<?php echo e(asset('css/doctor-office.css')); ?>?v=<?php echo e(filemtime(public_path('css/doctor-office.css'))); ?>">
<?php $__env->stopPush(); ?>
<?php $__env->startSection('content'); ?>
<?php
  $section = $section ?? request('section', 'home');
  $nav = [
    ['home','Resumen','module',null], ['agenda','Agenda','calendar','agenda.view'], ['patients','Pacientes','pacientes','patients.view'],
    ['encounters','Consultas y expedientes','document','clinical.view'], ['prescriptions','Recetas','admin-document','prescriptions.view'],
    ['services','Servicios integrales','layers','services.view'], ['video','Videoconsulta','video','owner'],
    ['clinics','Mis consultorios','hospital','owner'], ['team','Equipo y permisos','permisos','owner'],
    ['accounting','Contabilidad','reportes','accounting.view'], ['settings','Configuración','settings','owner']
  ];
?>
<aside class="office-sidebar">
  <a class="office-brand" href="<?php echo e(route('doctor.dashboard')); ?>"><?php if (isset($component)) { $__componentOriginalaf03e9d7210fc1ea2feb6cc91ab05eba = $component; } ?>
<?php if (isset($attributes)) { $__attributesOriginalaf03e9d7210fc1ea2feb6cc91ab05eba = $attributes; } ?>
<?php $component = Illuminate\View\AnonymousComponent::resolve(['view' => 'components.klini-brand','data' => []] + (isset($attributes) && $attributes instanceof Illuminate\View\ComponentAttributeBag ? $attributes->all() : [])); ?>
<?php $component->withName('klini-brand'); ?>
<?php if ($component->shouldRender()): ?>
<?php $__env->startComponent($component->resolveView(), $component->data()); ?>
<?php if (isset($attributes) && $attributes instanceof Illuminate\View\ComponentAttributeBag): ?>
<?php $attributes = $attributes->except(\Illuminate\View\AnonymousComponent::ignoredParameterNames()); ?>
<?php endif; ?>
<?php $component->withAttributes([]); ?>
<?php echo $__env->renderComponent(); ?>
<?php endif; ?>
<?php if (isset($__attributesOriginalaf03e9d7210fc1ea2feb6cc91ab05eba)): ?>
<?php $attributes = $__attributesOriginalaf03e9d7210fc1ea2feb6cc91ab05eba; ?>
<?php unset($__attributesOriginalaf03e9d7210fc1ea2feb6cc91ab05eba); ?>
<?php endif; ?>
<?php if (isset($__componentOriginalaf03e9d7210fc1ea2feb6cc91ab05eba)): ?>
<?php $component = $__componentOriginalaf03e9d7210fc1ea2feb6cc91ab05eba; ?>
<?php unset($__componentOriginalaf03e9d7210fc1ea2feb6cc91ab05eba); ?>
<?php endif; ?><span>Portal del médico</span></a>
  <nav aria-label="Consultorio">
    <small>CONSULTORIO</small>
    <?php $__currentLoopData = $nav; $__env->addLoop($__currentLoopData); foreach($__currentLoopData as [$key,$label,$icon,$permission]): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?>
      <?php if($key === 'clinics'): ?><small class="office-nav-divider">ADMINISTRACIÓN</small><?php endif; ?>
      <?php if(!$permission || ($permission === 'owner' ? $office->owner : $office->can($permission))): ?>
      <a href="<?php echo e(route('doctor.dashboard', ['section' => $key])); ?>" class="<?php echo e($section === $key ? 'is-active' : ''); ?>" <?php if($section === $key): ?> aria-current="page" <?php endif; ?>><?php if (isset($component)) { $__componentOriginal1dfdea2f50f15cd96777011ab20e2673 = $component; } ?>
<?php if (isset($attributes)) { $__attributesOriginal1dfdea2f50f15cd96777011ab20e2673 = $attributes; } ?>
<?php $component = Illuminate\View\AnonymousComponent::resolve(['view' => 'components.klini-icon','data' => ['name' => $icon]] + (isset($attributes) && $attributes instanceof Illuminate\View\ComponentAttributeBag ? $attributes->all() : [])); ?>
<?php $component->withName('klini-icon'); ?>
<?php if ($component->shouldRender()): ?>
<?php $__env->startComponent($component->resolveView(), $component->data()); ?>
<?php if (isset($attributes) && $attributes instanceof Illuminate\View\ComponentAttributeBag): ?>
<?php $attributes = $attributes->except(\Illuminate\View\AnonymousComponent::ignoredParameterNames()); ?>
<?php endif; ?>
<?php $component->withAttributes(['name' => \Illuminate\View\Compilers\BladeCompiler::sanitizeComponentAttribute($icon)]); ?>
<?php echo $__env->renderComponent(); ?>
<?php endif; ?>
<?php if (isset($__attributesOriginal1dfdea2f50f15cd96777011ab20e2673)): ?>
<?php $attributes = $__attributesOriginal1dfdea2f50f15cd96777011ab20e2673; ?>
<?php unset($__attributesOriginal1dfdea2f50f15cd96777011ab20e2673); ?>
<?php endif; ?>
<?php if (isset($__componentOriginal1dfdea2f50f15cd96777011ab20e2673)): ?>
<?php $component = $__componentOriginal1dfdea2f50f15cd96777011ab20e2673; ?>
<?php unset($__componentOriginal1dfdea2f50f15cd96777011ab20e2673); ?>
<?php endif; ?><span><?php echo e($label); ?></span></a>
      <?php endif; ?>
    <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?>
  </nav>
  <footer><?php if (isset($component)) { $__componentOriginal1dfdea2f50f15cd96777011ab20e2673 = $component; } ?>
<?php if (isset($attributes)) { $__attributesOriginal1dfdea2f50f15cd96777011ab20e2673 = $attributes; } ?>
<?php $component = Illuminate\View\AnonymousComponent::resolve(['view' => 'components.klini-icon','data' => ['name' => 'admin-doctor']] + (isset($attributes) && $attributes instanceof Illuminate\View\ComponentAttributeBag ? $attributes->all() : [])); ?>
<?php $component->withName('klini-icon'); ?>
<?php if ($component->shouldRender()): ?>
<?php $__env->startComponent($component->resolveView(), $component->data()); ?>
<?php if (isset($attributes) && $attributes instanceof Illuminate\View\ComponentAttributeBag): ?>
<?php $attributes = $attributes->except(\Illuminate\View\AnonymousComponent::ignoredParameterNames()); ?>
<?php endif; ?>
<?php $component->withAttributes(['name' => 'admin-doctor']); ?>
<?php echo $__env->renderComponent(); ?>
<?php endif; ?>
<?php if (isset($__attributesOriginal1dfdea2f50f15cd96777011ab20e2673)): ?>
<?php $attributes = $__attributesOriginal1dfdea2f50f15cd96777011ab20e2673; ?>
<?php unset($__attributesOriginal1dfdea2f50f15cd96777011ab20e2673); ?>
<?php endif; ?>
<?php if (isset($__componentOriginal1dfdea2f50f15cd96777011ab20e2673)): ?>
<?php $component = $__componentOriginal1dfdea2f50f15cd96777011ab20e2673; ?>
<?php unset($__componentOriginal1dfdea2f50f15cd96777011ab20e2673); ?>
<?php endif; ?><div><strong><?php echo e($office->owner ? 'Vista del médico' : config('doctor-office.profiles.'.$office->member->profile.'.label')); ?></strong><small><?php echo e($office->owner ? 'Mi consultorio' : 'Acceso autorizado'); ?></small></div></footer>
</aside>
<div class="office-workspace">
  <header class="office-topbar">
    <form method="get" action="<?php echo e(route('doctor.dashboard')); ?>" class="office-context-form">
      <input type="hidden" name="section" value="<?php echo e($section); ?>"><input type="hidden" name="doctor_id" value="<?php echo e($doctor->id); ?>">
      <?php if (isset($component)) { $__componentOriginal1dfdea2f50f15cd96777011ab20e2673 = $component; } ?>
<?php if (isset($attributes)) { $__attributesOriginal1dfdea2f50f15cd96777011ab20e2673 = $attributes; } ?>
<?php $component = Illuminate\View\AnonymousComponent::resolve(['view' => 'components.klini-icon','data' => ['name' => 'hospital']] + (isset($attributes) && $attributes instanceof Illuminate\View\ComponentAttributeBag ? $attributes->all() : [])); ?>
<?php $component->withName('klini-icon'); ?>
<?php if ($component->shouldRender()): ?>
<?php $__env->startComponent($component->resolveView(), $component->data()); ?>
<?php if (isset($attributes) && $attributes instanceof Illuminate\View\ComponentAttributeBag): ?>
<?php $attributes = $attributes->except(\Illuminate\View\AnonymousComponent::ignoredParameterNames()); ?>
<?php endif; ?>
<?php $component->withAttributes(['name' => 'hospital']); ?>
<?php echo $__env->renderComponent(); ?>
<?php endif; ?>
<?php if (isset($__attributesOriginal1dfdea2f50f15cd96777011ab20e2673)): ?>
<?php $attributes = $__attributesOriginal1dfdea2f50f15cd96777011ab20e2673; ?>
<?php unset($__attributesOriginal1dfdea2f50f15cd96777011ab20e2673); ?>
<?php endif; ?>
<?php if (isset($__componentOriginal1dfdea2f50f15cd96777011ab20e2673)): ?>
<?php $component = $__componentOriginal1dfdea2f50f15cd96777011ab20e2673; ?>
<?php unset($__componentOriginal1dfdea2f50f15cd96777011ab20e2673); ?>
<?php endif; ?>
      <select name="clinic_id" aria-label="Consultorio seleccionado" onchange="this.form.submit()">
        <?php if($office->owner): ?><option value="0">Todos mis consultorios</option><?php endif; ?>
        <?php $__currentLoopData = $clinics; $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $clinic): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?><option value="<?php echo e($clinic->id); ?>" <?php if($office->clinic?->id === $clinic->id): echo 'selected'; endif; ?>><?php echo e($clinic->name); ?></option><?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?>
      </select>
    </form>
    <div class="office-session"><span class="office-shared"><?php if (isset($component)) { $__componentOriginal1dfdea2f50f15cd96777011ab20e2673 = $component; } ?>
<?php if (isset($attributes)) { $__attributesOriginal1dfdea2f50f15cd96777011ab20e2673 = $attributes; } ?>
<?php $component = Illuminate\View\AnonymousComponent::resolve(['view' => 'components.klini-icon','data' => ['name' => 'aplicacion movil']] + (isset($attributes) && $attributes instanceof Illuminate\View\ComponentAttributeBag ? $attributes->all() : [])); ?>
<?php $component->withName('klini-icon'); ?>
<?php if ($component->shouldRender()): ?>
<?php $__env->startComponent($component->resolveView(), $component->data()); ?>
<?php if (isset($attributes) && $attributes instanceof Illuminate\View\ComponentAttributeBag): ?>
<?php $attributes = $attributes->except(\Illuminate\View\AnonymousComponent::ignoredParameterNames()); ?>
<?php endif; ?>
<?php $component->withAttributes(['name' => 'aplicacion movil']); ?>
<?php echo $__env->renderComponent(); ?>
<?php endif; ?>
<?php if (isset($__attributesOriginal1dfdea2f50f15cd96777011ab20e2673)): ?>
<?php $attributes = $__attributesOriginal1dfdea2f50f15cd96777011ab20e2673; ?>
<?php unset($__attributesOriginal1dfdea2f50f15cd96777011ab20e2673); ?>
<?php endif; ?>
<?php if (isset($__componentOriginal1dfdea2f50f15cd96777011ab20e2673)): ?>
<?php $component = $__componentOriginal1dfdea2f50f15cd96777011ab20e2673; ?>
<?php unset($__componentOriginal1dfdea2f50f15cd96777011ab20e2673); ?>
<?php endif; ?> Datos compartidos con Klini móvil</span><span class="office-avatar"><?php echo e(mb_substr($doctor->full_name, 0, 1)); ?></span><strong><?php echo e($doctor->full_name); ?></strong>
      <details><summary aria-label="Opciones de cuenta">⌄</summary><div><p><?php echo e(auth()->user()->name); ?></p><?php if(!$office->owner): ?><a href="<?php echo e(route('doctor.dashboard', ['choose_context'=>1])); ?>">Cambiar de consultorio</a><?php endif; ?><form method="post" action="<?php echo e(route('logout')); ?>"><?php echo csrf_field(); ?><button type="submit">Cerrar sesión</button></form></div></details>
    </div>
  </header>
  <div class="office-carousel" aria-label="Accesos rápidos">
    <button type="button" data-office-carousel="-1" aria-label="Accesos anteriores">‹</button>
    <div class="office-carousel-track">
      <?php $__currentLoopData = [['home','Mi día','module',null],['agenda','Agenda','calendar','agenda.view'],['services','Solicitudes','layers','services.view'],['approvals','Por autorizar','permisos',null],['team','Mi equipo','pacientes','owner']]; $__env->addLoop($__currentLoopData); foreach($__currentLoopData as [$key,$label,$icon,$permission]): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?>
      <?php if(!$permission || ($permission === 'owner' ? $office->owner : $office->can($permission))): ?>
      <a class="<?php echo e($section === $key ? 'is-active' : ''); ?>" href="<?php echo e(route('doctor.dashboard', ['section'=>$key])); ?>"><?php if (isset($component)) { $__componentOriginal1dfdea2f50f15cd96777011ab20e2673 = $component; } ?>
<?php if (isset($attributes)) { $__attributesOriginal1dfdea2f50f15cd96777011ab20e2673 = $attributes; } ?>
<?php $component = Illuminate\View\AnonymousComponent::resolve(['view' => 'components.klini-icon','data' => ['name' => $icon]] + (isset($attributes) && $attributes instanceof Illuminate\View\ComponentAttributeBag ? $attributes->all() : [])); ?>
<?php $component->withName('klini-icon'); ?>
<?php if ($component->shouldRender()): ?>
<?php $__env->startComponent($component->resolveView(), $component->data()); ?>
<?php if (isset($attributes) && $attributes instanceof Illuminate\View\ComponentAttributeBag): ?>
<?php $attributes = $attributes->except(\Illuminate\View\AnonymousComponent::ignoredParameterNames()); ?>
<?php endif; ?>
<?php $component->withAttributes(['name' => \Illuminate\View\Compilers\BladeCompiler::sanitizeComponentAttribute($icon)]); ?>
<?php echo $__env->renderComponent(); ?>
<?php endif; ?>
<?php if (isset($__attributesOriginal1dfdea2f50f15cd96777011ab20e2673)): ?>
<?php $attributes = $__attributesOriginal1dfdea2f50f15cd96777011ab20e2673; ?>
<?php unset($__attributesOriginal1dfdea2f50f15cd96777011ab20e2673); ?>
<?php endif; ?>
<?php if (isset($__componentOriginal1dfdea2f50f15cd96777011ab20e2673)): ?>
<?php $component = $__componentOriginal1dfdea2f50f15cd96777011ab20e2673; ?>
<?php unset($__componentOriginal1dfdea2f50f15cd96777011ab20e2673); ?>
<?php endif; ?><span><?php echo e($label); ?></span></a>
      <?php endif; ?>
      <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?>
    </div>
    <button type="button" data-office-carousel="1" aria-label="Accesos siguientes">›</button>
  </div>
  <main class="office-main">
    <?php if(session('status')): ?><div class="office-notice" role="status"><?php echo e(session('status')); ?><button type="button" data-office-dismiss aria-label="Cerrar aviso">×</button></div><?php endif; ?>
    <?php if($errors->any()): ?><div class="office-errors" role="alert"><?php $__currentLoopData = $errors->all(); $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $error): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?><p><?php echo e($error); ?></p><?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?></div><?php endif; ?>
    <?php echo $__env->yieldContent('office_content'); ?>
  </main>
</div>
<?php $__env->stopSection(); ?>
<?php $__env->startPush('scripts'); ?><script src="<?php echo e(asset('js/doctor-office.js')); ?>?v=<?php echo e(filemtime(public_path('js/doctor-office.js'))); ?>" defer></script><?php $__env->stopPush(); ?>

<?php echo $__env->make('layouts.app', ['title' => 'Mi consultorio'], array_diff_key(get_defined_vars(), ['__data' => 1, '__path' => 1]))->render(); ?><?php /**PATH C:\laragon\www\dr-sam\resources\views/doctor/office/layout.blade.php ENDPATH**/ ?>