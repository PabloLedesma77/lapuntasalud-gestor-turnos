class Profesional {
    constructor(data) {
        this.id = data.id_profesional;
        this.nombreCompleto = data.nombre_completo;
        this.matricula = data.matricula;
        this.idEspecialidad = data.id_especialidad;
        this.especialidadNombre = data.especialidad_nombre;
        this.consultorio = data.consultorio;
        this.diasAtencion = data.dias_atencion;
        this.diasSemana = data.dias_semana ? data.dias_semana.split(',').map(Number) : [];
        this.inicioStr = data.inicio_str;
        this.finStr = data.fin_str;
        this.intervaloMinutos = Number(data.intervalo_minutos);
        this.fotoUrl = data.foto_url;
    }
}

class Prestacion {
    constructor(data) {
        this.id = data.id_prestacion;
        this.idEspecialidad = data.id_especialidad;
        this.especialidadNombre = data.especialidad_nombre;
        this.nombre = data.prestacion_nombre;
        this.duracionMinutos = Number(data.duracion_minutos);
        this.precioBase = Number(data.precio_base);
    }

    obtenerPrecioFormateado(ajustePorc = 0) {
        const final = Math.round(this.precioBase * (1 + ajustePorc / 100));
        return `$${final.toLocaleString('es-AR')}`;
    }
}

class MedioPago {
    constructor(data) {
        this.id = data.id_medio_pago;
        this.nombre = data.nombre;
        this.porcentajeAjuste = Number(data.porcentaje_ajuste);
    }
}

class Cliente {
    constructor(dni, nombre, apellido, telefono, email = '') {
        this.dni = dni.trim();
        this.nombre = nombre.trim();
        this.apellido = apellido.trim();
        this.telefono = telefono.trim();
        this.email = email ? email.trim() : '';
    }
}

class Turno {
    constructor(data) {
        this.id = data.id_turno;
        this.fecha = data.fecha;
        this.hora = data.hora;
        this.estado = data.estado;
        this.precioBase = Number(data.precio_base);
        this.porcentajeAjuste = Number(data.porcentaje_ajuste);
        this.montoFinal = Number(data.monto_final);
        this.observaciones = data.observaciones || '';
        this.clienteDni = data.cliente_dni;
        this.clienteNombre = data.cliente_nombre;
        this.clienteTelefono = data.cliente_telefono;
        this.profesionalNombre = data.profesional_nombre;
        this.consultorio = data.consultorio;
        this.profesionalFoto = data.profesional_foto;
        this.especialidadNombre = data.especialidad_nombre;
        this.prestacionNombre = data.prestacion_nombre;
        this.duracionMinutos = Number(data.duracion_minutos);
        this.medioPagoNombre = data.medio_pago_nombre;
    }

    obtenerFechaISO() {
        return String(this.fecha).split('T')[0];
    }

    obtenerFechaFormateada() {
        const [anio, mes, dia] = this.obtenerFechaISO().split('-');
        return `${dia}/${mes}/${anio}`;
    }

    obtenerHoraFormateada() {
        const strHora = String(this.hora);
        return strHora.includes('T') ? strHora.split('T')[1].substring(0, 5) : strHora.substring(0, 5);
    }

    obtenerCodigoTicket() {
        return `#LPS-${String(this.id).padStart(4, '0')}`;
    }
}

class Validador {
    static validarDNI(dni) {
        return /^[0-9]{7,8}$/.test(dni.trim());
    }

    static validarTexto(texto) {
        return /^[a-zA-ZáéíóúÁÉÍÓÚñÑ\s]{2,50}$/.test(texto.trim());
    }

    static validarTelefono(telefono) {
        return /^[0-9+\-\s]{7,20}$/.test(telefono.trim());
    }

    static validarEmail(email) {
        if (!email || email.trim() === '') return true;
        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
    }

    static validarFechaFutura(fechaStr) {
        return Boolean(fechaStr) && fechaStr >= obtenerFechaHoyLocal();
    }
}

let listaProfesionales = [];
let listaPrestaciones = [];
let listaMediosPago = [];
let listaTurnos = [];
let listaPacientes = [];

let chartEspecialidades = null;
let chartEstados = null;
let chartMediosPago = null;
let turnoEnReprogramacion = null;

