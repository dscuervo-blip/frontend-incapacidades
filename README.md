# frontend-incapacidades

Frontend del Sistema Web de Gestión de Incapacidades Médicas, hecho con **HTML5, CSS3 y JavaScript Vanilla** (sin frameworks ni librerías). Consume por `fetch` las APIs REST de los microservicios del backend (repositorio `Parcial_Final_Incapacidades`).

## Ejecución

1. Levante los 4 microservicios del backend (puertos 8001 a 8004, en `127.0.0.1`). Ver el README del backend.
2. Sirva esta carpeta con un servidor local, por ejemplo:

   ```bash
   php -S 127.0.0.1:5500
   ```

3. Abra `http://127.0.0.1:5500` en el navegador.

Usuarios de los datos de ejemplo: `admin` / `admin123` (administrador) y `gestionhumana` o `gh@empresa.com` / `gh123` (gestión humana).

Las URLs de los microservicios se configuran en `js/config.js`.

## Módulos

| Página | Funciones |
|---|---|
| `index.html` | Inicio de sesión con usuario o correo y contraseña. |
| `pages/dashboard.html` | Accesos a los módulos según el rol, resumen de cifras (empleados activos e incapacidades por estado) y estado de conexión de cada microservicio. |
| `pages/empleados.html` | Listado con búsqueda por nombre, documento, área y estado; detalle; registro y edición con validación; activar o inactivar con confirmación. |
| `pages/incapacidades.html` | Listado con búsqueda por empleado, tipo, estado y rango de fechas; detalle; registro y edición con cálculo de días en vivo; cambio de estado (solo los permitidos) y finalización. |
| `pages/seguimiento.html` | Registro de seguimientos (fecha, estado, comentario, responsable) que actualiza el estado de la incapacidad, e historial en línea de tiempo. |

## Estructura

```
index.html              Inicio de sesión
pages/                  Módulos (dashboard, empleados, incapacidades, seguimiento)
css/styles.css          Estilos (variables, componentes, estados por color, diseño responsive)
js/config.js            URLs de los microservicios, roles y menú de módulos
js/api.js               apiRequest(): fetch con token, JSON y manejo de errores
js/sesion.js            Token en sessionStorage, protección de páginas y expiración de sesión
js/ui.js                Mensajes, validación visual, insignias de estado, diálogos de confirmación
js/layout.js            Barra superior, menú según el rol y cierre de sesión
js/login.js             Página de inicio de sesión
js/dashboard.js         Panel principal
js/empleados.js         Listado, filtros, detalle y cambio de estado de empleados
js/empleado-form.js     Formulario de registro y edición de empleados
js/incapacidades.js     Listado, filtros, detalle, cambio de estado y finalización
js/incapacidad-form.js  Formulario de registro y edición de incapacidades
js/seguimiento.js       Registro de seguimiento e historial
```

## Sesión y seguridad

- El token se guarda en `sessionStorage` y se envía en cada petición como `Authorization: Bearer <token>`.
- Las páginas internas redirigen al login si no hay sesión, y el menú solo muestra los módulos permitidos para el rol.
- Si un servicio responde 401 (token inválido o sesión cerrada), se limpia la sesión y se vuelve al login con un aviso.
- Al cerrar sesión se llama a `POST /logout`, que invalida el token en el backend.
- Todo el texto que viene del servidor se inserta con `textContent`, nunca como HTML.

## Validaciones y mensajes

- Cada formulario valida en el navegador antes de enviar (campos obligatorios, formatos, fechas en orden, fechas no futuras) y vuelve a mostrar, campo por campo, los errores que devuelve el backend (`data.errores`).
- Las operaciones muestran mensajes de éxito o error, y las acciones delicadas (inactivar, finalizar) piden confirmación.
- Los estados se muestran con colores: registrada, en revisión, aprobada, rechazada, finalizada, activo e inactivo.

## Coordinación entre microservicios

Los microservicios no se comunican entre sí. Cuando un seguimiento cambia el estado de una incapacidad, el frontend:

1. Registra el seguimiento en ms-seguimiento (`POST /seguimientos`).
2. Si la respuesta indica `cambia_estado`, actualiza la incapacidad en ms-incapacidades (`PATCH /incapacidades/{id}/estado` o `/finalizar`).
