// Formulario dinámico para registrar y editar incapacidades.
const DIAS_MAXIMOS_INCAPACIDAD = 180;

const FormularioIncapacidad = {
    alGuardar: null,
    incapacidadId: null,
    empleadosCargados: false,

    iniciar(alGuardar) {
        this.alGuardar = alGuardar;
        this.dialogo = document.getElementById('dialogo-formulario');
        this.form = document.getElementById('form-incapacidad');
        this.boton = document.getElementById('btn-guardar');
        this.dias = document.getElementById('inc-dias');

        prepararDialogo(this.dialogo);

        this.form.addEventListener('submit', (evento) => {
            evento.preventDefault();
            this.guardar();
        });

        this.form.addEventListener('input', (evento) => {
            // Quita el error de un campo cuando el usuario lo corrige.
            if (evento.target.closest('.campo--invalido')) marcarCampo(evento.target, '');
            if (evento.target.type === 'date') this.actualizarDias();
        });

        // La fecha de fin no puede ser anterior a la de inicio.
        this.form.fecha_inicio.addEventListener('change', () => {
            this.form.fecha_fin.min = this.form.fecha_inicio.value;
        });
    },

    // Llena el select de tipos con el catálogo del backend.
    cargarTipos(tipos) {
        const opciones = tipos.map(({ valor, etiqueta }) => {
            const opcion = crearElemento('option', '', etiqueta);
            opcion.value = valor;
            return opcion;
        });
        this.form.tipo.append(...opciones);
    },

    // Solo se pueden registrar incapacidades a empleados activos.
    async cargarEmpleados() {
        const select = this.form.empleado_id;
        select.disabled = true;

        try {
            const { data } = await apiRequest('empleados', '/empleados?estado=activo');
            const opciones = data.empleados.map((empleado) => {
                const opcion = crearElemento('option', '', `${empleado.nombres} ${empleado.apellidos} — ${empleado.documento}`);
                opcion.value = empleado.id;
                return opcion;
            });
            const vacia = crearElemento('option', '', opciones.length ? 'Seleccione un empleado' : 'No hay empleados activos');
            vacia.value = '';
            select.replaceChildren(vacia, ...opciones);
            this.empleadosCargados = true;
        } catch (error) {
            const vacia = crearElemento('option', '', 'No se pudieron cargar los empleados');
            vacia.value = '';
            select.replaceChildren(vacia);
            this.mostrarMensajeFormulario(error.message);
        } finally {
            select.disabled = false;
        }
    },

    // Sin incapacidad: modo registrar. Con incapacidad: modo editar (el empleado no se puede cambiar).
    abrir(incapacidad = null) {
        this.incapacidadId = incapacidad ? incapacidad.id : null;
        this.form.reset();
        this.limpiarErrores();
        document.getElementById('formulario-mensaje').hidden = true;

        document.getElementById('formulario-titulo').textContent = incapacidad ? 'Editar incapacidad' : 'Nueva incapacidad';
        this.boton.textContent = this.textoBoton();

        const select = this.form.empleado_id;
        if (incapacidad) {
            const opcion = crearElemento('option', '', nombreEmpleado(incapacidad));
            opcion.value = incapacidad.empleado_id;
            select.replaceChildren(opcion);
            select.disabled = true;

            ['tipo', 'entidad_medica', 'fecha_inicio', 'fecha_fin', 'diagnostico_general', 'observaciones']
                .forEach((campo) => { this.form[campo].value = incapacidad[campo] ?? ''; });
        } else {
            select.disabled = false;
            // La lista se recarga cada vez para reflejar empleados activados o inactivados.
            this.cargarEmpleados();
        }

        this.form.fecha_fin.min = this.form.fecha_inicio.value;
        this.actualizarDias();

        this.dialogo.showModal();
        (incapacidad ? this.form.tipo : select).focus();
    },

    textoBoton() {
        return this.incapacidadId ? 'Guardar cambios' : 'Registrar';
    },

    // Muestra los días calculados mientras el usuario elige las fechas.
    actualizarDias() {
        const dias = calcularDias(this.form.fecha_inicio.value, this.form.fecha_fin.value);
        this.dias.classList.toggle('dias-calculados--error', dias !== null && dias < 1);

        if (dias === null) {
            this.dias.textContent = 'Seleccione las fechas';
        } else if (dias < 1) {
            this.dias.textContent = 'Fechas en orden incorrecto';
        } else {
            this.dias.textContent = `${dias} ${dias === 1 ? 'día' : 'días'}`;
        }
    },

    leerDatos() {
        const datos = Object.fromEntries(new FormData(this.form).entries());
        Object.keys(datos).forEach((clave) => { datos[clave] = String(datos[clave]).trim(); });
        return datos;
    },

    // Validación en el cliente (el backend vuelve a validar todo).
    validar(datos) {
        const errores = {};
        const obligatorios = {
            empleado_id: 'Seleccione el empleado.',
            tipo: 'Seleccione el tipo de incapacidad.',
            entidad_medica: 'Ingrese la entidad médica.',
            fecha_inicio: 'Seleccione la fecha de inicio.',
            fecha_fin: 'Seleccione la fecha de fin.',
            diagnostico_general: 'Ingrese el diagnóstico.',
        };
        if (this.incapacidadId) delete obligatorios.empleado_id; // al editar no se cambia el empleado

        Object.entries(obligatorios).forEach(([campo, mensaje]) => {
            if (!datos[campo]) errores[campo] = mensaje;
        });

        const dias = calcularDias(datos.fecha_inicio, datos.fecha_fin);
        if (dias !== null && dias < 1) {
            errores.fecha_fin = 'La fecha de fin no puede ser anterior a la de inicio.';
        } else if (dias !== null && dias > DIAS_MAXIMOS_INCAPACIDAD) {
            errores.fecha_fin = `Una incapacidad no puede superar ${DIAS_MAXIMOS_INCAPACIDAD} días.`;
        }

        if (datos.entidad_medica.length > 150) errores.entidad_medica = 'Máximo 150 caracteres.';
        if (datos.diagnostico_general.length > 1000) errores.diagnostico_general = 'Máximo 1000 caracteres.';
        if (datos.observaciones.length > 1000) errores.observaciones = 'Máximo 1000 caracteres.';

        return errores;
    },

    mostrarErrores(errores) {
        this.limpiarErrores();
        Object.entries(errores).forEach(([campo, mensaje]) => {
            if (this.form[campo]) marcarCampo(this.form[campo], mensaje);
        });
        const primero = Object.keys(errores).find((campo) => this.form[campo]);
        if (primero) this.form[primero].focus();
    },

    limpiarErrores() {
        this.form.querySelectorAll('.campo').forEach((campo) => {
            campo.classList.remove('campo--invalido');
            const error = campo.querySelector('.campo__error');
            if (error) error.textContent = '';
        });
    },

    mostrarMensajeFormulario(texto) {
        const caja = document.getElementById('formulario-mensaje');
        caja.textContent = texto;
        caja.className = 'mensaje mensaje--error';
        caja.hidden = false;
    },

    async guardar() {
        const datos = this.leerDatos();
        document.getElementById('formulario-mensaje').hidden = true;

        const errores = this.validar(datos);
        if (Object.keys(errores).length) {
            this.mostrarErrores(errores);
            return;
        }

        this.boton.disabled = true;
        this.boton.textContent = 'Guardando...';

        try {
            const respuesta = this.incapacidadId
                ? await apiRequest('incapacidades', `/incapacidades/${this.incapacidadId}`, { method: 'PUT', body: datos })
                : await apiRequest('incapacidades', '/incapacidades', { method: 'POST', body: datos });

            this.dialogo.close();
            if (this.alGuardar) await this.alGuardar(respuesta.data);
            mostrarMensaje('exito', `${respuesta.mensaje} Días de incapacidad: ${respuesta.data.dias_incapacidad}.`);
        } catch (error) {
            // Errores por campo devueltos por el backend (por ejemplo, fechas que se cruzan).
            if (error.datos?.data?.errores) this.mostrarErrores(error.datos.data.errores);
            this.mostrarMensajeFormulario(error.message);
        } finally {
            this.boton.disabled = false;
            this.boton.textContent = this.textoBoton();
        }
    },
};

// Días entre dos fechas AAAA-MM-DD contando ambos extremos. null si falta alguna.
function calcularDias(inicio, fin) {
    if (!inicio || !fin) return null;
    const [a1, m1, d1] = inicio.split('-').map(Number);
    const [a2, m2, d2] = fin.split('-').map(Number);
    const diferencia = Date.UTC(a2, m2 - 1, d2) - Date.UTC(a1, m1 - 1, d1);
    return Math.round(diferencia / 86400000) + 1;
}