function escaparHTML(texto) {
    return String(texto ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function horaAMinutos(hhmm) {
    const [h, m] = hhmm.split(':').map(Number);
    return h * 60 + m;
}

function obtenerFechaHoyLocal() {
    const hoy = new Date();
    const anio = hoy.getFullYear();
    const mes = String(hoy.getMonth() + 1).padStart(2, '0');
    const dia = String(hoy.getDate()).padStart(2, '0');
    return `${anio}-${mes}-${dia}`;
}

function esTurnoVencido(turno) {
    if (turno.estado !== 'Pendiente' && turno.estado !== 'Confirmado') return false;
    const hoy = obtenerFechaHoyLocal();
    const fechaTurno = turno.obtenerFechaISO();
    if (fechaTurno < hoy) return true;
    if (fechaTurno > hoy) return false;

    const ahora = new Date();
    const minAhora = ahora.getHours() * 60 + ahora.getMinutes();
    return horaAMinutos(turno.obtenerHoraFormateada()) < minAhora;
}

function armarLinkWhatsApp(telefono, mensaje) {
    let limpio = String(telefono ?? '').replace(/\D/g, '');
    if (limpio.startsWith('0')) limpio = limpio.slice(1);
    if (!limpio.startsWith('54')) limpio = `549${limpio}`;
    return `https://wa.me/${limpio}?text=${encodeURIComponent(mensaje)}`;
}

function generarMensajeRecordatorio(turno) {
    return `Hola ${turno.clienteNombre}, te recordamos tu turno en LaPuntaSALUD (${turno.consultorio}) con ${turno.profesionalNombre} (${turno.prestacionNombre}) el día ${turno.obtenerFechaFormateada()} a las ${turno.obtenerHoraFormateada()} hs.`;
}

function actualizarReloj() {
    const elFecha = document.getElementById('fecha-actual');
    const elReloj = document.getElementById('reloj-actual');
    if (!elFecha || !elReloj) return;

    const ahora = new Date();
    elFecha.textContent = ahora.toLocaleDateString('es-AR', { day: '2-digit', month: 'short', year: 'numeric' });
    elReloj.textContent = `${ahora.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })} ART`;
}

function obtenerAvatarRespaldo(nombre) {
    return `https://ui-avatars.com/api/?name=${encodeURIComponent(nombre)}&background=0284c7&color=fff&size=128`;
}

function mostrarAlerta(texto, tipo, idElemento = 'mensaje-alerta') {
    const alerta = document.getElementById(idElemento);
    if (!alerta) return;
    alerta.textContent = texto;
    alerta.className = `alerta ${tipo}`;
    setTimeout(() => alerta.classList.add('oculto'), 5000);
}

// --- Página 1: Inicio (index.html) ---

function renderizarInicio() {
    const total = listaTurnos.length;
    const pendientes = listaTurnos.filter(t => t.estado === 'Pendiente');
    const efectivos = listaTurnos.filter(t => t.estado === 'Confirmado' || t.estado === 'Atendido');
    const enfermeria = listaTurnos.filter(t => t.especialidadNombre === 'Enfermería').length;
    const medicos = total - enfermeria;

    const montoValidado = efectivos.reduce((acc, t) => acc + t.montoFinal, 0);
    const montoPendiente = pendientes.reduce((acc, t) => acc + t.montoFinal, 0);
    const efectividad = total > 0 ? Math.round((efectivos.length / total) * 100) : 0;

    document.getElementById('kpi-total').textContent = total;
    document.getElementById('kpi-total-detalle').textContent = `${medicos} médicos · ${enfermeria} enfermería`;

    document.getElementById('kpi-pendientes').textContent = pendientes.length;
    if (pendientes.length > 0) {
        const prox = pendientes[0];
        document.getElementById('kpi-pendientes-detalle').textContent = `Próximo: ${prox.obtenerFechaFormateada()} ${prox.obtenerHoraFormateada()} hs`;
    } else {
        document.getElementById('kpi-pendientes-detalle').textContent = 'Sin citas pendientes';
    }

    document.getElementById('kpi-confirmados').textContent = efectivos.length;
    document.getElementById('kpi-efectividad').textContent = `${efectividad}% de asistencia efectiva`;

    document.getElementById('kpi-recaudado').textContent = `$${montoValidado.toLocaleString('es-AR')}`;
    document.getElementById('kpi-recaudado-detalle').textContent = `Proyectado pendiente: $${montoPendiente.toLocaleString('es-AR')}`;

    // Tabla de próximos turnos activos
    const tbody = document.getElementById('tabla-inicio-turnos');
    tbody.innerHTML = '';
    const activos = listaTurnos.filter(t => t.estado === 'Pendiente' || t.estado === 'Confirmado');

    if (activos.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color:#94a3b8; padding:1.8rem;">No hay turnos pendientes ni confirmados en este momento.</td></tr>';
    } else {
        activos.slice(0, 8).forEach(t => {
            const foto = t.profesionalFoto || obtenerAvatarRespaldo(t.profesionalNombre);
            const wspUrl = armarLinkWhatsApp(t.clienteTelefono, generarMensajeRecordatorio(t));
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>
                    <strong>${t.obtenerFechaFormateada()}</strong>
                    <h6>${t.obtenerHoraFormateada()} hs · ${escaparHTML(t.consultorio)}</h6>
                    ${esTurnoVencido(t) ? '<span class="badge-vencido">Requiere cierre</span>' : ''}
                </td>
                <td>
                    <strong>${escaparHTML(t.clienteNombre)}</strong>
                    <h6>DNI: ${escaparHTML(t.clienteDni)}</h6>
                </td>
                <td>
                    <div class="celda-prof">
                        <img class="avatar-mini" src="${escaparHTML(foto)}" alt="${escaparHTML(t.profesionalNombre)}" onerror="this.src='${obtenerAvatarRespaldo(t.profesionalNombre)}'">
                        <div>
                            <strong>${escaparHTML(t.profesionalNombre)}</strong>
                            <h6>${escaparHTML(t.especialidadNombre)} · ${escaparHTML(t.prestacionNombre)}</h6>
                        </div>
                    </div>
                </td>
                <td>
                    <strong>$${t.montoFinal.toLocaleString('es-AR')}</strong>
                    <h6>${escaparHTML(t.medioPagoNombre)}</h6>
                </td>
                <td><span class="badge ${t.estado}">${t.estado}</span></td>
                <td>
                    <div class="acciones-grupo">
                        ${t.estado === 'Pendiente' ? `<button class="btn-accion btn-confirmar" onclick="cambiarEstado(${t.id}, 'Confirmado')">Confirmar</button>` : ''}
                        ${t.estado === 'Confirmado' ? `<button class="btn-accion btn-atender" onclick="cambiarEstado(${t.id}, 'Atendido')">Atendido</button>` : ''}
                        <a href="${wspUrl}" target="_blank" rel="noopener" class="btn-accion btn-wsp" title="Enviar recordatorio">WhatsApp</a>
                        <a href="turnos.html?ticket=${t.id}" class="btn-accion btn-ticket">Ticket</a>
                    </div>
                </td>
            `;
            tbody.appendChild(tr);
        });
    }

    // Estado de consultorios en el día de hoy
    const tira = document.getElementById('tira-consultorios');
    tira.innerHTML = '';
    const hoy = new Date();
    const diaHoy = hoy.getDay() === 0 ? 7 : hoy.getDay();

    listaProfesionales.forEach(prof => {
        const atiendeHoy = prof.diasSemana.includes(diaHoy);
        const chip = document.createElement('div');
        chip.className = `chip-consultorio ${atiendeHoy ? 'activo' : 'inactivo'}`;
        chip.innerHTML = `
            <div>
                <h5>${escaparHTML(prof.consultorio)}</h5>
                <h6>${escaparHTML(prof.nombreCompleto)} · ${escaparHTML(prof.especialidadNombre)}</h6>
            </div>
            <span class="pill-mini ${atiendeHoy ? 'verde' : 'gris'}">
                ${atiendeHoy ? `${prof.inicioStr} - ${prof.finStr}` : prof.diasAtencion}
            </span>
        `;
        tira.appendChild(chip);
    });
}

// --- Página 2: Turnos y Agenda (turnos.html) ---

let turnosInicializado = false;

function inicializarPaginaTurnos() {
    const selectProf = document.getElementById('profesional');
    const selectPago = document.getElementById('medio-pago');
    const filtroEsp = document.getElementById('filtro-especialidad');
    const inputFecha = document.getElementById('fecha');

    if (inputFecha && !inputFecha.min) {
        inputFecha.min = obtenerFechaHoyLocal();
    }

    const valorProfPrevio = selectProf.value;
    selectProf.innerHTML = '<option value="">Seleccione un especialista...</option>';
    listaProfesionales.forEach(prof => {
        const opt = document.createElement('option');
        opt.value = prof.id;
        opt.textContent = `${prof.nombreCompleto} — ${prof.especialidadNombre} (${prof.diasAtencion})`;
        selectProf.appendChild(opt);
    });
    if (valorProfPrevio) selectProf.value = valorProfPrevio;

    const valorPagoPrevio = selectPago.value;
    selectPago.innerHTML = '<option value="">Seleccione medio de pago...</option>';
    listaMediosPago.forEach(mp => {
        const opt = document.createElement('option');
        opt.value = mp.id;
        opt.textContent = mp.nombre;
        selectPago.appendChild(opt);
    });
    if (valorPagoPrevio) selectPago.value = valorPagoPrevio;

    const espUnicas = [...new Set(listaProfesionales.map(p => p.especialidadNombre))];
    const valorFiltroEsp = filtroEsp.value;
    filtroEsp.innerHTML = '<option value="Todas">Todas las especialidades</option>';
    espUnicas.forEach(esp => {
        const opt = document.createElement('option');
        opt.value = esp;
        opt.textContent = esp;
        filtroEsp.appendChild(opt);
    });
    if (valorFiltroEsp) filtroEsp.value = valorFiltroEsp;

    if (!turnosInicializado) {
        turnosInicializado = true;
        const params = new URLSearchParams(window.location.search);

        if (params.has('prof')) {
            selectProf.value = params.get('prof');
            actualizarPrestacionesPorProfesional();
            if (params.has('prest')) {
                document.getElementById('prestacion').value = params.get('prest');
                recalcularPresupuesto();
            }
        }

        if (params.has('dni')) {
            const dniParam = params.get('dni').replace(/\D/g, '');
            document.getElementById('dni').value = dniParam;
            buscarPacientePorDNI(dniParam);
        }

        if (params.get('tiempo') === 'hoy') {
            document.getElementById('filtro-tiempo').value = 'Hoy';
        }

        if (params.has('estado')) {
            document.getElementById('filtro-estado').value = params.get('estado');
        }

        if (params.has('q')) {
            document.getElementById('buscador').value = params.get('q');
        }

        if (params.has('ticket')) {
            abrirModalTicketPorId(params.get('ticket'));
        }
    }

    renderizarTablaTurnos();
}

async function buscarPacientePorDNI(dni) {
    const badgeDni = document.getElementById('estado-dni');
    if (!Validador.validarDNI(dni)) {
        badgeDni.textContent = 'Ingresá 7 u 8 dígitos';
        badgeDni.className = 'hint-dni';
        return;
    }

    try {
        const res = await fetch(`/api/clientes/${dni.trim()}`);
        if (res.ok) {
            const data = await res.json();
            if (data.encontrado) {
                document.getElementById('nombre').value = data.cliente.nombre;
                document.getElementById('apellido').value = data.cliente.apellido;
                document.getElementById('telefono').value = data.cliente.telefono;
                document.getElementById('email').value = data.cliente.email || '';
                badgeDni.textContent = '✓ Paciente registrado (autocompletado)';
                badgeDni.className = 'hint-dni ok';
                return;
            }
        }
        badgeDni.textContent = '+ Paciente nuevo (completar datos)';
        badgeDni.className = 'hint-dni nuevo';
    } catch (err) {
        console.error(err);
    }
}

function actualizarPrestacionesPorProfesional() {
    const idProf = Number(document.getElementById('profesional').value);
    const selectPrest = document.getElementById('prestacion');
    const prof = listaProfesionales.find(p => p.id === idProf);

    if (!prof) {
        selectPrest.disabled = true;
        selectPrest.innerHTML = '<option value="">Primero elegí un especialista...</option>';
        recalcularPresupuesto();
        return;
    }

    const practicasFiltradas = listaPrestaciones.filter(pr => pr.idEspecialidad === prof.idEspecialidad);
    selectPrest.disabled = false;
    selectPrest.innerHTML = '<option value="">Seleccione intervención / servicio...</option>';

    practicasFiltradas.forEach(pr => {
        const opt = document.createElement('option');
        opt.value = pr.id;
        opt.textContent = `${pr.nombre} (${pr.duracionMinutos} min) — ${pr.obtenerPrecioFormateado()}`;
        selectPrest.appendChild(opt);
    });

    recalcularPresupuesto();
}

function generarFranjasHorarias(inicioStr, finStr, intervaloMin) {
    const slots = [];
    let actualMin = horaAMinutos(inicioStr);
    const limiteMin = horaAMinutos(finStr);

    while (actualMin < limiteMin) {
        const hh = String(Math.floor(actualMin / 60)).padStart(2, '0');
        const mm = String(actualMin % 60).padStart(2, '0');
        slots.push(`${hh}:${mm}`);
        actualMin += intervaloMin;
    }
    return slots;
}

async function pintarGrillaHorarios({ prof, fecha, duracionNecesaria, contenedor, inputHora, badgeHora, excluirTurnoId = null }) {
    inputHora.value = '';
    badgeHora.textContent = 'Sin seleccionar';
    badgeHora.className = 'hint-dni';

    if (!prof || !fecha) {
        contenedor.innerHTML = '<p class="texto-vacio-horarios">Elegí especialista y fecha para ver los turnos libres.</p>';
        return;
    }

    const [anio, mes, dia] = fecha.split('-').map(Number);
    const fechaLocal = new Date(anio, mes - 1, dia);
    const diaSemana = fechaLocal.getDay() === 0 ? 7 : fechaLocal.getDay();

    if (!prof.diasSemana.includes(diaSemana)) {
        contenedor.innerHTML = `<p class="texto-vacio-horarios">Este profesional atiende únicamente: <strong style="color:#fbbf24">${escaparHTML(prof.diasAtencion)}</strong>.</p>`;
        return;
    }

    contenedor.innerHTML = '<p class="texto-vacio-horarios">Consultando disponibilidad...</p>';

    try {
        const query = excluirTurnoId
            ? `/api/horarios-ocupados?id_profesional=${prof.id}&fecha=${fecha}&excluir_turno=${excluirTurnoId}`
            : `/api/horarios-ocupados?id_profesional=${prof.id}&fecha=${fecha}`;

        const res = await fetch(query);
        const ocupados = await res.json();

        const rangosOcupados = ocupados.map(o => {
            const ini = horaAMinutos(o.hora);
            return { ini, fin: ini + Number(o.duracion) };
        });

        const esHoy = fecha === obtenerFechaHoyLocal();
        const ahora = new Date();
        const minutosActuales = ahora.getHours() * 60 + ahora.getMinutes();
        const finJornadaMin = horaAMinutos(prof.finStr);

        const todosLosSlots = generarFranjasHorarias(prof.inicioStr, prof.finStr, prof.intervaloMinutos);
        contenedor.innerHTML = '';

        todosLosSlots.forEach(horaSlot => {
            const slotIni = horaAMinutos(horaSlot);
            const slotFin = slotIni + duracionNecesaria;

            const pasoHoraHoy = esHoy && slotIni <= minutosActuales;
            const excedeJornada = slotFin > finJornadaMin;
            const seSuperpone = rangosOcupados.some(r => slotIni < r.fin && slotFin > r.ini);
            const bloqueado = pasoHoraHoy || excedeJornada || seSuperpone;

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `btn-horario ${bloqueado ? 'ocupado' : ''}`;
            btn.textContent = horaSlot;
            btn.disabled = bloqueado;

            if (pasoHoraHoy) btn.title = 'Horario ya transcurrido';
            else if (seSuperpone) btn.title = 'Horario ocupado';
            else if (excedeJornada) btn.title = 'No alcanza el tiempo antes del cierre';
            else btn.title = `Seleccionar ${horaSlot} hs`;

            if (!bloqueado) {
                btn.addEventListener('click', () => {
                    contenedor.querySelectorAll('.btn-horario').forEach(b => b.classList.remove('seleccionado'));
                    btn.classList.add('seleccionado');
                    inputHora.value = horaSlot;
                    badgeHora.textContent = `Seleccionado: ${horaSlot} hs`;
                    badgeHora.className = 'hint-dni ok';
                });
            }

            contenedor.appendChild(btn);
        });
    } catch (err) {
        contenedor.innerHTML = '<p class="texto-vacio-horarios">No se pudieron cargar los horarios.</p>';
    }
}

function actualizarGrillaHorarios() {
    const idProf = Number(document.getElementById('profesional').value);
    const prof = listaProfesionales.find(p => p.id === idProf);
    const idPrest = Number(document.getElementById('prestacion').value);
    const prest = listaPrestaciones.find(p => p.id === idPrest);

    pintarGrillaHorarios({
        prof,
        fecha: document.getElementById('fecha').value,
        duracionNecesaria: prest ? prest.duracionMinutos : (prof ? prof.intervaloMinutos : 30),
        contenedor: document.getElementById('contenedor-horarios'),
        inputHora: document.getElementById('hora'),
        badgeHora: document.getElementById('horario-elegido-badge')
    });
}

function recalcularPresupuesto() {
    const idPrest = Number(document.getElementById('prestacion').value);
    const idPago = Number(document.getElementById('medio-pago').value);

    const prest = listaPrestaciones.find(p => p.id === idPrest);
    const pago = listaMediosPago.find(m => m.id === idPago);

    const base = prest ? prest.precioBase : 0;
    const porc = pago ? pago.porcentajeAjuste : 0;
    const diferencia = Math.round(base * (porc / 100));
    const total = base + diferencia;

    document.getElementById('pres-base').textContent = `$${base.toLocaleString('es-AR')}`;
    const signo = diferencia > 0 ? '+' : '';
    document.getElementById('pres-ajuste').textContent = `${signo}$${diferencia.toLocaleString('es-AR')} (${porc > 0 ? '+' : ''}${porc}%)`;
    document.getElementById('pres-total').textContent = `$${total.toLocaleString('es-AR')}`;
}

function limpiarFormularioReserva() {
    const form = document.getElementById('form-turno');
    if (!form) return;
    form.reset();
    document.getElementById('prestacion').disabled = true;
    document.getElementById('prestacion').innerHTML = '<option value="">Primero elegí un especialista...</option>';
    document.getElementById('contenedor-horarios').innerHTML = '<p class="texto-vacio-horarios">Elegí especialista y fecha para ver los turnos libres.</p>';
    document.getElementById('horario-elegido-badge').textContent = 'Sin seleccionar';
    document.getElementById('horario-elegido-badge').className = 'hint-dni';
    document.getElementById('estado-dni').textContent = 'Ingresá 7 u 8 dígitos';
    document.getElementById('estado-dni').className = 'hint-dni';
    recalcularPresupuesto();
}

function renderizarTablaTurnos() {
    const busqueda = document.getElementById('buscador').value.trim().toLowerCase();
    const tiempoSel = document.getElementById('filtro-tiempo').value;
    const espSel = document.getElementById('filtro-especialidad').value;
    const estadoSel = document.getElementById('filtro-estado').value;
    const tbody = document.getElementById('tabla-turnos');
    const hoy = obtenerFechaHoyLocal();

    tbody.innerHTML = '';

    const filtrados = listaTurnos.filter(t => {
        const fechaTurno = t.obtenerFechaISO();
        const okTiempo =
            tiempoSel === 'Todos' ||
            (tiempoSel === 'Hoy' && fechaTurno === hoy) ||
            (tiempoSel === 'Proximos' && fechaTurno >= hoy) ||
            (tiempoSel === 'Pasados' && fechaTurno < hoy);

        const okEstado = estadoSel === 'Todos' || t.estado === estadoSel;
        const okEsp = espSel === 'Todas' || t.especialidadNombre === espSel;
        const okTexto =
            t.clienteNombre.toLowerCase().includes(busqueda) ||
            t.clienteDni.includes(busqueda) ||
            t.profesionalNombre.toLowerCase().includes(busqueda) ||
            t.prestacionNombre.toLowerCase().includes(busqueda);

        return okTiempo && okEstado && okEsp && okTexto;
    });

    const resumen = document.getElementById('resumen-filtro-agenda');
    if (resumen) {
        resumen.textContent = `Mostrando ${filtrados.length} de ${listaTurnos.length} turno(s) registrados`;
    }

    if (filtrados.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color:#94a3b8; padding:2rem;">No hay turnos que coincidan con los filtros aplicados.</td></tr>';
        return;
    }

    filtrados.forEach(turno => {
        const foto = turno.profesionalFoto || obtenerAvatarRespaldo(turno.profesionalNombre);
        const wspUrl = armarLinkWhatsApp(turno.clienteTelefono, generarMensajeRecordatorio(turno));
        const editable = turno.estado === 'Pendiente' || turno.estado === 'Confirmado';

        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>
                <strong>${turno.obtenerFechaFormateada()}</strong>
                <h6>${turno.obtenerHoraFormateada()} hs · ${escaparHTML(turno.consultorio)}</h6>
                ${esTurnoVencido(turno) ? '<span class="badge-vencido">Requiere cierre</span>' : ''}
            </td>
            <td>
                <strong>${escaparHTML(turno.clienteNombre)}</strong>
                <h6>DNI: ${escaparHTML(turno.clienteDni)}</h6>
            </td>
            <td>
                <div class="celda-prof">
                    <img class="avatar-mini" src="${escaparHTML(foto)}" alt="${escaparHTML(turno.profesionalNombre)}" onerror="this.src='${obtenerAvatarRespaldo(turno.profesionalNombre)}'">
                    <div>
                        <strong>${escaparHTML(turno.profesionalNombre)}</strong>
                        <h6>${escaparHTML(turno.especialidadNombre)} · ${escaparHTML(turno.prestacionNombre)}</h6>
                    </div>
                </div>
            </td>
            <td>
                <strong>$${turno.montoFinal.toLocaleString('es-AR')}</strong>
                <h6>${escaparHTML(turno.medioPagoNombre)}</h6>
            </td>
            <td><span class="badge ${turno.estado}">${turno.estado}</span></td>
            <td>
                <div class="acciones-grupo">
                    ${turno.estado === 'Pendiente' ? `<button class="btn-accion btn-confirmar" onclick="cambiarEstado(${turno.id}, 'Confirmado')">Confirmar</button>` : ''}
                    ${turno.estado === 'Confirmado' ? `<button class="btn-accion btn-atender" onclick="cambiarEstado(${turno.id}, 'Atendido')">Atendido</button>` : ''}
                    ${editable ? `
                        <button class="btn-accion btn-reprogramar" onclick="abrirModalReprogramar(${turno.id})">Reprogramar</button>
                        <a href="${wspUrl}" target="_blank" rel="noopener" class="btn-accion btn-wsp">WhatsApp</a>
                        <button class="btn-accion btn-cancelar" onclick="cambiarEstado(${turno.id}, 'Cancelado')">Cancelar</button>
                    ` : ''}
                    <button class="btn-accion btn-ticket" onclick="abrirModalTicketPorId(${turno.id})">Ticket</button>
                </div>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

async function cambiarEstado(idTurno, nuevoEstado) {
    try {
        const res = await fetch(`/api/turnos/${idTurno}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ estado: nuevoEstado })
        });
        const data = await res.json();

        if (!res.ok) {
            mostrarAlerta(data.error || 'No se pudo actualizar el estado.', 'error');
            return;
        }
        mostrarAlerta(`Turno #${idTurno} actualizado a ${nuevoEstado}.`, 'exito');
        await cargarDatosPagina();
        if (document.body.dataset.page === 'turnos') {
            actualizarGrillaHorarios();
        }
    } catch (err) {
        mostrarAlerta('Error de conexión con el servidor.', 'error');
    }
}

