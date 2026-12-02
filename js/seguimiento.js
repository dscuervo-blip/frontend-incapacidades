// Módulo de seguimiento: registra el seguimiento de una incapacidad y actualiza su estado.
//
// Los microservicios no se comunican entre sí, así que el frontend coordina:
//   1. POST /seguimientos en ms-seguimiento (valida incapacidad, estado y usuario).
//   2. Si el estado cambió, PATCH /incapacidades/{id}/estado (o /finalizar) en ms-incapacidades.
const ESTADOS_INCAPACIDAD = {};
const TIPOS_INCAPACIDAD = {};
let incapacidades = [];

document.addEventListener('DOMContentLoaded', async () => {
    if (!Layout.iniciar('seguimiento')) return;

    const usuario = Sesion.usuario();
    document.getElementById('seg-responsable').textContent = `${usuario.nombre} (${usuario.usuario})`;

    const form = document.getElementById('form-seguimiento');
    form.fecha.max = hoyIso();
    form.addEventListener('submit', (evento) => {
        evento.preventDefault();
        registrarSeguimiento();
    });
    form.addEventListener('reset', () => setTimeout(() => prepararFormulario(incapacidadSeleccionada())));
    form.addEventListener('input', (evento) => {
        if (evento.target.closest('.campo--invalido')) marcarCampo(evento.target, '');
    });

    const select = document.getElementById('seg-incapacidad');
    select.addEventListener('change', () => {
        ocultarMensaje();
        mostrarIncapacidad(incapacidadSeleccionada());
    });

    await cargarCatalogos();

    // Permite llegar desde el módulo de incapacidades con ?incapacidad=ID
    const desdeUrl = new URLSearchParams(window.location.search).get('incapacidad');
    await cargarIncapacidades(desdeUrl);
});

function hoyIso() {
    const hoy = new Date();
    const mes = String(hoy.getMonth() + 1).padStart(2, '0');
    const dia = String(hoy.getDate()).padStart(2, '0');
    return `${hoy.getFullYear()}-${mes}-${dia}`;
}

async function cargarCatalogos() {
    try {
        const { data } = await apiRequest('incapacidades', '/incapacidades/catalogos');
        data.estados.forEach(({ valor, etiqueta }) => { ESTADOS_INCAPACIDAD[valor] = etiqueta; });
        data.tipos.forEach(({ valor, etiqueta }) => { TIPOS_INCAPACIDAD[valor] = etiqueta; });
    } catch (error) {
        mostrarMensaje('error', `No se pudieron cargar los estados: ${error.message}`);
    }
}

function nombreEstado(estado) {
    return ESTADOS_INCAPACIDAD[estado] || estado;
}

function nombreEmpleadoDe(incapacidad) {
    return incapacidad.empleado ? incapacidad.empleado.nombre : `Empleado #${incapacidad.empleado_id}`;
}

function incapacidadSeleccionada() {
    const id = Number(document.getElementById('seg-incapacidad').value);
    return incapacidades.find((incapacidad) => incapacidad.id === id) || null;
}

// Llena el selector de incapacidades y conserva (o aplica) la selección.
async function cargarIncapacidades(idSeleccionado = null) {
    const select = document.getElementById('seg-incapacidad');
    const elegido = idSeleccionado ?? select.value;

    try {
        const { data } = await apiRequest('incapacidades', '/incapacidades');
        incapacidades = data.incapacidades;

        const vacia = crearElemento('option', '', incapacidades.length ? 'Seleccione una incapacidad' : 'No hay incapacidades registradas');
        vacia.value = '';
        const opciones = incapacidades.map((incapacidad) => {
            const texto = `${nombreEmpleadoDe(incapacidad)} · ${formatearFecha(incapacidad.fecha_inicio)} – ${formatearFecha(incapacidad.fecha_fin)} · ${nombreEstado(incapacidad.estado)}`;
            const opcion = crearElemento('option', '', texto);
            opcion.value = incapacidad.id;
            return opcion;
        });
        select.replaceChildren(vacia, ...opciones);

        select.value = incapacidades.some((incapacidad) => String(incapacidad.id) === String(elegido)) ? String(elegido) : '';
        if (elegido && !select.value) mostrarMensaje('error', 'La incapacidad indicada no existe.');
    } catch (error) {
        const vacia = crearElemento('option', '', 'No se pudieron cargar las incapacidades');
        vacia.value = '';
        select.replaceChildren(vacia);
        mostrarMensaje('error', error.message);
    }

    mostrarIncapacidad(incapacidadSeleccionada());
}

