// Panel principal.
const DESCRIPCIONES = {
    empleados:     'Registra, edita, busca y activa o inactiva empleados.',
    incapacidades: 'Registra, edita, cambia de estado y finaliza incapacidades.',
    seguimiento:   'Registra el seguimiento y consulta el historial de cada incapacidad.',
};

const SERVICIOS = [
    { id: 'auth',          nombre: 'Autenticación' },
    { id: 'empleados',     nombre: 'Empleados' },
    { id: 'incapacidades', nombre: 'Incapacidades' },
    { id: 'seguimiento',   nombre: 'Seguimiento' },
];

document.addEventListener('DOMContentLoaded', () => {
    const usuario = Layout.iniciar('inicio');
    if (!usuario) return;

    document.getElementById('saludo').textContent = `Bienvenido, ${usuario.nombre}`;

    pintarAccesos(usuario);
    revisarServicios();

    // El resumen usa módulos restringidos a administrador y gestión humana.
    const conAcceso = MODULOS.find((m) => m.id === 'incapacidades').roles.includes(usuario.rol);
    if (conAcceso) pintarResumen();
});

// Cifras rápidas: empleados activos e incapacidades por estado.
async function pintarResumen() {
    const tarjeta = document.getElementById('tarjeta-resumen');
    const contenedor = document.getElementById('resumen-cifras');

    const cifra = (valor, etiqueta, clase = '') => {
        const caja = crearElemento('div', `cifra ${clase}`.trim());
        caja.append(crearElemento('strong', 'cifra__valor', String(valor)), crearElemento('span', 'cifra__etiqueta', etiqueta));
        return caja;
    };

    try {
        const [empleados, incapacidades] = await Promise.all([
            apiRequest('empleados', '/empleados?estado=activo'),
            apiRequest('incapacidades', '/incapacidades'),
        ]);

        const lista = incapacidades.data.incapacidades;
        const contar = (estado) => lista.filter((i) => i.estado === estado).length;

        contenedor.replaceChildren(
            cifra(empleados.data.total, 'Empleados activos'),
            cifra(lista.length, 'Incapacidades'),
            cifra(contar('registrada'), 'Registradas', 'cifra--registrada'),
            cifra(contar('en_revision'), 'En revisión', 'cifra--en_revision'),
            cifra(contar('aprobada'), 'Aprobadas', 'cifra--aprobada'),
            cifra(contar('rechazada'), 'Rechazadas', 'cifra--rechazada'),
            cifra(contar('finalizada'), 'Finalizadas', 'cifra--finalizada'),
        );
        tarjeta.hidden = false;
    } catch (error) {
        // Si algún servicio no responde, el estado de los servicios ya lo muestra.
        console.warn('No se pudo cargar el resumen:', error.message);
    }
}

function pintarAccesos(usuario) {
    const contenedor = document.getElementById('accesos');

    MODULOS
        .filter((m) => m.id !== 'inicio')
        .filter((m) => !m.roles.length || m.roles.includes(usuario.rol))
        .forEach((m) => {
            const tarjeta = document.createElement('a');
            tarjeta.href = RAIZ + m.pagina;
            tarjeta.className = 'tarjeta tarjeta--enlace';

            const icono = document.createElement('span');
            icono.className = 'tarjeta__icono';
            icono.setAttribute('aria-hidden', 'true');
            icono.textContent = m.icono;

            const titulo = document.createElement('h2');
            titulo.textContent = m.titulo;

            const texto = document.createElement('p');
            texto.textContent = DESCRIPCIONES[m.id] || '';

            tarjeta.append(icono, titulo, texto);
            contenedor.appendChild(tarjeta);
        });
}

// Consulta GET /sesion en cada microservicio para comprobar que está activo y acepta el token.
function revisarServicios() {
    const lista = document.getElementById('estado-servicios');

    SERVICIOS.forEach(async (servicio) => {
        const item = document.createElement('li');
        item.className = 'estado-servicios__item';
        item.innerHTML = '<span class="punto punto--pendiente" aria-hidden="true"></span><span class="estado-servicios__nombre"></span><span class="estado-servicios__texto">Comprobando...</span>';
        item.querySelector('.estado-servicios__nombre').textContent = servicio.nombre;
        lista.appendChild(item);

        const punto = item.querySelector('.punto');
        const texto = item.querySelector('.estado-servicios__texto');

        try {
            await apiRequest(servicio.id, '/sesion');
            punto.className = 'punto punto--ok';
            texto.textContent = 'Conectado';
        } catch (error) {
            punto.className = 'punto punto--error';
            texto.textContent = error.status ? error.message : 'Sin conexión';
        }
    });
}