function abrirModalReprogramar(idTurno) {
    const turno = listaTurnos.find(t => t.id === Number(idTurno));
    if (!turno) return;

    turnoEnReprogramacion = turno;
    document.getElementById('reprog-info').textContent = `${turno.clienteNombre} · ${turno.profesionalNombre} (${turno.prestacionNombre})`;

    const inputFecha = document.getElementById('reprog-fecha');
    inputFecha.min = obtenerFechaHoyLocal();
    inputFecha.value = turno.obtenerFechaISO() >= obtenerFechaHoyLocal() ? turno.obtenerFechaISO() : obtenerFechaHoyLocal();

    actualizarGrillaReprogramacion();
    document.getElementById('modal-reprogramar').classList.remove('oculto');
}

function actualizarGrillaReprogramacion() {
    if (!turnoEnReprogramacion) return;
    const prof = listaProfesionales.find(p => p.nombreCompleto === turnoEnReprogramacion.profesionalNombre);

    pintarGrillaHorarios({
        prof,
        fecha: document.getElementById('reprog-fecha').value,
        duracionNecesaria: turnoEnReprogramacion.duracionMinutos,
        contenedor: document.getElementById('reprog-horarios'),
        inputHora: document.getElementById('reprog-hora'),
        badgeHora: document.getElementById('reprog-badge-hora'),
        excluirTurnoId: turnoEnReprogramacion.id
    });
}

