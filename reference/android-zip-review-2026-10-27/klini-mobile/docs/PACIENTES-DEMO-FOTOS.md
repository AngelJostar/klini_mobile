# Retratos de pacientes de demostración

Los seis retratos se generaron con Runway el 15 de diciembre de 2026 para las fichas ficticias del perfil médico. Representan personas inventadas con ropa cotidiana y fondo neutro. No proceden de expedientes ni de fotografías de usuarios.

| Paciente ficticio | Imagen incluida |
| --- | --- |
| Elena Campos | `assets/patient-elena.png` |
| Mateo Ruiz | `assets/patient-mateo.png` |
| Lucía Herrera | `assets/patient-lucia.png` |
| Diego Salas | `assets/patient-diego.png` |
| Valeria Santos | `assets/patient-valeria.png` |
| Andrés Navarro | `assets/patient-andres.png` |

Los PNG de 256 × 256 píxeles se incluyen como recursos locales. `PatientPortrait` conserva los círculos de 46 puntos en la lista y 52 en la ficha, con iniciales si falla una imagen. El mapa reutiliza las mismas fotos mediante datos PNG en memoria y conserva las ubicaciones de ejemplo. No se agregan URL de fotografías externas ni se modifican registros persistidos.

Los identificadores de generación, tamaños y hashes están en `artifacts/patient-portraits-20261215/provenance.json`.