function mostrarIncapacidad(incapacidad) {
    const resumen = document.getElementById('resumen-incapacidad');
    resumen.hidden = !incapacidad;

    if (incapacidad) {
        const campos = [
            ['Empleado', `${nombreEmpleadoDe(incapacidad)}${incapacidad.empleado ? ` · Doc. ${incapacidad.empleado.documento}` : ''}`],
            ['Tipo', TIPOS_INCAPACIDAD[incapacidad.tipo] || incapacidad.tipo],
            ['Periodo', `${formatearFecha(incapacidad.fecha_inicio)} – ${formatearFecha(incapacidad.fecha_fin)} (${incapacidad.dias_incapacidad} días)`],
            ['Diagnóstico', incapacidad.diagnostico_general],
        ];
        const elementos = campos.flatMap(([titulo, valor]) => [crearElemento('dt', '', titulo), crearElemento('dd', '', valor)]);
        const estado = document.createElement('dd');
        estado.appendChild(crearInsignia(incapacidad.estado, nombreEstado(incapacidad.estado)));
        elementos.push(crearElemento('dt', '', 'Estado actual'), estado);
        resumen.replaceChildren(...elementos);
    }

    prepararFormulario(incapacidad);
    cargarHistorial(incapacidad);
}

// Activa el formulario y ofrece solo los estados válidos para la incapacidad elegida.
function prepararFormulario(incapacidad) {
    const form = document.getElementById('form-seguimiento');
    const ayuda = document.getElementById('seguimiento-ayuda');
    document.getElementById('seguimiento-campos').disabled = !incapacidad;
    document.getElementById('formulario-mensaje').hidden = true;
    form.querySelectorAll('.campo--invalido').forEach((campo) => {
        campo.classList.remove('campo--invalido');
        campo.querySelector('.campo__error').textContent = '';
    });

    const vacia = crearElemento('option', '', 'Seleccione el estado');
    vacia.value = '';

    if (!incapacidad) {
        ayuda.textContent = 'Seleccione una incapacidad para registrar su seguimiento.';
        form.estado.replaceChildren(vacia);
        return;
    }

    const siguientes = incapacidad.estados_siguientes || [];
    ayuda.textContent = siguientes.length
        ? 'Puede dejar solo un comentario o cambiar el estado de la incapacidad.'
        : 'Esta incapacidad está cerrada: solo se pueden registrar comentarios.';

    const actual = crearElemento('option', '', `Sin cambio (sigue ${nombreEstado(incapacidad.estado)})`);
    actual.value = incapacidad.estado;
    const opciones = siguientes.map((estado) => {
        const opcion = crearElemento('option', '', `Cambiar a ${nombreEstado(estado)}`);
        opcion.value = estado;
        return opcion;
    });
    form.estado.replaceChildren(vacia, actual, ...opciones);

    if (!form.fecha.value) form.fecha.value = hoyIso();
}

// Validación en el cliente (el backend vuelve a validar todo).
function validarSeguimiento(datos) {
    const errores = {};
    if (!datos.fecha) errores.fecha = 'Seleccione la fecha.';
    else if (datos.fecha > hoyIso()) errores.fecha = 'La fecha no puede ser futura.';
    if (!datos.estado) errores.estado = 'Seleccione el estado.';
    if (!datos.comentario) errores.comentario = 'Escriba un comentario.';
    else if (datos.comentario.length < 5) errores.comentario = 'El comentario debe tener al menos 5 caracteres.';
    return errores;
}

function mostrarErroresSeguimiento(errores) {
    const form = document.getElementById('form-seguimiento');
    Object.entries(errores).forEach(([campo, mensaje]) => {
        if (form[campo]) marcarCampo(form[campo], mensaje);
    });
    const primero = Object.keys(errores).find((campo) => form[campo]);
    if (primero) form[primero].focus();
}