function cerrarModalReprogramar() {
    turnoEnReprogramacion = null;
    const modal = document.getElementById('modal-reprogramar');
    if (modal) modal.classList.add('oculto');
}

function abrirModalTicketPorId(idTurno) {
    const turno = listaTurnos.find(t => t.id === Number(idTurno));
    if (!turno) return;

    document.getElementById('ticket-codigo').textContent = turno.obtenerCodigoTicket();
    document.getElementById('ticket-contenido').innerHTML = `
        <div class="ticket-fila"><span>Paciente:</span><strong>${escaparHTML(turno.clienteNombre)} (DNI ${escaparHTML(turno.clienteDni)})</strong></div>
        <div class="ticket-fila"><span>Fecha y Hora:</span><strong>${turno.obtenerFechaFormateada()} · ${turno.obtenerHoraFormateada()} hs</strong></div>
        <div class="ticket-fila"><span>Especialidad:</span><strong>${escaparHTML(turno.especialidadNombre)}</strong></div>
        <div class="ticket-fila"><span>Profesional:</span><strong>${escaparHTML(turno.profesionalNombre)}</strong></div>
        <div class="ticket-fila"><span>Consultorio:</span><strong>${escaparHTML(turno.consultorio)}</strong></div>
        <div class="ticket-fila"><span>Intervención:</span><strong>${escaparHTML(turno.prestacionNombre)} (${turno.duracionMinutos} min)</strong></div>
        <div class="ticket-fila"><span>Medio de Pago:</span><strong>${escaparHTML(turno.medioPagoNombre)}</strong></div>
        <div class="ticket-fila"><span>Arancel Base:</span><strong>$${turno.precioBase.toLocaleString('es-AR')}</strong></div>
        <div class="ticket-fila"><span>Ajuste aplicado:</span><strong>${turno.porcentajeAjuste > 0 ? '+' : ''}${turno.porcentajeAjuste}%</strong></div>
        ${turno.observaciones ? `<div class="ticket-fila"><span>Observaciones:</span><strong>${escaparHTML(turno.observaciones)}</strong></div>` : ''}
        <div class="ticket-total">
            <span>TOTAL A ABONAR</span>
            <span>$${turno.montoFinal.toLocaleString('es-AR')}</span>
        </div>
    `;
    document.getElementById('modal-ticket').classList.remove('oculto');
}

