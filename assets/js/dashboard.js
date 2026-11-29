const SUPABASE_URL = 'https://iwcqmpckjohfhzursqaf.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_5EPJywJcULLX3gnnedbp_w_u16YlpmO';
const DISPOSITIVO_ID = 'esp32_demo';
const MAX_PUNTOS = 15;

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let estadoBomba = false;
let sesionActiva = null;
let actualizandoBomba = false;

const elTemp = document.getElementById('temp');
const elHum = document.getElementById('hum');
const elUltimaHora = document.getElementById('ultimaHora');
const btnBomba = document.getElementById('btnBomba');
const elMensajeControl = document.getElementById('mensajeControl');
const formAuth = document.getElementById('formAuth');
const panelSesion = document.getElementById('panelSesion');
const textoUsuario = document.getElementById('textoUsuario');
const btnLogout = document.getElementById('btnLogout');

const ctx = document.getElementById('graficaSensores').getContext('2d');
const grafica = new Chart(ctx, {
    type: 'line',
    data: {
    labels: [],
    datasets: [
        {
        label: 'Temperatura (°C)',
        data: [],
        borderColor: '#E07A2E',
        backgroundColor: 'rgba(224, 122, 46, 0.12)',
        borderWidth: 2,
        tension: 0.3,
        fill: true
        },
        {
        label: 'Humedad (%)',
        data: [],
        borderColor: '#0077B6',
        backgroundColor: 'rgba(0, 119, 182, 0.12)',
        borderWidth: 2,
        tension: 0.3,
        fill: true
        }
    ]
    },
    options: {
    responsive: true,
    maintainAspectRatio: false,
    scales: { y: { beginAtZero: false } },
    animation: { duration: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 400 }
    }
});

