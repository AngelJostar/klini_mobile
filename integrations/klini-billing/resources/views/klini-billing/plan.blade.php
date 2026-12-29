<!doctype html>
<html lang="es-MX">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>IA Integrada · Klini</title>
    <style>
        * { box-sizing: border-box; }
        body {
            margin: 0;
            background: #f5f8f8;
            color: #082441;
            font: 1rem/1.5 system-ui, sans-serif;
        }
        header, main { width: min(60rem, 100% - 2rem); margin-inline: auto; }
        header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 1rem;
            padding-block: 1rem;
        }
        .brand { font-size: 1.65rem; font-weight: 800; letter-spacing: -.05em; }
        .brand::after { content: "."; color: #00aaa5; }
        a { color: #075e56; font-weight: 600; text-underline-offset: .2em; padding-block: .75rem; }
        main { margin-block: clamp(.5rem, 5vw, 4rem) 2rem; }
        .plan {
            display: grid;
            border-radius: 1.5rem;
            overflow: hidden;
            background: #fff;
            box-shadow: 0 1rem 3rem #0824410d, 0 0 0 1px #d8e2e4;
        }
        section { padding: clamp(1.25rem, 5vw, 3rem); min-width: 0; }
        .features { color: #fff; background: linear-gradient(145deg, #082441 45%, #075e56); }
        h1, h2, p, ul { margin: 0; }
        h1 { font-size: clamp(2rem, 5vw, 2.8rem); line-height: 1.15; letter-spacing: -.04em; }
        h2 { font-size: 1.25rem; line-height: 1.3; }
        ul { list-style: none; padding: 0; display: grid; gap: .9rem; margin-top: 1.5rem; }
        li { display: flex; gap: .75rem; align-items: baseline; }
        li::before { content: "✓"; color: #65ead6; font-weight: 700; }
        .price { border-bottom: 1px solid #d8e2e4; padding-bottom: 1.25rem; margin-bottom: 1.25rem; }
        .price strong { display: block; font-size: 1.65rem; line-height: 1.25; margin-top: .25rem; }
        .note { color: #4c6370; font-size: .93rem; margin-top: .65rem; }
        .flash { background: #dff5f0; color: #075e56; padding: 1rem; border-radius: 1rem; margin-bottom: 1rem; }
        label { display: flex; align-items: flex-start; gap: .75rem; margin-top: 1.25rem; cursor: pointer; }
        input { flex: none; width: 1.3rem; height: 1.3rem; margin: .12rem 0 0; accent-color: #087f73; }
        button {
            display: block;
            width: 100%;
            margin-top: 1.25rem;
            padding: .85rem 1rem;
            border: 0;
            border-radius: 2rem;
            background: #087f73;
            color: #fff;
            font: inherit;
            font-weight: 650;
            cursor: pointer;
        }
        button:hover { background: #075e56; }
        :focus-visible { outline: 3px solid #1268ba; outline-offset: 3px; }
        @media (min-width: 48rem) {
            .plan { grid-template-columns: 1fr 1.15fr; }
            .features { display: flex; flex-direction: column; justify-content: center; }
        }
    </style>
</head>
<body>
    <header>
        <span class="brand">Klini</span>
        <a href="{{ route('patient.dashboard') }}">Volver a mi cuenta</a>
    </header>
    <main>
        @if ($flash)
            <p class="flash" role="status">{{ $flash }}</p>
        @endif
        <div class="plan">
            <section class="features" aria-labelledby="plan-name">
                <h1 id="plan-name">IA Integrada</h1>
                <ul>
                    <li>5 GB para archivos PDF, JPG y PNG de hasta 10 MB cada uno</li>
                    <li>Resúmenes del texto que compartas con OpenAI</li>
                    <li>Explicaciones de términos médicos en lenguaje sencillo</li>
                    <li>Respuestas a preguntas sobre tus registros</li>
                </ul>
            </section>
            <section aria-labelledby="subscription">
                <p class="price">Precio mensual <strong>{{ $priceLabel }}</strong>IVA incluido</p>
                @if ($status === 'ready')
                    <h2 id="subscription">Suscripción mensual</h2>
                    <p class="note">El primer cobro se realiza al confirmar en Stripe. Puedes cancelar desde «Gestionar suscripción» antes de la próxima renovación para evitar el siguiente cobro.</p>
                    <form method="POST" action="{{ route('klini.billing.checkout') }}">
                        @csrf
                        <label>
                            <input type="checkbox" name="consent" value="1" required>
                            <span>Acepto pagar {{ $priceLabel }} al mes, IVA incluido, y que la suscripción se renueve automáticamente cada mes hasta que la cancele.</span>
                        </label>
                        <button type="submit">Continuar a Stripe</button>
                    </form>
                    <p class="note">Podrás revisar el total antes de confirmar. Apple Pay solo aparecerá en la página de Stripe si es compatible con tu dispositivo y navegador.</p>
                @elseif ($status === 'pending')
                    <h2 id="subscription">Confirmación pendiente</h2>
                    <p class="note">Vuelve más tarde para consultar el estado de tu suscripción. No necesitas repetir el proceso.</p>
                @elseif ($status === 'active')
                    <h2 id="subscription">Suscripción activa</h2>
                    <p class="note"><a href="{{ route('klini.billing.workspace') }}">Abrir IA Integrada y mis archivos</a></p>
                @elseif ($status === 'attention')
                    <h2 id="subscription">Tu suscripción requiere atención</h2>
                    <p class="note">{{ $canManage ? 'Revisa los detalles de tu suscripción para ver qué necesitas resolver.' : 'Contacta al equipo de Klini para revisar el estado de tu suscripción.' }}</p>
                @else
                    <h2 id="subscription">Contratación no disponible</h2>
                    <p class="note">Por ahora no puedes contratar este plan. Vuelve a consultar más tarde.</p>
                @endif
                @if ($status !== 'active' && ($hasFiles ?? false))
                    <p class="note"><a href="{{ route('klini.billing.workspace') }}">Descargar o eliminar mis archivos</a></p>
                @endif
                @if ($canManage)
                    <form method="POST" action="{{ route('klini.billing.portal') }}">
                        @csrf
                        <button type="submit">Gestionar suscripción</button>
                    </form>
                @endif
            </section>
        </div>
    </main>
</body>
</html>