function cerrarModalTicket() {
    const modal = document.getElementById('modal-ticket');
    if (modal) modal.classList.add('oculto');
}

// --- Página 3: Especialistas y Nomenclador (especialistas.html) ---

let filtroStaffActivo = 'todos';

function renderizarPaginaEspecialistas() {
    const gridStaff = document.getElementById('grid-especialistas-completo');
    gridStaff.innerHTML = '';

    const filtrados = listaProfesionales.filter(prof => {
        if (filtroStaffActivo === 'medicos') return prof.especialidadNombre !== 'Enfermería';
        if (filtroStaffActivo === 'enfermeria') return prof.especialidadNombre === 'Enfermería';
        if (filtroStaffActivo === 'manana') return horaAMinutos(prof.inicioStr) < 13 * 60;
        if (filtroStaffActivo === 'tarde') return horaAMinutos(prof.inicioStr) >= 13 * 60;
        return true;
    });

    filtrados.forEach(prof => {
        const turnosActivos = listaTurnos.filter(
            t => t.profesionalNombre === prof.nombreCompleto && t.estado !== 'Cancelado'
        ).length;
        const foto = prof.fotoUrl || obtenerAvatarRespaldo(prof.nombreCompleto);

        const card = document.createElement('article');
        card.className = 'card-staff-pro';
        card.innerHTML = `
            <div class="staff-banner-top">
                <img class="staff-foto-grande" src="${escaparHTML(foto)}" alt="${escaparHTML(prof.nombreCompleto)}" onerror="this.src='${obtenerAvatarRespaldo(prof.nombreCompleto)}'">
            </div>
            <div class="staff-cuerpo">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem;">
                    <h3>${escaparHTML(prof.nombreCompleto)}</h3>
                    <span class="pill-mini verde">${escaparHTML(prof.matricula)}</span>
                </div>
                <h5 style="color:#38bdf8; margin-top:0.2rem;">${escaparHTML(prof.especialidadNombre)}</h5>
                <div class="staff-datos-grid">
                    <div><span>Consultorio</span><strong>${escaparHTML(prof.consultorio)}</strong></div>
                    <div><span>Días</span><strong>${escaparHTML(prof.diasAtencion)}</strong></div>
                    <div><span>Horario</span><strong>${prof.inicioStr} a ${prof.finStr}</strong></div>
                    <div>
                        <span>Agenda Activa</span>
                        <a href="turnos.html?q=${encodeURIComponent(prof.nombreCompleto)}" class="link-agenda-staff">${turnosActivos} turno(s)</a>
                    </div>
                </div>
                <a href="turnos.html?prof=${prof.id}" class="btn-agendar-staff">
                    Reservar con ${escaparHTML(prof.nombreCompleto.split(' ')[0])} →
                </a>
            </div>
        `;
        gridStaff.appendChild(card);
    });

    renderizarNomenclador();
}

function renderizarNomenclador() {
    const gridNom = document.getElementById('grid-nomenclador');
    const ajuste = Number(document.getElementById('selector-cobertura-nomenclador')?.value || 0);
    gridNom.innerHTML = '';

    const especialidadesUnicas = [...new Set(listaPrestaciones.map(p => p.especialidadNombre))];
    especialidadesUnicas.forEach(esp => {
        const practicas = listaPrestaciones.filter(p => p.especialidadNombre === esp);
        const profDeArea = listaProfesionales.find(pr => pr.especialidadNombre === esp);

        const cardNom = document.createElement('article');
        cardNom.className = 'card-nomenclador';

        const listaHtml = practicas.map(pr => `
            <div class="item-prestacion">
                <div>
                    <h5>${escaparHTML(pr.nombre)}</h5>
                    <h6>Duración: ${pr.duracionMinutos} min ${ajuste !== 0 ? `· Base ${pr.obtenerPrecioFormateado(0)}` : ''}</h6>
                </div>
                <div style="text-align:right;">
                    <span class="pill-mini ${ajuste < 0 ? 'verde' : (ajuste > 0 ? 'ambar' : 'azul')}">${pr.obtenerPrecioFormateado(ajuste)}</span>
                    ${profDeArea ? `<div style="margin-top:0.25rem;"><a href="turnos.html?prof=${profDeArea.id}&prest=${pr.id}" style="font-size:0.74rem; color:#38bdf8; text-decoration:none;">Agendar →</a></div>` : ''}
                </div>
            </div>
        `).join('');

        cardNom.innerHTML = `<h3>${escaparHTML(esp)}</h3>${listaHtml}`;
        gridNom.appendChild(cardNom);
    });
}

