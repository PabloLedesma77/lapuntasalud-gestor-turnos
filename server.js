const express = require('express');
const sql = require('mssql/msnodesqlv8');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 80;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const dbConfig = {
    connectionString:
        process.env.DB_CONNECTION ||
        'Driver={ODBC Driver 17 for SQL Server};Server=DESKTOP-L36TF68\\SQLEXPRESS;Database=GestorTurnosDB;Trusted_Connection=yes;'
};

let pool = null;

async function getPool() {
    if (!pool) {
        pool = await sql.connect(dbConfig);
    }
    return pool;
}

app.get('/api/profesionales', async (req, res) => {
    try {
        const db = await getPool();
        const { recordset } = await db.request().query(`
            SELECT *,
                CONVERT(VARCHAR(5), hora_inicio, 108) AS inicio_str,
                CONVERT(VARCHAR(5), hora_fin, 108) AS fin_str
            FROM vw_ProfesionalesDetalle
            ORDER BY id_especialidad, nombre_completo
        `);
        res.json(recordset);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Error al cargar profesionales.' });
    }
});

app.get('/api/prestaciones', async (req, res) => {
    try {
        const db = await getPool();
        const { recordset } = await db.request()
            .query('SELECT * FROM vw_PrestacionesDetalle ORDER BY id_especialidad, precio_base');
        res.json(recordset);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Error al cargar prestaciones.' });
    }
});

app.get('/api/medios-pago', async (req, res) => {
    try {
        const db = await getPool();
        const { recordset } = await db.request()
            .query('SELECT * FROM MediosPago ORDER BY id_medio_pago');
        res.json(recordset);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Error al cargar medios de pago.' });
    }
});

app.get('/api/horarios-ocupados', async (req, res) => {
    const { id_profesional, fecha, excluir_turno } = req.query;
    if (!id_profesional || !fecha) return res.json([]);

    try {
        const db = await getPool();
        const request = db.request()
            .input('id_profesional', sql.Int, Number(id_profesional))
            .input('fecha', sql.VarChar(10), fecha);

        let filtroExclusion = '';
        if (excluir_turno) {
            request.input('excluir', sql.Int, Number(excluir_turno));
            filtroExclusion = 'AND t.id_turno <> @excluir';
        }

        const { recordset } = await request.query(`
            SELECT 
                CONVERT(VARCHAR(5), t.hora, 108) AS hora,
                pr.duracion_minutos AS duracion
            FROM Turnos t
            INNER JOIN Prestaciones pr ON t.id_prestacion = pr.id_prestacion
            WHERE t.id_profesional = @id_profesional
              AND t.fecha = @fecha
              AND t.estado <> 'Cancelado'
              ${filtroExclusion}
        `);

        res.json(recordset);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Error al consultar horarios ocupados.' });
    }
});

app.get('/api/turnos', async (req, res) => {
    try {
        const db = await getPool();
        const { recordset } = await db.request()
            .query('SELECT * FROM vw_TurnosCompletos ORDER BY fecha, hora');
        res.json(recordset);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Error al obtener turnos.' });
    }
});

app.get('/api/clientes/:dni', async (req, res) => {
    try {
        const db = await getPool();
        const { recordset } = await db.request()
            .input('dni', sql.VarChar(15), req.params.dni.trim())
            .query('SELECT id_cliente, dni, nombre, apellido, telefono, email FROM Clientes WHERE dni = @dni');

        if (recordset.length === 0) {
            return res.status(404).json({ encontrado: false });
        }
        res.json({ encontrado: true, cliente: recordset[0] });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Error al buscar paciente.' });
    }
});

