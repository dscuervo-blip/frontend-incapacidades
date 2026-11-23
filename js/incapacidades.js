// Módulo de incapacidades: listado con filtros, estados por color y detalle.
const COLUMNAS_INCAPACIDADES = 7;

// Etiquetas de tipos y estados; se completan con GET /incapacidades/catalogos.
const CATALOGOS = { tipos: {}, estados: {} };

let consultaIncapacidades = 0; // evita pintar respuestas viejas si el usuario filtra rápido

document.addEventListener('DOMContentLoaded', async () => {
    if (!Layout.iniciar('incapacidades')) return;

    const form = document.getElementById('form-filtros');
    const recargar = retrasar(cargarIncapacidades);

    form.addEventListener('input', (evento) => {
        ocultarMensaje();
        if (evento.target.matches('input[type="search"]')) recargar();
    });
    form.addEventListener('change', (evento) => {
        if (evento.target.matches('select, input[type="date"]')) cargarIncapacidades();
    });
    form.addEventListener('reset', () => {
        ocultarMensaje();
        setTimeout(cargarIncapacidades);
    });
    form.addEventListener('submit', (evento) => evento.preventDefault());

    prepararDialogo(document.getElementById('dialogo-detalle'));

    FormularioIncapacidad.iniciar(() => cargarIncapacidades());
    document.getElementById('btn-nuevo').addEventListener('click', () => FormularioIncapacidad.abrir());

    const catalogos = await cargarCatalogos();
    if (catalogos) FormularioIncapacidad.cargarTipos(catalogos.tipos);
    cargarIncapacidades();
});

async function cargarCatalogos() {
    try {
        const { data } = await apiRequest('incapacidades', '/incapacidades/catalogos');

        const llenar = (idSelect, lista, destino) => {
            const select = document.getElementById(idSelect);
            const opciones = lista.map(({ valor, etiqueta }) => {
                destino[valor] = etiqueta;
                const opcion = crearElemento('option', '', etiqueta);
                opcion.value = valor;
                return opcion;
            });
            select.append(...opciones);
        };

        llenar('filtro-tipo', data.tipos, CATALOGOS.tipos);
        llenar('filtro-estado', data.estados, CATALOGOS.estados);
        return data;
    } catch (error) {
        mostrarMensaje('error', `No se pudieron cargar los tipos y estados: ${error.message}`);
        return null;
    }
}

function leerFiltros() {
    const datos = new FormData(document.getElementById('form-filtros'));
    const parametros = new URLSearchParams();

    for (const [clave, valor] of datos.entries()) {
        const texto = String(valor).trim();
        if (texto) parametros.set(clave, texto);
    }

    return parametros;
}

// Validación en el cliente del rango de fechas.
function validarFiltros() {
    const desde = document.getElementById('filtro-desde');
    const hasta = document.getElementById('filtro-hasta');

    if (desde.value && hasta.value && hasta.value < desde.value) {
        return 'La fecha "Hasta" no puede ser anterior a la fecha "Desde".';
    }

    return '';
}

async function cargarIncapacidades() {
    const tbody = document.getElementById('tabla-incapacidades');
    const total = document.getElementById('total-incapacidades');
    const numero = ++consultaIncapacidades;

    const errorFiltros = validarFiltros();
    if (errorFiltros) {
        filaMensaje(tbody, COLUMNAS_INCAPACIDADES, errorFiltros, 'tabla__vacio--error');
        total.textContent = '';
        return;
    }

    filaMensaje(tbody, COLUMNAS_INCAPACIDADES, 'Cargando incapacidades...');

    try {
        const parametros = leerFiltros().toString();
        const respuesta = await apiRequest('incapacidades', '/incapacidades' + (parametros ? `?${parametros}` : ''));
        if (numero !== consultaIncapacidades) return;

        const { incapacidades } = respuesta.data;
        total.textContent = `${incapacidades.length} ${incapacidades.length === 1 ? 'incapacidad' : 'incapacidades'}`;

        if (!incapacidades.length) {
            filaMensaje(tbody, COLUMNAS_INCAPACIDADES, respuesta.mensaje);
            return;
        }

        tbody.replaceChildren(...incapacidades.map(crearFilaIncapacidad));
    } catch (error) {
        if (numero !== consultaIncapacidades) return;
        total.textContent = '';
        filaMensaje(tbody, COLUMNAS_INCAPACIDADES, 'No se pudo cargar el listado.', 'tabla__vacio--error');
        mostrarMensaje('error', error.message);
    }
}