// --- Página 4: Pacientes e Historial (pacientes.html) ---

function renderizarPaginaPacientes() {
    const dnisConAgendaActiva = new Set(
        listaTurnos
            .filter(t => t.estado === 'Pendiente' || t.estado === 'Confirmado')
            .map(t => t.clienteDni)
    );
    const totalAtendidos = listaTurnos.filter(t => t.estado === 'Atendido').length;
    const totalFacturado = listaPacientes.reduce((acc, p) => acc + Number(p.total_abonado), 0);

    document.getElementById('pac-total').textContent = listaPacientes.length;
    document.getElementById('pac-activos').textContent = dnisConAgendaActiva.size;
    document.getElementById('pac-atendidos').textContent = totalAtendidos;
    document.getElementById('pac-facturado').textContent = `$${totalFacturado.toLocaleString('es-AR')}`;

    renderizarTablaPacientes();
}

function renderizarTablaPacientes() {
    const busqueda = document.getElementById('buscador-pacientes').value.trim().toLowerCase();
    const tbody = document.getElementById('tabla-pacientes');
    tbody.innerHTML = '';

    const filtrados = listaPacientes.filter(p =>
        p.dni.includes(busqueda) ||
        `${p.nombre} ${p.apellido}`.toLowerCase().includes(busqueda)
    );

    if (filtrados.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" style="text-align:center; color:#94a3b8; padding:2rem;">No se encontraron pacientes.</td></tr>';
        return;
    }

    filtrados.forEach(p => {
        let ultimaFechaStr = 'Sin turnos';
        if (p.ultima_fecha) {
            const [a, m, d] = String(p.ultima_fecha).split('T')[0].split('-');
            ultimaFechaStr = `${d}/${m}/${a}`;
        }

        const wspUrl = armarLinkWhatsApp(p.telefono, `Hola ${p.nombre}, te contactamos desde LaPuntaSALUD.`);

        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>#${p.id_cliente}</td>
            <td><strong>${escaparHTML(p.dni)}</strong></td>
            <td>${escaparHTML(p.nombre)} ${escaparHTML(p.apellido)}</td>
            <td>
                <strong>${escaparHTML(p.telefono)}</strong>
                <h6>${escaparHTML(p.email || 'Sin email')}</h6>
            </td>
            <td>${ultimaFechaStr}</td>
            <td>
                <button type="button" class="pill-mini azul" style="border:none; cursor:pointer;" onclick="abrirHistorialPaciente('${escaparHTML(p.dni)}')">
                    ${p.total_turnos} turno(s) ▾
                </button>
            </td>
            <td><strong>$${Number(p.total_abonado).toLocaleString('es-AR')}</strong></td>
            <td>
                <div class="acciones-grupo">
                    <a href="turnos.html?dni=${encodeURIComponent(p.dni)}" class="btn-accion btn-confirmar">+ Turno</a>
                    <a href="${wspUrl}" target="_blank" rel="noopener" class="btn-accion btn-wsp">WhatsApp</a>
                </div>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

function abrirHistorialPaciente(dni) {
    const paciente = listaPacientes.find(p => p.dni === dni);
    if (!paciente) return;

    const turnosPaciente = listaTurnos.filter(t => t.clienteDni === dni);
    document.getElementById('historial-titulo').textContent = `${paciente.nombre} ${paciente.apellido}`;
    document.getElementById('historial-subtitulo').textContent = `DNI ${paciente.dni} · Tel: ${paciente.telefono}`;

    const cont = document.getElementById('historial-contenido');
    if (turnosPaciente.length === 0) {
        cont.innerHTML = '<p style="color:#94a3b8;">Este paciente aún no registra turnos.</p>';
    } else {
        cont.innerHTML = turnosPaciente.map(t => `
            <div class="timeline-fila" style="margin-bottom: 0.65rem;">
                <div class="timeline-top">
                    <span><strong>${t.obtenerFechaFormateada()} · ${t.obtenerHoraFormateada()} hs</strong> — ${escaparHTML(t.prestacionNombre)}</span>
                    <span class="badge ${t.estado}">${t.estado}</span>
                </div>
                <h6>${escaparHTML(t.especialidadNombre)} · ${escaparHTML(t.profesionalNombre)} (${escaparHTML(t.consultorio)}) · $${t.montoFinal.toLocaleString('es-AR')} (${escaparHTML(t.medioPagoNombre)})</h6>
                ${t.observaciones ? `<h6 style="color:#cbd5e1;">Obs: ${escaparHTML(t.observaciones)}</h6>` : ''}
            </div>
        `).join('');
    }

    document.getElementById('modal-historial').classList.remove('oculto');
}

function cerrarModalHistorial() {
    const modal = document.getElementById('modal-historial');
    if (modal) modal.classList.add('oculto');
}

// --- Página 5: Estadísticas y Caja (estadisticas.html) ---

function renderizarPaginaEstadisticas() {
    const periodo = document.getElementById('filtro-periodo-est')?.value || 'historico';
    const mesActual = obtenerFechaHoyLocal().slice(0, 7);

    const turnosFiltrados = periodo === 'mes'
        ? listaTurnos.filter(t => t.obtenerFechaISO().startsWith(mesActual))
        : listaTurnos;

    const efectivos = turnosFiltrados.filter(t => t.estado === 'Confirmado' || t.estado === 'Atendido');
    const pendientes = turnosFiltrados.filter(t => t.estado === 'Pendiente');
    const noCancelados = turnosFiltrados.filter(t => t.estado !== 'Cancelado');

    const montoValidado = efectivos.reduce((acc, t) => acc + t.montoFinal, 0);
    const montoPendiente = pendientes.reduce((acc, t) => acc + t.montoFinal, 0);

    const totalDescuentos = noCancelados
        .filter(t => t.porcentajeAjuste < 0)
        .reduce((acc, t) => acc + (t.precioBase - t.montoFinal), 0);

    const totalRecargos = noCancelados
        .filter(t => t.porcentajeAjuste > 0)
        .reduce((acc, t) => acc + (t.montoFinal - t.precioBase), 0);

    document.getElementById('est-recaudado').textContent = `$${montoValidado.toLocaleString('es-AR')}`;
    document.getElementById('est-recaudado-det').textContent = `${efectivos.length} turnos confirmados/atendidos`;

    document.getElementById('est-pendiente').textContent = `$${montoPendiente.toLocaleString('es-AR')}`;
    document.getElementById('est-pendiente-det').textContent = `${pendientes.length} citas por confirmar`;

    document.getElementById('est-descuentos').textContent = `$${Math.round(totalDescuentos).toLocaleString('es-AR')}`;
    document.getElementById('est-recargos').textContent = `$${Math.round(totalRecargos).toLocaleString('es-AR')}`;

    // Barras de ocupación por especialista
    const timelineCont = document.getElementById('timeline-especialistas');
    timelineCont.innerHTML = '';
    listaProfesionales.forEach(prof => {
        const cant = noCancelados.filter(t => t.profesionalNombre === prof.nombreCompleto).length;
        const porcentaje = Math.min(cant * 25, 100);
        const div = document.createElement('div');
        div.className = 'timeline-fila';
        div.innerHTML = `
            <div class="timeline-top">
                <span><strong>${escaparHTML(prof.nombreCompleto)}</strong> · <small style="color:#94a3b8">${escaparHTML(prof.especialidadNombre)}</small></span>
                <span style="color:#38bdf8; font-weight:700">${cant} turno(s)</span>
            </div>
            <div class="timeline-barra-fondo">
                <div class="timeline-barra-relleno" style="width: ${Math.max(porcentaje, 8)}%"></div>
            </div>
        `;
        timelineCont.appendChild(div);
    });

    if (typeof Chart === 'undefined') return;
    const colorTexto = '#94a3b8';
    const colorGrilla = 'rgba(148, 163, 184, 0.12)';

    // Gráfico 1: Demanda por Especialidad
    const especialidades = [...new Set(listaProfesionales.map(p => p.especialidadNombre))];
    const datosEsp = especialidades.map(esp =>
        noCancelados.filter(t => t.especialidadNombre === esp).length
    );

    if (chartEspecialidades) chartEspecialidades.destroy();
    chartEspecialidades = new Chart(document.getElementById('grafico-especialidades'), {
        type: 'bar',
        data: {
            labels: especialidades,
            datasets: [{
                label: 'Turnos Activos',
                data: datosEsp,
                backgroundColor: '#38bdf8',
                borderRadius: 6
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                x: { ticks: { color: colorTexto }, grid: { display: false } },
                y: { beginAtZero: true, ticks: { stepSize: 1, color: colorTexto }, grid: { color: colorGrilla } }
            }
        }
    });

    // Gráfico 2: Estado de la Agenda
    const cantConf = turnosFiltrados.filter(t => t.estado === 'Confirmado').length;
    const cantAten = turnosFiltrados.filter(t => t.estado === 'Atendido').length;
    const cantPend = pendientes.length;
    const cantCanc = turnosFiltrados.filter(t => t.estado === 'Cancelado').length;

    if (chartEstados) chartEstados.destroy();
    chartEstados = new Chart(document.getElementById('grafico-estados'), {
        type: 'doughnut',
        data: {
            labels: ['Confirmados', 'Atendidos', 'Pendientes', 'Cancelados'],
            datasets: [{
                data: [cantConf, cantAten, cantPend, cantCanc],
                backgroundColor: ['#10b981', '#38bdf8', '#f59e0b', '#ef4444'],
                borderWidth: 0
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '66%',
            plugins: {
                legend: { position: 'right', labels: { color: '#f1f5f9', padding: 14 } }
            }
        }
    });

    // Gráfico 3: Ingresos por Medio de Pago
    const etiquetasMedios = listaMediosPago.map(m => m.nombre.split(' (')[0]);
    const montosPorMedio = listaMediosPago.map(m =>
        noCancelados
            .filter(t => t.medioPagoNombre === m.nombre)
            .reduce((acc, t) => acc + t.montoFinal, 0)
    );

    if (chartMediosPago) chartMediosPago.destroy();
    chartMediosPago = new Chart(document.getElementById('grafico-medios-pago'), {
        type: 'bar',
        data: {
            labels: etiquetasMedios,
            datasets: [{
                label: 'Facturación ($)',
                data: montosPorMedio,
                backgroundColor: ['#10b981', '#38bdf8', '#0284c7', '#a855f7', '#f59e0b'],
                borderRadius: 6
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                x: { ticks: { color: colorTexto }, grid: { display: false } },
                y: { beginAtZero: true, ticks: { color: colorTexto }, grid: { color: colorGrilla } }
            }
        }
    });
}

// --- Carga selectiva según la vista activa ---

async function cargarDatosPagina() {
    const pagina = document.body.dataset.page;

    try {
        if (pagina === 'inicio') {
            const [resProf, resTurnos] = await Promise.all([
                fetch('/api/profesionales'),
                fetch('/api/turnos')
            ]);
            listaProfesionales = (await resProf.json()).map(p => new Profesional(p));
            listaTurnos = (await resTurnos.json()).map(t => new Turno(t));
            renderizarInicio();
        }

        if (pagina === 'turnos') {
            const [resProf, resPrest, resPagos, resTurnos] = await Promise.all([
                fetch('/api/profesionales'),
                fetch('/api/prestaciones'),
                fetch('/api/medios-pago'),
                fetch('/api/turnos')
            ]);
            listaProfesionales = (await resProf.json()).map(p => new Profesional(p));
            listaPrestaciones = (await resPrest.json()).map(pr => new Prestacion(pr));
            listaMediosPago = (await resPagos.json()).map(m => new MedioPago(m));
            listaTurnos = (await resTurnos.json()).map(t => new Turno(t));
            inicializarPaginaTurnos();
        }

        if (pagina === 'especialistas') {
            const [resProf, resPrest, resTurnos] = await Promise.all([
                fetch('/api/profesionales'),
                fetch('/api/prestaciones'),
                fetch('/api/turnos')
            ]);
            listaProfesionales = (await resProf.json()).map(p => new Profesional(p));
            listaPrestaciones = (await resPrest.json()).map(pr => new Prestacion(pr));
            listaTurnos = (await resTurnos.json()).map(t => new Turno(t));

            const grupoUrl = new URLSearchParams(window.location.search).get('grupo');
            if (grupoUrl) {
                filtroStaffActivo = grupoUrl;
                document.querySelectorAll('#filtros-staff .btn-filtro-pill').forEach(btn => {
                    btn.classList.toggle('activo', btn.dataset.filtro === grupoUrl);
                });
            }
            renderizarPaginaEspecialistas();
        }

        if (pagina === 'pacientes') {
            const [resClientes, resTurnos] = await Promise.all([
                fetch('/api/clientes'),
                fetch('/api/turnos')
            ]);
            listaPacientes = await resClientes.json();
            listaTurnos = (await resTurnos.json()).map(t => new Turno(t));
            renderizarPaginaPacientes();

            if (new URLSearchParams(window.location.search).get('focus') === 'buscar') {
                document.getElementById('buscador-pacientes')?.focus();
            }
        }

        if (pagina === 'estadisticas') {
            const [resProf, resPagos, resTurnos] = await Promise.all([
                fetch('/api/profesionales'),
                fetch('/api/medios-pago'),
                fetch('/api/turnos')
            ]);
            listaProfesionales = (await resProf.json()).map(p => new Profesional(p));
            listaMediosPago = (await resPagos.json()).map(m => new MedioPago(m));
            listaTurnos = (await resTurnos.json()).map(t => new Turno(t));
            renderizarPaginaEstadisticas();
        }
    } catch (err) {
        console.error('Error al cargar datos:', err);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    actualizarReloj();
    setInterval(actualizarReloj, 30000);
    cargarDatosPagina();

    // Buscador rápido en la barra superior
    const buscadorGlobal = document.getElementById('buscador-global');
    if (buscadorGlobal) {
        buscadorGlobal.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && buscadorGlobal.value.trim() !== '') {
                window.location.href = `turnos.html?q=${encodeURIComponent(buscadorGlobal.value.trim())}`;
            }
        });
    }

    // Cierre de modales con Escape o clic en el fondo oscuro
    ['modal-ticket', 'modal-reprogramar', 'modal-historial'].forEach(idModal => {
        const el = document.getElementById(idModal);
        if (el) {
            el.addEventListener('click', (e) => {
                if (e.target === el) el.classList.add('oculto');
            });
        }
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            cerrarModalTicket();
            cerrarModalReprogramar();
            cerrarModalHistorial();
        }
    });

    // Eventos exclusivos de turnos.html
    const formTurno = document.getElementById('form-turno');
    if (formTurno) {
        document.getElementById('dni').addEventListener('input', (e) => {
            e.target.value = e.target.value.replace(/\D/g, '');
            buscarPacientePorDNI(e.target.value);
        });

        document.getElementById('profesional').addEventListener('change', () => {
            actualizarPrestacionesPorProfesional();
            actualizarGrillaHorarios();
        });

        document.getElementById('prestacion').addEventListener('change', () => {
            recalcularPresupuesto();
            actualizarGrillaHorarios();
        });

        document.getElementById('fecha').addEventListener('change', actualizarGrillaHorarios);
        document.getElementById('medio-pago').addEventListener('change', recalcularPresupuesto);
        document.getElementById('btn-limpiar-form').addEventListener('click', limpiarFormularioReserva);

        document.getElementById('buscador').addEventListener('input', renderizarTablaTurnos);
        document.getElementById('filtro-tiempo').addEventListener('change', renderizarTablaTurnos);
        document.getElementById('filtro-especialidad').addEventListener('change', renderizarTablaTurnos);
        document.getElementById('filtro-estado').addEventListener('change', renderizarTablaTurnos);

        document.getElementById('reprog-fecha').addEventListener('change', actualizarGrillaReprogramacion);
        document.getElementById('btn-confirmar-reprog').addEventListener('click', async () => {
            if (!turnoEnReprogramacion) return;
            const nuevaFecha = document.getElementById('reprog-fecha').value;
            const nuevaHora = document.getElementById('reprog-hora').value;

            if (!nuevaFecha || !nuevaHora) {
                mostrarAlerta('Elegí la nueva fecha y hacé clic en un horario disponible.', 'error', 'reprog-alerta');
                return;
            }

            try {
                const res = await fetch(`/api/turnos/${turnoEnReprogramacion.id}/reprogramar`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ fecha: nuevaFecha, hora: nuevaHora })
                });
                const data = await res.json();

                if (!res.ok) {
                    mostrarAlerta(data.error || 'No se pudo reprogramar.', 'error', 'reprog-alerta');
                    return;
                }

                cerrarModalReprogramar();
                mostrarAlerta('Turno reprogramado con éxito.', 'exito');
                await cargarDatosPagina();
                actualizarGrillaHorarios();
            } catch (err) {
                mostrarAlerta('Error de conexión con el servidor.', 'error', 'reprog-alerta');
            }
        });

        formTurno.addEventListener('submit', async (e) => {
            e.preventDefault();

            const dni = document.getElementById('dni').value;
            const nombre = document.getElementById('nombre').value;
            const apellido = document.getElementById('apellido').value;
            const telefono = document.getElementById('telefono').value;
            const email = document.getElementById('email').value;
            const idProfesional = Number(document.getElementById('profesional').value);
            const idPrestacion = Number(document.getElementById('prestacion').value);
            const idMedioPago = Number(document.getElementById('medio-pago').value);
            const fecha = document.getElementById('fecha').value;
            const hora = document.getElementById('hora').value;
            const observaciones = document.getElementById('observaciones').value;

            if (!Validador.validarDNI(dni)) {
                mostrarAlerta('El DNI debe tener entre 7 y 8 dígitos numéricos.', 'error');
                return;
            }
            if (!Validador.validarTexto(nombre) || !Validador.validarTexto(apellido)) {
                mostrarAlerta('Nombre y apellido deben contener solo letras.', 'error');
                return;
            }
            if (!Validador.validarTelefono(telefono)) {
                mostrarAlerta('Ingresá un teléfono de contacto válido.', 'error');
                return;
            }
            if (!Validador.validarEmail(email)) {
                mostrarAlerta('El formato del email ingresado no es válido.', 'error');
                return;
            }
            if (!idProfesional || !idPrestacion || !idMedioPago) {
                mostrarAlerta('Completá especialista, intervención y medio de pago.', 'error');
                return;
            }
            if (!Validador.validarFechaFutura(fecha)) {
                mostrarAlerta('La fecha del turno debe ser hoy o posterior.', 'error');
                return;
            }
            if (!hora) {
                mostrarAlerta('Seleccioná uno de los horarios disponibles.', 'error');
                return;
            }

            const nuevoCliente = new Cliente(dni, nombre, apellido, telefono, email);

            try {
                const res = await fetch('/api/turnos', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        cliente: nuevoCliente,
                        id_profesional: idProfesional,
                        id_prestacion: idPrestacion,
                        id_medio_pago: idMedioPago,
                        fecha,
                        hora,
                        observaciones
                    })
                });
                const data = await res.json();

                if (!res.ok) {
                    mostrarAlerta(data.error || 'Error al registrar el turno.', 'error');
                    return;
                }

                mostrarAlerta('Turno registrado con éxito.', 'exito');
                limpiarFormularioReserva();
                await cargarDatosPagina();

                if (data.id_turno) {
                    abrirModalTicketPorId(data.id_turno);
                }
            } catch (err) {
                mostrarAlerta('Error de conexión con el servidor.', 'error');
            }
        });
    }

    // Eventos de especialistas.html
    const filtrosStaff = document.getElementById('filtros-staff');
    if (filtrosStaff) {
        filtrosStaff.addEventListener('click', (e) => {
            const btn = e.target.closest('.btn-filtro-pill');
            if (!btn) return;
            filtrosStaff.querySelectorAll('.btn-filtro-pill').forEach(b => b.classList.remove('activo'));
            btn.classList.add('activo');
            filtroStaffActivo = btn.dataset.filtro;
            renderizarPaginaEspecialistas();
        });
    }

    const selCobertura = document.getElementById('selector-cobertura-nomenclador');
    if (selCobertura) {
        selCobertura.addEventListener('change', renderizarNomenclador);
    }

    // Eventos de pacientes.html
    const buscadorPacientes = document.getElementById('buscador-pacientes');
    if (buscadorPacientes) {
        buscadorPacientes.addEventListener('input', renderizarTablaPacientes);
    }

    // Eventos de estadisticas.html
    const filtroPeriodoEst = document.getElementById('filtro-periodo-est');
    if (filtroPeriodoEst) {
        filtroPeriodoEst.addEventListener('change', renderizarPaginaEstadisticas);
    }
});