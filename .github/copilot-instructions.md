# Instrucciones de Copilot

- Sigue el stack real, el lockfile, la estructura y los workflows de este repositorio. Prioriza cambios pequeños y comprobables; no introduzcas otros frameworks, proveedores, bases de datos ni herramientas de build sin necesidad.
- Usa HTML semántico, foco visible y navegación por teclado. Prefiere controles nativos antes de agregar ARIA. No declares conformidad WCAG completa por pasar solo una herramienta automática.
- No guardes secretos ni datos personales en código, logs o fixtures. Usa datos de prueba ficticios y los permisos mínimos necesarios. No desactives controles de seguridad ni pruebas para obtener un CI verde.
- Actualiza el README cuando cambien los comandos, las rutas o el despliegue. En la descripción del PR indica lo que se verificó y lo que no; no declares producción lista sin comprobarla.

## Reglas del proyecto

- Verifica `/`, `/cv` y `/cv/preparar` según el alcance. Respeta las siete plantillas y comprueba la impresión A4 cuando cambies la presentación del documento.
- Mantén borradores y análisis ATS en el navegador; nunca incluyas CV reales ni credenciales en commits o logs. La IA del servidor es opcional, requiere consentimiento y no debe recibir contacto directo ni inventar experiencia.
- Usa el Node y pnpm fijados por `package.json` y la CI. Ejecuta `pnpm run quality:check` y las pruebas específicas necesarias, como `pnpm run test:e2e`. Para rendimiento, mide las rutas reales y no relajes los presupuestos de Lighthouse para ocultar regresiones.
