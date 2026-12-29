@php
    $sizeLabel = static function (int $bytes): string {
        return match (true) {
            $bytes >= 1_000_000_000 => round($bytes / 1_000_000_000, 2).' GB',
            $bytes >= 1_000_000 => round($bytes / 1_000_000, 2).' MB',
            $bytes >= 1_000 => round($bytes / 1_000, 1).' KB',
            default => $bytes.' B',
        };
    };
@endphp
<!doctype html>
<html lang="es-MX">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="referrer" content="no-referrer">
    <title>Mi espacio de IA Integrada · Klini</title>
    <style>
        * { box-sizing: border-box; }
        body {
            margin: 0;
            background: #f5f8f8;
            color: #082441;
            font: 1rem/1.5 system-ui, sans-serif;
            overflow-wrap: anywhere;
        }
        header, main { width: min(60rem, 100% - 2rem); margin-inline: auto; }
        header, .file, .usage { display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
        header { padding-block: 1rem; }
        .brand { font-size: 1.65rem; font-weight: 800; letter-spacing: -.05em; }
        .brand::after { content: "."; color: #00aaa5; }
        a { color: #075e56; font-weight: 600; text-underline-offset: .2em; padding-block: .75rem; }
        main {
            margin-block: clamp(.5rem, 3vw, 2rem) 2rem;
            border-radius: 1.5rem;
            overflow: hidden;
            background: #fff;
            box-shadow: 0 1rem 3rem #0824410d, 0 0 0 1px #d8e2e4;
        }
        h1, h2, h3, p, ul { margin: 0; }
        h1, section { padding: clamp(1.25rem, 4vw, 2rem); }
        h1 {
            color: #fff;
            background: linear-gradient(120deg, #082441 35%, #075e56);
            font-size: clamp(1.8rem, 5vw, 2.3rem);
            line-height: 1.15;
            letter-spacing: -.04em;
        }
        h2 { font-size: 1.3rem; line-height: 1.3; }
        h3 { font-size: 1rem; margin-bottom: .4rem; }
        .columns { display: grid; }
        section { min-width: 0; }
        section + section { background: #f8fbfb; border-top: 1px solid #d8e2e4; }
        .note, small { display: block; color: #4c6370; font-size: .93rem; }
        .note { margin-top: .5rem; }
        .error { padding: 1rem 1.25rem; background: #fff1ef; color: #962c23; }
        .answer { margin-top: 1rem; padding: 1rem; background: #e8f8f5; border-radius: 1rem; }
        .answer p { white-space: pre-wrap; }
        label { display: block; font-weight: 600; margin-top: 1.1rem; }
        input, textarea, select, button { font: inherit; accent-color: #087f73; }
        textarea, select, input[type="file"] {
            display: block;
            width: 100%;
            min-width: 0;
            margin-top: .5rem;
            border: 1px solid #80999c;
            border-radius: .75rem;
            padding: .7rem;
            background: #fff;
            color: inherit;
        }
        textarea { resize: vertical; }
        .consent { display: flex; align-items: flex-start; gap: .75rem; font-weight: 400; cursor: pointer; }
        input[type="checkbox"] { flex: none; width: 1.3rem; height: 1.3rem; margin: .12rem 0 0; }
        button {
            width: 100%;
            margin-top: 1rem;
            padding: .85rem 1rem;
            border: 0;
            border-radius: 2rem;
            background: #087f73;
            color: #fff;
            font-weight: 650;
            cursor: pointer;
        }
        button:hover { background: #075e56; }
        :focus-visible { outline: 3px solid #1268ba; outline-offset: 3px; }
        .usage { margin-top: 1rem; font-size: .93rem; }
        progress { display: block; width: 100%; height: 1rem; margin-top: .25rem; accent-color: #087f73; }
        ul { list-style: none; padding: 0; margin-top: 1.25rem; }
        li { border-top: 1px solid #d8e2e4; padding-top: .75rem; }
        .file a { flex: none; }
        summary { width: fit-content; color: #9e2823; font-weight: 600; cursor: pointer; padding-block: .65rem; }
        details form { margin-bottom: 1rem; }
        details button { background: #9e2823; }
        details button:hover { background: #7c1d19; }
        @media (min-width: 48rem) {
            .columns.active { grid-template-columns: 1.15fr 1fr; }
            section + section { border-top: 0; border-left: 1px solid #d8e2e4; }
        }
    </style>
</head>
<body>
    <header>
        <span class="brand">Klini</span>
        <a href="{{ route('klini.billing.plan') }}">Ver mi suscripción</a>
    </header>
    <main>
        <h1>IA Integrada</h1>
        @if ($error !== null)
            <p class="error" role="alert">{{ $error }}</p>
        @endif
        <div class="columns{{ $active ? ' active' : '' }}">
            @if ($active)
                <section aria-labelledby="assistant">
                    <h2 id="assistant">Consulta un texto</h2>
                    <p class="note">La IA puede equivocarse. No uses sus respuestas como consejo médico ni como diagnóstico.</p>
                    @if ($answer !== null)
                        <div class="answer" role="status">
                            <h3>Respuesta de la IA</h3>
                            <p>{{ $answer }}</p>
                        </div>
                    @endif
                    <form method="POST" action="{{ route('klini.billing.ask') }}" autocomplete="off">
                        @csrf
                        <label for="task">¿Qué quieres hacer?</label>
                        <select id="task" name="task" required>
                            <option value="summary">Resumir el texto</option>
                            <option value="terms">Entender términos médicos</option>
                            <option value="question">Hacer una pregunta</option>
                        </select>
                        <label for="text">Pega el texto</label>
                        <p class="note" id="text-help">Elimina nombres, números de expediente, datos de contacto y otros identificadores. Máximo 12 000 caracteres.</p>
                        <textarea id="text" name="text" rows="6" maxlength="12000" required spellcheck="false" aria-describedby="text-help"></textarea>
                        <label for="question">Tu pregunta</label>
                        <p class="note" id="question-help">Obligatoria solo si eliges «Hacer una pregunta». Máximo 800 caracteres.</p>
                        <textarea id="question" name="question" rows="2" maxlength="800" spellcheck="false" aria-describedby="question-help"></textarea>
                        <label class="consent">
                            <input type="checkbox" name="consent" value="1" required>
                            <span>Autorizo a Klini a enviar a OpenAI solo el texto que pegué y, en su caso, mi pregunta, sin identificadores personales. Mis archivos guardados no se envían.</span>
                        </label>
                        <button type="submit">Consultar a la IA</button>
                    </form>
                </section>
            @endif
            <section aria-labelledby="files">
                <h2 id="files">Mis archivos</h2>
                @if (! $active)
                    <p class="note">Puedes descargar o eliminar tus archivos. Para subir archivos o consultar a la IA necesitas una suscripción activa.</p>
                @endif
                <div class="usage" id="usage">
                    <span>{{ $sizeLabel($storage['used']) }} en uso</span>
                    <span>{{ $sizeLabel($storage['limit']) }} en total</span>
                </div>
                <progress aria-labelledby="usage" value="{{ $storage['used'] }}" max="{{ $storage['limit'] }}"></progress>
                @if ($active)
                    <form method="POST" action="{{ route('klini.billing.upload') }}" enctype="multipart/form-data">
                        @csrf
                        <label for="file">Selecciona un archivo</label>
                        <p class="note" id="file-help">PDF, PNG o JPEG de hasta 10 MB.</p>
                        <input type="file" id="file" name="file" accept="application/pdf,image/png,image/jpeg" required aria-describedby="file-help">
                        <button type="submit">Subir archivo</button>
                    </form>
                @endif
                <ul>
                    @forelse ($storage['files'] as $file)
                        <li>
                            <div class="file">
                                <div><strong><bdi>{{ $file['name'] }}</bdi></strong><small>{{ $sizeLabel($file['size']) }}</small></div>
                                <a href="{{ route('klini.billing.download', ['id' => $file['id']]) }}" aria-label="Descargar {{ $file['name'] }}">Descargar</a>
                            </div>
                            <details>
                                <summary aria-label="Eliminar {{ $file['name'] }}">Eliminar</summary>
                                <form method="POST" action="{{ route('klini.billing.delete', ['id' => $file['id']]) }}">
                                    @csrf
                                    @method('DELETE')
                                    <p>¿Quieres eliminar <bdi>{{ $file['name'] }}</bdi>? Esta acción no se puede deshacer.</p>
                                    <button type="submit">Confirmar eliminación</button>
                                </form>
                            </details>
                        </li>
                    @empty
                        <li class="note">Aún no tienes archivos guardados.</li>
                    @endforelse
                </ul>
            </section>
        </div>
    </main>
</body>
</html>