function formatearHora(fechaISO) {
    const fecha = new Date(fechaISO);
    if (Number.isNaN(fecha.getTime())) return 'Hora inválida';
    return fecha.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function mostrarMensajeControl(texto, esError = false) {
    elMensajeControl.textContent = texto;
    elMensajeControl.className = esError ? 'estado-msg error' : 'estado-msg';
}

function actualizarEstadoAuthUI(session) {
    sesionActiva = session;
    const autenticado = Boolean(session && session.user);

    formAuth.hidden = autenticado;
    panelSesion.hidden = !autenticado;
    btnBomba.disabled = !autenticado || actualizandoBomba;

    if (autenticado) {
    textoUsuario.textContent = `Operador conectado: ${session.user.email || 'Usuario autenticado'}`;
    } else {
    textoUsuario.textContent = '';
    }

    actualizarBotonBomba(estadoBomba);
}

function actualizarResumenGrafica() {
    const resumen = document.getElementById('resumenGrafica');
    if (!resumen) return;
    const n = grafica.data.labels.length;
    if (n === 0) {
    resumen.textContent = 'Sin lecturas para mostrar en la gráfica.';
    return;
    }
    const t = grafica.data.datasets[0].data;
    const h = grafica.data.datasets[1].data;
    resumen.textContent =
    `Gráfica de las últimas ${n} lecturas, de ${grafica.data.labels[0]} a ${grafica.data.labels[n - 1]}. ` +
    `Última lectura: temperatura ${t[n - 1]} grados Celsius, humedad ${h[n - 1]} por ciento. ` +
    `La temperatura estuvo entre ${Math.min(...t)} y ${Math.max(...t)} grados, ` +
    `y la humedad entre ${Math.min(...h)} y ${Math.max(...h)} por ciento.`;
}

function actualizarTarjetas(dato) {
    elTemp.textContent = `${dato.temperatura} °C`;
    elHum.textContent = `${dato.humedad} %`;
    elUltimaHora.textContent = `Última lectura: ${formatearHora(dato.created_at)}`;
}

function agregarPuntoGrafica(dato) {
    if (grafica.data.labels.length >= MAX_PUNTOS) {
    grafica.data.labels.shift();
    grafica.data.datasets[0].data.shift();
    grafica.data.datasets[1].data.shift();
    }
    grafica.data.labels.push(formatearHora(dato.created_at));
    grafica.data.datasets[0].data.push(dato.temperatura);
    grafica.data.datasets[1].data.push(dato.humedad);
    grafica.update();
    actualizarResumenGrafica();
}

function actualizarBotonBomba(encendida) {
    estadoBomba = Boolean(encendida);
    const etiquetaEstado = estadoBomba ? '💧 BOMBA ENCENDIDA' : '🛑 BOMBA APAGADA';

    if (!sesionActiva) {
    btnBomba.textContent = `${etiquetaEstado} (Inicia sesión para operar)`;
    } else {
    btnBomba.textContent = estadoBomba
        ? '💧 BOMBA ENCENDIDA (Clic para apagar)'
        : '🛑 BOMBA APAGADA (Clic para encender)';
    }

    btnBomba.className = estadoBomba ? 'btn-control btn-on' : 'btn-control btn-off';
    btnBomba.disabled = !sesionActiva || actualizandoBomba;
}

async function alternarBomba() {
    if (!sesionActiva || actualizandoBomba) return;

    const estadoAnterior = estadoBomba;
    const nuevoEstado = !estadoAnterior;

    actualizandoBomba = true;
    btnBomba.disabled = true;
    btnBomba.textContent = 'Enviando comando...';
    mostrarMensajeControl('');

    const { data, error } = await db
    .from('estado_actuadores')
    .update({ bomba_agua: nuevoEstado, actualizado_en: new Date().toISOString() })
    .eq('dispositivo_id', DISPOSITIVO_ID)
    .select('bomba_agua')
    .maybeSingle();

    actualizandoBomba = false;

    if (error || !data) {
    actualizarBotonBomba(estadoAnterior);
    console.error('Error al cambiar bomba:', error ? error.message : 'sin filas afectadas (permisos o registro inexistente)');
    mostrarMensajeControl(
        'No se pudo cambiar el estado de la bomba. Verifica tu sesión e inténtalo de nuevo.',
        true
    );
    return;
    }

    actualizarBotonBomba(data.bomba_agua);
    mostrarMensajeControl(`Estado actualizado a ${data.bomba_agua ? 'ENCENDIDA' : 'APAGADA'}.`);
}

async function cargarDatosIniciales() {
    const { data: lecturas, error: errLecturas } = await db
    .from('lecturas_sensores')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(MAX_PUNTOS);

    if (errLecturas) {
    elUltimaHora.textContent = 'No fue posible cargar las lecturas.';
    console.error('Error lecturas:', errLecturas.message);
    } else if (lecturas && lecturas.length > 0) {
    actualizarTarjetas(lecturas[0]);
    grafica.data.labels = [];
    grafica.data.datasets[0].data = [];
    grafica.data.datasets[1].data = [];

    lecturas.slice().reverse().forEach(dato => {
        grafica.data.labels.push(formatearHora(dato.created_at));
        grafica.data.datasets[0].data.push(dato.temperatura);
        grafica.data.datasets[1].data.push(dato.humedad);
    });
    grafica.update();
    actualizarResumenGrafica();
    } else {
    elUltimaHora.textContent = 'Sin lecturas registradas aún.';
    }

    const { data: actuador, error: errBomba } = await db
    .from('estado_actuadores')
    .select('bomba_agua')
    .eq('dispositivo_id', DISPOSITIVO_ID)
    .maybeSingle();

    if (errBomba) {
    console.error('Error al consultar actuador:', errBomba.message);
    mostrarMensajeControl('No se pudo consultar el estado de la bomba.', true);
    actualizarBotonBomba(false);
    } else if (actuador) {
    actualizarBotonBomba(actuador.bomba_agua);
    } else {
    actualizarBotonBomba(false);
    }
}

    let canalesActivos = false;

function limpiarDatosPrivados() {
    elTemp.textContent = '-- °C';
    elHum.textContent = '-- %';
    elUltimaHora.textContent = 'Inicia sesión para visualizar lecturas en vivo.';
    grafica.data.labels = [];
    grafica.data.datasets[0].data = [];
    grafica.data.datasets[1].data = [];
    grafica.update();
    actualizarResumenGrafica();
    actualizarBotonBomba(false);
}

function suscribirCanalesRealtime() {
    if (canalesActivos) return;
    canalesActivos = true;

    db.channel('sensores-vivo')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'lecturas_sensores' }, payload => {
        if (!sesionActiva) return;
        actualizarTarjetas(payload.new);
        agregarPuntoGrafica(payload.new);
    })
    .subscribe((status) => {
        if (status === 'CHANNEL_ERROR') {
        elUltimaHora.textContent = 'Error en suscripción en tiempo real.';
        }
    });

    db.channel('actuadores-vivo')
    .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'estado_actuadores', filter: `dispositivo_id=eq.${DISPOSITIVO_ID}` },
        payload => {
        if (!sesionActiva) return;
        actualizarBotonBomba(payload.new.bomba_agua);
        }
    )
    .subscribe();
}

async function iniciar() {
    const { data: { session } } = await db.auth.getSession();
    actualizarEstadoAuthUI(session);

    if (session) {
    await cargarDatosIniciales();
    suscribirCanalesRealtime();
    } else {
    limpiarDatosPrivados();
    }

    db.auth.onAuthStateChange(async (_event, sessionActual) => {
    actualizarEstadoAuthUI(sessionActual);
    if (sessionActual) {
        await cargarDatosIniciales();
        suscribirCanalesRealtime();
    } else {
        limpiarDatosPrivados();
    }
    });
}

btnBomba.addEventListener('click', alternarBomba);

formAuth.addEventListener('submit', async (e) => {
    e.preventDefault();
    mostrarMensajeControl('Verificando credenciales...');
    const email = document.getElementById('authEmail').value.trim();
    const password = document.getElementById('authPassword').value;

    const { error } = await db.auth.signInWithPassword({ email, password });
    if (error) {
    console.error('Error de autenticación:', error.message);
    mostrarMensajeControl('No se pudo iniciar sesión. Revisa tu correo y contraseña.', true);
    } else {
    formAuth.reset();
    mostrarMensajeControl('Sesión iniciada. Control desbloqueado.');
    }
});

btnLogout.addEventListener('click', async () => {
    await db.auth.signOut();
    limpiarDatosPrivados();
    mostrarMensajeControl('Sesión cerrada.');
});

iniciar();