app.get('/api/clientes', async (req, res) => {
    try {
        const db = await getPool();
        const { recordset } = await db.request().query(`
            SELECT 
                c.id_cliente, c.dni, c.nombre, c.apellido, c.telefono, c.email,
                COUNT(t.id_turno) AS total_turnos,
                MAX(t.fecha) AS ultima_fecha,
                ISNULL(SUM(CASE WHEN t.estado IN ('Confirmado', 'Atendido') THEN t.monto_final ELSE 0 END), 0) AS total_abonado
            FROM Clientes c
            LEFT JOIN Turnos t ON c.id_cliente = t.id_cliente
            GROUP BY c.id_cliente, c.dni, c.nombre, c.apellido, c.telefono, c.email
            ORDER BY total_turnos DESC, c.apellido
        `);
        res.json(recordset);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Error al obtener pacientes.' });
    }
});

app.post('/api/turnos', async (req, res) => {
    const { cliente, id_profesional, id_prestacion, id_medio_pago, fecha, hora, observaciones } = req.body;

    try {
        const db = await getPool();

        const existente = await db.request()
            .input('dni', sql.VarChar(15), cliente.dni)
            .query('SELECT id_cliente FROM Clientes WHERE dni = @dni');

        let idCliente;
        if (existente.recordset.length > 0) {
            idCliente = existente.recordset[0].id_cliente;
            await db.request()
                .input('id_cliente', sql.Int, idCliente)
                .input('telefono', sql.VarChar(25), cliente.telefono)
                .input('email', sql.VarChar(100), cliente.email || null)
                .query('UPDATE Clientes SET telefono = @telefono, email = COALESCE(@email, email) WHERE id_cliente = @id_cliente');
        } else {
            const nuevo = await db.request()
                .input('dni', sql.VarChar(15), cliente.dni)
                .input('nombre', sql.VarChar(60), cliente.nombre)
                .input('apellido', sql.VarChar(60), cliente.apellido)
                .input('telefono', sql.VarChar(25), cliente.telefono)
                .input('email', sql.VarChar(100), cliente.email || null)
                .query(`
                    INSERT INTO Clientes (dni, nombre, apellido, telefono, email)
                    VALUES (@dni, @nombre, @apellido, @telefono, @email);
                    SELECT SCOPE_IDENTITY() AS id_cliente;
                `);
            idCliente = nuevo.recordset[0].id_cliente;
        }

        const spRes = await db.request()
            .input('id_cliente', sql.Int, idCliente)
            .input('id_profesional', sql.Int, id_profesional)
            .input('id_prestacion', sql.Int, id_prestacion)
            .input('id_medio_pago', sql.Int, id_medio_pago)
            .input('fecha', sql.VarChar(10), fecha)
            .input('hora', sql.VarChar(8), hora)
            .input('observaciones', sql.VarChar(250), observaciones || null)
            .execute('sp_RegistrarTurno');

        const idTurno = spRes.recordset?.[0]?.id_turno ?? null;
        res.status(201).json({ mensaje: 'Turno registrado.', id_turno: idTurno });
    } catch (err) {
        console.error(err.message);
        res.status(400).json({ error: err.message });
    }
});

app.put('/api/turnos/:id', async (req, res) => {
    const idTurno = Number(req.params.id);
    const { estado } = req.body;

    try {
        const db = await getPool();

        if (estado !== 'Cancelado') {
            const choque = await db.request()
                .input('id', sql.Int, idTurno)
                .query(`
                    SELECT 1
                    FROM Turnos t1
                    INNER JOIN Prestaciones pr1 ON t1.id_prestacion = pr1.id_prestacion
                    INNER JOIN Turnos t2 ON t1.id_profesional = t2.id_profesional AND t1.fecha = t2.fecha
                    INNER JOIN Prestaciones pr2 ON t2.id_prestacion = pr2.id_prestacion
                    WHERE t1.id_turno = @id
                      AND t2.id_turno <> @id
                      AND t2.estado <> 'Cancelado'
                      AND t1.hora < DATEADD(MINUTE, pr2.duracion_minutos, t2.hora)
                      AND DATEADD(MINUTE, pr1.duracion_minutos, t1.hora) > t2.hora
                `);

            if (choque.recordset.length > 0) {
                return res.status(400).json({ error: 'Ese horario ya está ocupado por otro turno.' });
            }
        }

        await db.request()
            .input('id', sql.Int, idTurno)
            .input('estado', sql.VarChar(20), estado)
            .query('UPDATE Turnos SET estado = @estado WHERE id_turno = @id');

        res.json({ mensaje: 'Estado actualizado.' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'No se pudo actualizar el estado.' });
    }
});

