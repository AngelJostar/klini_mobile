@extends('layouts.app', ['title' => 'IA Integrada · Venta web'])

@section('body_class', 'superadmin-native-body superadmin-catalog-body')
@push('styles')
    <link rel="stylesheet" href="{{ asset('css/superadmin-mobile-management.css') }}">
@endpush
@section('content')
    <div class="superadmin-native-screen">
        @include('superadmin._topbar')
        @include('superadmin._sidebar', ['active' => 'mobile-app'])
        <section class="superadmin-native-workspace mobile-admin" aria-label="Suscripción web">
            <h1 class="superadmin-native-page-title">IA Integrada · Venta web</h1>
            <section class="superadmin-native-catalog-card">
                <header class="superadmin-native-section-heading">
                    <div>
                        <h2>{{ $live ? 'Producción' : 'Pruebas' }} · {{ $published && $ready ? 'Altas habilitadas' : 'Altas pausadas' }}</h2>
                        <p>$199 MXN al mes con IVA incluido · 5 GB por cuenta · Clave 43231500</p>
                    </div>
                    <div class="superadmin-native-heading-actions">
                        <a href="{{ route('superadmin.mobile-app', ['section' => 'subscriptions']) }}">Billetera y planes</a>
                        <form method="POST" action="{{ route('klini.billing.publish') }}">
                            @csrf
                            @method('PUT')
                            <input type="hidden" name="enabled" value="{{ $published ? 0 : 1 }}">
                            <button type="submit" @disabled(!$published && !$ready)>{{ $published ? 'Pausar altas' : 'Verificar y activar venta' }}</button>
                        </form>
                    </div>
                </header>
                @if (session('offer_error') || session('offer_success'))
                    <p class="mobile-admin-note" role="status">{{ session('offer_error') ?? session('offer_success') }}</p>
                @endif
                <div class="superadmin-native-catalog-scroll">
                    <table class="superadmin-native-catalog-table">
                        <thead><tr><th>Requisito</th><th>Estado</th></tr></thead>
                        <tbody>
                        @foreach ($checks as $label => $ok)
                            <tr><td>{{ $label }}</td><td><span class="mobile-admin-status {{ $ok ? 'is-connected' : '' }}">{{ $ok ? 'Listo' : 'Pendiente' }}</span></td></tr>
                        @endforeach
                        </tbody>
                    </table>
                </div>
                <p class="mobile-admin-note">
                    Al activar se verifican la cuenta, el precio, el portal y la recepción de eventos en Stripe.
                    Pausar impide abrir nuevos pagos. Las sesiones de pago ya abiertas y las suscripciones vigentes continúan.
                </p>
                @if ($published && $ready)
                    <p class="mobile-admin-note">Página para pacientes con cuenta verificada<br>{{ route('klini.billing.plan') }}</p>
                @endif
            </section>
        </section>
    </div>
@endsection
