# Fotos de los perfiles de demostración

Los retratos son ficticios y se generaron con Runway el 17 de diciembre de 2026 para la presentación de Klini. No son fotografías de pacientes, familiares o profesionales reales, ni acreditan identidad o verificación profesional.

| Perfil de demostración | Archivo local |
| --- | --- |
| Sofía Martínez, general y médico | `assets/account-sofia.png` |
| Mateo Salinas | `assets/account-mateo.png` |
| Valentina Salinas | `assets/account-valentina.png` |
| Max, perro | `assets/account-max.png` |
| Luna, gato | `assets/account-luna.png` |

Cada archivo PNG de 256×256 está incluido en la app. El manifiesto `artifacts/account-portraits-20261217/provenance.json` registra la tarea de origen, tamaño y SHA-256. Los originales de trabajo permanecen en `tmp/account-portraits-originals-20261217/`.

AccountProfilePortrait limita la selección de fotos a los identificadores de ejemplo conocidos. El perfil profesional de la cuenta de Sofía comparte la fotografía de su perfil general y conserva el aro médico existente. Los perfiles ajenos a esos ejemplos mantienen sus iniciales; si falla la carga de una foto también se muestran iniciales. No se añade un campo persistido de foto ni un servicio de carga.

Tu cuenta, Información del perfil y el avatar superior utilizan las mismas fuentes locales. La app no consulta servidores de imágenes ni sube fotos al mostrar estos perfiles.