// Reprograma día y hora validando jornada laboral y superposición
app.patch('/api/turnos/:id/reprogramar', async (req, res) => {
    const idTurno = Number(req.params.id);
    const { fecha, hora } = req.body;

    if (!fecha || !hora) {
        return res.status(400).json({ error: 'Debés indicar la nueva fecha y hora.' });
    }

    try {
        const db = await getPool();

        const info = await db.request()
            .input('id', sql.Int, idTurno)
            .query(`
                SELECT 
                    t.id_profesional,
                    t.estado,
                    p.dias_semana,
                    CONVERT(VARCHAR(5), p.hora_inicio, 108) AS inicio_str,
                    CONVERT(VARCHAR(5), p.hora_fin, 108) AS fin_str,
                    pr.duracion_minutos
                FROM Turnos t
                INNER JOIN Profesionales p ON t.id_profesional = p.id_profesional
                INNER JOIN Prestaciones pr ON t.id_prestacion = pr.id_prestacion
                WHERE t.id_turno = @id
            `);

        if (info.recordset.length === 0) {
            return res.status(404).json({ error: 'Turno no encontrado.' });
        }

        const turno = info.recordset[0];
        if (turno.estado === 'Cancelado' || turno.estado === 'Atendido') {
            return res.status(400).json({ error: 'Solo se pueden reprogramar turnos pendientes o confirmados.' });
        }

        const [anio, mes, dia] = fecha.split('-').map(Number);
        const fechaLocal = new Date(anio, mes - 1, dia);
        const diaSemana = fechaLocal.getDay() === 0 ? 7 : fechaLocal.getDay();

        if (!turno.dias_semana.split(',').map(Number).includes(diaSemana)) {
            return res.status(400).json({ error: 'El especialista no atiende ese día de la semana.' });
        }

        const choque = await db.request()
            .input('id', sql.Int, idTurno)
            .input('id_prof', sql.Int, turno.id_profesional)
            .input('fecha', sql.VarChar(10), fecha)
            .input('hora', sql.VarChar(8), hora)
            .input('duracion', sql.Int, turno.duracion_minutos)
            .query(`
                SELECT 1
                FROM Turnos t
                INNER JOIN Prestaciones pr ON t.id_prestacion = pr.id_prestacion
                WHERE t.id_profesional = @id_prof
                  AND t.fecha = @fecha
                  AND t.id_turno <> @id
                  AND t.estado <> 'Cancelado'
                  AND CAST(@hora AS TIME(0)) < DATEADD(MINUTE, pr.duracion_minutos, t.hora)
                  AND DATEADD(MINUTE, @duracion, CAST(@hora AS TIME(0))) > t.hora
            `);

        if (choque.recordset.length > 0) {
            return res.status(400).json({ error: 'El nuevo horario se superpone con otro turno.' });
        }

        await db.request()
            .input('id', sql.Int, idTurno)
            .input('fecha', sql.VarChar(10), fecha)
            .input('hora', sql.VarChar(8), hora)
            .query('UPDATE Turnos SET fecha = @fecha, hora = @hora WHERE id_turno = @id');

        res.json({ mensaje: 'Turno reprogramado correctamente.' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Error al reprogramar el turno.' });
    }
});

app.listen(PORT, () => {
    console.log(`LaPuntaSALUD corriendo en http://lapuntasalud.local`);
});