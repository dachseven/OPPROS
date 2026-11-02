# OPPROS — Centro de Documentación Técnica

Este directorio centraliza toda la documentación técnica, manuales operativos, checklists y reportes de arquitectura de la plataforma **OPPROS**.

---

## Estructura de Documentación

### 1. `manuales/`
- **[`DOCUMENTACION_SISTEMA_ENCUESTAS.txt`](./manuales/DOCUMENTACION_SISTEMA_ENCUESTAS.txt)**:
  Especificación técnica completa del sistema de encuestas, modelos de datos, persistencia en Firestore, autenticación y reglas de seguridad.
- **[`IMPLEMENTACION_MODO_PASO_A_PASO.txt`](./manuales/IMPLEMENTACION_MODO_PASO_A_PASO.txt)**:
  Guía de implementación para la experiencia conversacional "modo paso a paso" (*stepMode*), transiciones y validaciones dinámicas.

### 2. `checklists/`
- **[`CHECKLIST_RESPONSIVE_MOBILE.txt`](./checklists/CHECKLIST_RESPONSIVE_MOBILE.txt)**:
  Guía de verificación y pruebas para diseño responsivo en smartphones, tablets y vistas embebidas en iframe.
- **[`CHECKLIST_REVIEW_ANSWERS_ESDL.txt`](./checklists/CHECKLIST_REVIEW_ANSWERS_ESDL.txt)**:
  Puntos de control para el motor de revisión de respuestas en exámenes/quizzes y compilación ESDL.

### 3. `reportes/`
- **[`REPORTE_ARQUITECTURA_OPPROS.pdf`](./reportes/REPORTE_ARQUITECTURA_OPPROS.pdf)**:
  Reporte ejecutivo en PDF generado automáticamente con el estado arquitectónico de clases, motores y candados de protección.
- **[`plantilla.cuadro`](./reportes/plantilla.cuadro)**:
  Plantilla DSL para generación de cuadros y reportes tabulares vía `generador_cuadros_tokens`.