function nombreEmpleado(incapacidad) {
    return incapacidad.empleado ? incapacidad.empleado.nombre : `Empleado #${incapacidad.empleado_id} (no encontrado)`;
}

function textoDias(dias) {
    return `${dias} ${Number(dias) === 1 ? 'día' : 'días'}`;
}

function crearFilaIncapacidad(incapacidad) {
    const fila = document.createElement('tr');

    const celdaEmpleado = document.createElement('td');
    celdaEmpleado.append(
        crearElemento('strong', 'tabla__principal', nombreEmpleado(incapacidad)),
        crearElemento('span', 'tabla__secundario', incapacidad.empleado ? `Doc. ${incapacidad.empleado.documento}` : ''),
    );

    const celdaEstado = document.createElement('td');
    celdaEstado.appendChild(crearInsignia(incapacidad.estado, CATALOGOS.estados[incapacidad.estado]));

    const celdaAcciones = crearElemento('td', 'tabla__acciones');
    const botonVer = crearElemento('button', 'boton boton--secundario boton--pequeno', 'Ver');
    botonVer.type = 'button';
    botonVer.setAttribute('aria-label', `Ver incapacidad de ${nombreEmpleado(incapacidad)}`);
    botonVer.addEventListener('click', () => verDetalle(incapacidad.id));
    celdaAcciones.appendChild(botonVer);

    fila.append(
        celdaEmpleado,
        crearElemento('td', '', CATALOGOS.tipos[incapacidad.tipo] || incapacidad.tipo),
        crearElemento('td', 'tabla__fechas', `${formatearFecha(incapacidad.fecha_inicio)} – ${formatearFecha(incapacidad.fecha_fin)}`),
        crearElemento('td', 'tabla__numero', textoDias(incapacidad.dias_incapacidad)),
        crearElemento('td', '', incapacidad.entidad_medica),
        celdaEstado,
        celdaAcciones,
    );

    return fila;
}

async function verDetalle(id) {
    const dialogo = document.getElementById('dialogo-detalle');
    const contenido = document.getElementById('detalle-contenido');

    contenido.replaceChildren(crearElemento('p', '', 'Cargando...'));
    dialogo.showModal();

    try {
        const { data: incapacidad } = await apiRequest('incapacidades', `/incapacidades/${id}`);

        const campos = [
            ['Empleado', nombreEmpleado(incapacidad)],
            ['Documento', incapacidad.empleado?.documento || '—'],
            ['Área', incapacidad.empleado?.area || '—'],
            ['Tipo', CATALOGOS.tipos[incapacidad.tipo] || incapacidad.tipo],
            ['Fecha de inicio', formatearFecha(incapacidad.fecha_inicio)],
            ['Fecha de fin', formatearFecha(incapacidad.fecha_fin)],
            ['Días', textoDias(incapacidad.dias_incapacidad)],
            ['Diagnóstico', incapacidad.diagnostico_general],
            ['Entidad médica', incapacidad.entidad_medica],
            ['Observaciones', incapacidad.observaciones || 'Sin observaciones'],
        ];

        const elementos = campos.flatMap(([titulo, valor]) => [
            crearElemento('dt', '', titulo),
            crearElemento('dd', '', valor),
        ]);

        const estado = document.createElement('dd');
        estado.appendChild(crearInsignia(incapacidad.estado, CATALOGOS.estados[incapacidad.estado]));
        elementos.push(crearElemento('dt', '', 'Estado'), estado);

        contenido.replaceChildren(...elementos);
    } catch (error) {
        contenido.replaceChildren(crearElemento('p', 'mensaje mensaje--error', error.message));
    }
}
