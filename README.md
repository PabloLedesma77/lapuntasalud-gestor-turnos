# LaPuntaSALUD - Sistema de Gestión de Turnos Clínicos

Proyecto integrador desarrollado para la **Tecnicatura Universitaria en Desarrollo de Software (ULP)**. Es una aplicación web pensada para administrar la agenda de turnos, consultorios, pacientes y cobros de una clínica médica en La Punta, San Luis.

## ¿Qué hace el sistema?

- **Inicio (`index.html`):** Muestra un resumen del movimiento de la clínica, los próximos turnos activos para confirmar o marcar como atendidos, el estado de los consultorios en el día y acceso directo para enviar recordatorios por WhatsApp.
- **Turnos y Agenda (`turnos.html`):** Permite registrar turnos buscando al paciente por DNI para autocompletar sus datos si ya vino antes. Muestra una grilla con los horarios libres según los días y franja horaria de cada profesional, bloquea rangos ocupados según la duración de cada práctica, calcula descuentos o recargos según el medio de pago, permite reprogramar turnos y genera un comprobante imprimible.
- **Especialistas y Nomenclador (`especialistas.html`):** Lista los profesionales habilitados con filtros por área o turno (mañana/tarde) y muestra el nomenclador de prácticas con un selector para calcular valores según cobertura (Efectivo, DOSEP, Transferencia, Débito o Crédito).
- **Pacientes (`pacientes.html`):** Padrón de pacientes únicos con su historial completo de consultas realizadas y el total abonado.
- **Estadísticas y Caja (`estadisticas.html`):** Gráficos de demanda por especialidad, estado de los turnos e ingresos por medio de pago, con filtro histórico o mensual.

## Contenidos de la carrera aplicados

- **HTML5 y CSS3:** Maquetado con etiquetas semánticas (`header`, `nav`, `main`, `section`, `article`, `footer`, tablas, formularios y listas), diseño adaptable con Flexbox y CSS Grid, menús desplegables con `:hover` y estilos de impresión (`@media print`) para los tickets.
- **JavaScript (POO, DOM y BOM):** Modelado con clases (`Profesional`, `Prestacion`, `MedioPago`, `Cliente`, `Turno`, `Validador`), validación de campos con expresiones regulares (Regex), actualización dinámica del DOM, uso del BOM (`URLSearchParams` para pasar filtros entre páginas y `window.print()`), consumo de datos con `fetch` / `async-await` y gráficos con `Chart.js`.
- **Base de Datos Relacional (SQL Server):** Diseño normalizado en 6 tablas (`Especialidades`, `Profesionales`, `Prestaciones`, `MediosPago`, `Clientes`, `Turnos`) con claves primarias, foráneas y restricciones (`UNIQUE`, `CHECK`), consultas con `INNER JOIN`, `LEFT JOIN` y funciones de agregación (`COUNT`, `SUM`, `MAX`, `GROUP BY`), 3 vistas (`VIEW`) y un procedimiento almacenado (`sp_RegistrarTurno`) que valida días de atención, horarios y superposiciones antes de insertar.
- **Servidor de conexión (Node.js + Express):** Servidor local liviano que recibe las peticiones del navegador y ejecuta consultas parametrizadas contra SQL Server.

## Cómo ejecutarlo en local

1. Abrir **SQL Server Management Studio (SSMS)** y ejecutar el script SQL para crear la base `GestorTurnosDB` junto con sus tablas, vistas, procedimiento almacenado y datos de prueba.
2. Abrir la carpeta del proyecto en la terminal e instalar las dependencias:
   ```bash
   npm install