async function registrarSeguimiento() {
    const form = document.getElementById('form-seguimiento');
    const caja = document.getElementById('formulario-mensaje');
    const boton = document.getElementById('btn-guardar');
    const incapacidad = incapacidadSeleccionada();
    caja.hidden = true;
    ocultarMensaje();

    if (!incapacidad) {
        mostrarMensaje('error', 'Seleccione una incapacidad.');
        return;
    }

    const datos = {
        incapacidad_id: incapacidad.id,
        fecha: form.fecha.value,
        estado: form.estado.value,
        comentario: form.comentario.value.trim(),
    };

    const errores = validarSeguimiento(datos);
    if (Object.keys(errores).length) {
        mostrarErroresSeguimiento(errores);
        return;
    }

    boton.disabled = true;
    boton.textContent = 'Guardando...';

    try {
        // 1. Registrar el seguimiento.
        const respuesta = await apiRequest('seguimiento', '/seguimientos', { method: 'POST', body: datos });
        let mensaje = respuesta.mensaje;
        let tipo = 'exito';

        // 2. Si el estado cambió, actualizarlo en ms-incapacidades.
        if (respuesta.data.cambia_estado) {
            try {
                const ruta = datos.estado === 'finalizada'
                    ? `/incapacidades/${incapacidad.id}/finalizar`
                    : `/incapacidades/${incapacidad.id}/estado`;
                await apiRequest('incapacidades', ruta, {
                    method: 'PATCH',
                    body: datos.estado === 'finalizada' ? null : { estado: datos.estado },
                });
                mensaje += ` La incapacidad pasó a "${nombreEstado(datos.estado)}".`;
            } catch (error) {
                tipo = 'error';
                mensaje += ` Pero no se pudo actualizar el estado de la incapacidad: ${error.message}`;
            }
        }

        form.reset();
        await cargarIncapacidades(incapacidad.id);
        mostrarMensaje(tipo, mensaje);
    } catch (error) {
        if (error.datos?.data?.errores) mostrarErroresSeguimiento(error.datos.data.errores);
        caja.textContent = error.message;
        caja.className = 'mensaje mensaje--error';
        caja.hidden = false;
    } finally {
        boton.disabled = false;
        boton.textContent = 'Registrar seguimiento';
    }
}

// ---------- Historial (línea de tiempo) ----------
let consultaHistorial = 0; // evita pintar un historial viejo si el usuario cambia rápido de incapacidad

async function cargarHistorial(incapacidad) {
    const lista = document.getElementById('historial');
    const aviso = document.getElementById('historial-vacio');
    const total = document.getElementById('total-historial');
    const numero = ++consultaHistorial;

    lista.replaceChildren();
    total.textContent = '';

    if (!incapacidad) {
        aviso.textContent = 'Seleccione una incapacidad para ver su historial.';
        aviso.className = 'ayuda';
        aviso.hidden = false;
        return;
    }

    aviso.textContent = 'Cargando historial...';
    aviso.className = 'ayuda';
    aviso.hidden = false;

    try {
        const { data, mensaje } = await apiRequest('seguimiento', `/seguimientos/incapacidad/${incapacidad.id}`);
        if (numero !== consultaHistorial) return;

        total.textContent = `${data.total} ${data.total === 1 ? 'registro' : 'registros'}`;

        if (!data.seguimientos.length) {
            aviso.textContent = mensaje;
            return;
        }

        aviso.hidden = true;
        // Lo más reciente arriba.
        lista.replaceChildren(...data.seguimientos.slice().reverse().map(crearItemHistorial));
    } catch (error) {
        if (numero !== consultaHistorial) return;
        aviso.textContent = `No se pudo cargar el historial: ${error.message}`;
        aviso.className = 'ayuda ayuda--error';
    }
}

function crearItemHistorial(seguimiento) {
    const item = crearElemento('li', `linea-tiempo__item linea-tiempo__item--${seguimiento.estado}`);

    const cabecera = crearElemento('div', 'linea-tiempo__cabecera');
    const fecha = crearElemento('time', 'linea-tiempo__fecha', formatearFecha(seguimiento.fecha));
    fecha.dateTime = seguimiento.fecha;
    cabecera.append(fecha, crearInsignia(seguimiento.estado, nombreEstado(seguimiento.estado)));

    if (seguimiento.cambio_estado) {
        cabecera.appendChild(crearElemento(
            'span',
            'linea-tiempo__cambio',
            `${nombreEstado(seguimiento.estado_anterior)} → ${nombreEstado(seguimiento.estado)}`,
        ));
    } else if (seguimiento.estado_anterior === null) {
        cabecera.appendChild(crearElemento('span', 'linea-tiempo__cambio', 'Primer registro'));
    }

    item.append(
        cabecera,
        crearElemento('p', 'linea-tiempo__comentario', seguimiento.comentario),
        crearElemento('p', 'linea-tiempo__autor', `Responsable: ${seguimiento.responsable_nombre} (${seguimiento.usuario_responsable})`),
    );

    return item;
}
