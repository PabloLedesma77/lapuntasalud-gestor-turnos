CREATE DATABASE GestorTurnosDB;
GO

USE GestorTurnosDB;
GO

-- Tablas principales y restricciones de integridad

CREATE TABLE Especialidades (
    id_especialidad INT IDENTITY(1,1) PRIMARY KEY,
    nombre VARCHAR(80) NOT NULL UNIQUE,
    descripcion VARCHAR(200) NULL
);

CREATE TABLE Prestaciones (
    id_prestacion INT IDENTITY(1,1) PRIMARY KEY,
    id_especialidad INT NOT NULL,
    nombre VARCHAR(120) NOT NULL,
    duracion_minutos INT NOT NULL CHECK (duracion_minutos > 0),
    precio_base DECIMAL(10, 2) NOT NULL CHECK (precio_base >= 0),
    CONSTRAINT FK_Prestacion_Especialidad FOREIGN KEY (id_especialidad)
        REFERENCES Especialidades(id_especialidad)
);

CREATE TABLE Profesionales (
    id_profesional INT IDENTITY(1,1) PRIMARY KEY,
    nombre VARCHAR(60) NOT NULL,
    apellido VARCHAR(60) NOT NULL,
    matricula VARCHAR(25) NOT NULL UNIQUE,
    id_especialidad INT NOT NULL,
    consultorio VARCHAR(40) NOT NULL,
    dias_atencion VARCHAR(60) NOT NULL,
    dias_semana VARCHAR(20) NOT NULL,
    hora_inicio TIME(0) NOT NULL,
    hora_fin TIME(0) NOT NULL,
    intervalo_minutos INT NOT NULL CHECK (intervalo_minutos >= 10),
    foto_url VARCHAR(300) NULL,
    CONSTRAINT FK_Profesional_Especialidad FOREIGN KEY (id_especialidad)
        REFERENCES Especialidades(id_especialidad)
);

CREATE TABLE MediosPago (
    id_medio_pago INT IDENTITY(1,1) PRIMARY KEY,
    nombre VARCHAR(60) NOT NULL UNIQUE,
    porcentaje_ajuste DECIMAL(5, 2) NOT NULL DEFAULT 0
);

CREATE TABLE Clientes (
    id_cliente INT IDENTITY(1,1) PRIMARY KEY,
    dni VARCHAR(15) NOT NULL UNIQUE,
    nombre VARCHAR(60) NOT NULL,
    apellido VARCHAR(60) NOT NULL,
    telefono VARCHAR(25) NOT NULL,
    email VARCHAR(100) NULL
);

CREATE TABLE Turnos (
    id_turno INT IDENTITY(1,1) PRIMARY KEY,
    id_cliente INT NOT NULL,
    id_profesional INT NOT NULL,
    id_prestacion INT NOT NULL,
    id_medio_pago INT NOT NULL,
    fecha DATE NOT NULL,
    hora TIME(0) NOT NULL,
    precio_base DECIMAL(10, 2) NOT NULL CHECK (precio_base >= 0),
    porcentaje_ajuste DECIMAL(5, 2) NOT NULL DEFAULT 0,
    monto_final DECIMAL(10, 2) NOT NULL CHECK (monto_final >= 0),
    estado VARCHAR(20) NOT NULL DEFAULT 'Pendiente'
        CONSTRAINT CK_Turno_Estado CHECK (estado IN ('Pendiente', 'Confirmado', 'Atendido', 'Cancelado')),
    observaciones VARCHAR(250) NULL,
    CONSTRAINT FK_Turno_Cliente FOREIGN KEY (id_cliente) REFERENCES Clientes(id_cliente),
    CONSTRAINT FK_Turno_Profesional FOREIGN KEY (id_profesional) REFERENCES Profesionales(id_profesional),
    CONSTRAINT FK_Turno_Prestacion FOREIGN KEY (id_prestacion) REFERENCES Prestaciones(id_prestacion),
    CONSTRAINT FK_Turno_MedioPago FOREIGN KEY (id_medio_pago) REFERENCES MediosPago(id_medio_pago)
);
GO

-- Vistas relacionales

CREATE VIEW vw_ProfesionalesDetalle AS
SELECT 
    p.id_profesional,
    p.nombre + ' ' + p.apellido AS nombre_completo,
    p.matricula,
    p.id_especialidad,
    e.nombre AS especialidad_nombre,
    p.consultorio,
    p.dias_atencion,
    p.dias_semana,
    p.hora_inicio,
    p.hora_fin,
    p.intervalo_minutos,
    p.foto_url
FROM Profesionales p
INNER JOIN Especialidades e ON p.id_especialidad = e.id_especialidad;
GO

CREATE VIEW vw_PrestacionesDetalle AS
SELECT 
    pr.id_prestacion,
    pr.id_especialidad,
    e.nombre AS especialidad_nombre,
    pr.nombre AS prestacion_nombre,
    pr.duracion_minutos,
    pr.precio_base
FROM Prestaciones pr
INNER JOIN Especialidades e ON pr.id_especialidad = e.id_especialidad;
GO

CREATE VIEW vw_TurnosCompletos AS
SELECT 
    t.id_turno,
    t.fecha,
    t.hora,
    t.estado,
    t.precio_base,
    t.porcentaje_ajuste,
    t.monto_final,
    t.observaciones,
    c.id_cliente,
    c.dni AS cliente_dni,
    c.nombre + ' ' + c.apellido AS cliente_nombre,
    c.telefono AS cliente_telefono,
    p.id_profesional,
    p.nombre + ' ' + p.apellido AS profesional_nombre,
    p.consultorio,
    p.foto_url AS profesional_foto,
    e.nombre AS especialidad_nombre,
    pr.nombre AS prestacion_nombre,
    pr.duracion_minutos,
    mp.nombre AS medio_pago_nombre
FROM Turnos t
INNER JOIN Clientes c ON t.id_cliente = c.id_cliente
INNER JOIN Profesionales p ON t.id_profesional = p.id_profesional
INNER JOIN Especialidades e ON p.id_especialidad = e.id_especialidad
INNER JOIN Prestaciones pr ON t.id_prestacion = pr.id_prestacion
INNER JOIN MediosPago mp ON t.id_medio_pago = mp.id_medio_pago;
GO

-- Procedimiento almacenado para registro y validación de turnos

CREATE PROCEDURE sp_RegistrarTurno
    @id_cliente INT,
    @id_profesional INT,
    @id_prestacion INT,
    @id_medio_pago INT,
    @fecha DATE,
    @hora TIME(0),
    @observaciones VARCHAR(250) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @esp_prof INT, @esp_prest INT;
    DECLARE @dias_semana VARCHAR(20), @dia_elegido INT;
    DECLARE @hora_inicio TIME(0), @hora_fin TIME(0), @hora_fin_turno TIME(0);
    DECLARE @duracion_min INT;
    DECLARE @precio_base DECIMAL(10, 2), @porc_ajuste DECIMAL(5, 2), @monto_final DECIMAL(10, 2);

    SELECT 
        @esp_prof = id_especialidad,
        @dias_semana = dias_semana,
        @hora_inicio = hora_inicio,
        @hora_fin = hora_fin
    FROM Profesionales
    WHERE id_profesional = @id_profesional;

    IF @esp_prof IS NULL
    BEGIN
        RAISERROR('El profesional seleccionado no existe.', 16, 1);
        RETURN;
    END

    -- Día de la semana normalizado (1 = Lunes ... 7 = Domingo)
    SET @dia_elegido = (DATEPART(WEEKDAY, @fecha) + @@DATEFIRST - 2) % 7 + 1;

    IF CHARINDEX(CAST(@dia_elegido AS VARCHAR(1)), @dias_semana) = 0
    BEGIN
        RAISERROR('El especialista no atiende el día de la semana seleccionado.', 16, 1);
        RETURN;
    END

    SELECT @esp_prest = id_especialidad, @duracion_min = duracion_minutos, @precio_base = precio_base
    FROM Prestaciones
    WHERE id_prestacion = @id_prestacion;

    IF @esp_prest IS NULL OR @esp_prest <> @esp_prof
    BEGIN
        RAISERROR('La práctica elegida no corresponde a la especialidad del profesional.', 16, 1);
        RETURN;
    END

    SET @hora_fin_turno = DATEADD(MINUTE, @duracion_min, @hora);

    IF @hora < @hora_inicio OR @hora_fin_turno > @hora_fin
    BEGIN
        RAISERROR('El horario o la duración de la práctica exceden la jornada del especialista.', 16, 1);
        RETURN;
    END

    IF EXISTS (
        SELECT 1
        FROM Turnos t
        INNER JOIN Prestaciones pr ON t.id_prestacion = pr.id_prestacion
        WHERE t.id_profesional = @id_profesional
          AND t.fecha = @fecha
          AND t.estado <> 'Cancelado'
          AND @hora < DATEADD(MINUTE, pr.duracion_minutos, t.hora)
          AND @hora_fin_turno > t.hora
    )
    BEGIN
        RAISERROR('Ese rango horario se superpone con otro turno ya reservado.', 16, 1);
        RETURN;
    END

    SELECT @porc_ajuste = porcentaje_ajuste
    FROM MediosPago
    WHERE id_medio_pago = @id_medio_pago;

    IF @porc_ajuste IS NULL
    BEGIN
        RAISERROR('Medio de pago inválido.', 16, 1);
        RETURN;
    END

    SET @monto_final = ROUND(@precio_base * (1 + (@porc_ajuste / 100.0)), 2);

    INSERT INTO Turnos (
        id_cliente, id_profesional, id_prestacion, id_medio_pago,
        fecha, hora, precio_base, porcentaje_ajuste, monto_final, estado, observaciones
    )
    VALUES (
        @id_cliente, @id_profesional, @id_prestacion, @id_medio_pago,
        @fecha, @hora, @precio_base, @porc_ajuste, @monto_final, 'Pendiente', @observaciones
    );

    SELECT SCOPE_IDENTITY() AS id_turno;
END;
GO

-- Datos iniciales

INSERT INTO Especialidades (nombre, descripcion) VALUES
('Clínica Médica', 'Atención primaria, diagnóstico integral y medicina preventiva.'),
('Neurología', 'Diagnóstico y tratamiento de trastornos del sistema nervioso.'),
('Diabetología', 'Control metabólico, diabetes tipo 1 y 2 y prevención.'),
('Cirugía General', 'Evaluación prequirúrgica y procedimientos quirúrgicos ambulatorios.'),
('Enfermería', 'Curaciones, inyectables, control de signos vitales y nebulizaciones.'),
('Cardiología', 'Prevención, diagnóstico y seguimiento cardiovascular.'),
('Odontología', 'Salud bucodental, operatoria y prevención.');

INSERT INTO Prestaciones (id_especialidad, nombre, duracion_minutos, precio_base) VALUES
(1, 'Consulta Clínica General', 30, 18000.00),
(1, 'Chequeo Preventivo y Apto Físico', 40, 24000.00),
(2, 'Consulta Neurológica Especializada', 40, 32000.00),
(2, 'Electroencefalograma (EEG)', 45, 48000.00),
(3, 'Consulta Diabetológica Integral', 40, 28000.00),
(3, 'Control Metabólico y Pie Diabético', 30, 22000.00),
(4, 'Consulta Prequirúrgica', 30, 30000.00),
(4, 'Curación Postoperatoria y Retiro de Puntos', 20, 15000.00),
(4, 'Cirugía Menor Ambulatoria', 60, 195000.00),
(5, 'Control de Signos Vitales y Glucemia', 15, 4500.00),
(5, 'Aplicación de Inyectable (IM / EV)', 15, 6500.00),
(5, 'Curación Plana / Nebulización', 20, 9500.00),
(6, 'Consulta Cardiológica + Electrocardiograma', 30, 30000.00),
(6, 'Ergometría (Prueba de Esfuerzo)', 45, 52000.00),
(7, 'Consulta y Diagnóstico Odontológico', 30, 20000.00),
(7, 'Limpieza Ultrasónica y Arreglo Simple', 45, 35000.00);

INSERT INTO Profesionales (nombre, apellido, matricula, id_especialidad, consultorio, dias_atencion, dias_semana, hora_inicio, hora_fin, intervalo_minutos, foto_url) VALUES
('Laura', 'Gómez', 'MP-4102', 1, 'Consultorio 01', 'Lun a Vie', '1,2,3,4,5', '08:00', '13:00', 30, 'https://images.unsplash.com/photo-1559839734-2b71ea197ec2?auto=format&fit=crop&w=400&q=80'),
('Fernando', 'Aguirre', 'MP-3890', 2, 'Consultorio 02', 'Lun, Mié y Vie', '1,3,5', '14:00', '19:00', 40, 'https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?auto=format&fit=crop&w=400&q=80'),
('Sofía', 'Benítez', 'MP-4511', 3, 'Consultorio 03', 'Mar y Jue', '2,4', '09:00', '14:00', 30, 'https://images.unsplash.com/photo-1594824476967-48c8b964273f?auto=format&fit=crop&w=400&q=80'),
('Diego', 'Fernández', 'MP-3215', 4, 'Quirófano Amb.', 'Mar y Jue', '2,4', '15:00', '20:00', 30, 'https://images.unsplash.com/photo-1622253692010-333f2da6031d?auto=format&fit=crop&w=400&q=80'),
('Carla', 'Pérez', 'ME-1120', 5, 'Enfermería A', 'Lun a Sáb', '1,2,3,4,5,6', '07:00', '14:00', 30, 'https://images.unsplash.com/photo-1651008376811-b90baee60c1f?auto=format&fit=crop&w=400&q=80'),
('Matías', 'Roldán', 'ME-1185', 5, 'Enfermería B', 'Lun a Sáb', '1,2,3,4,5,6', '14:00', '21:00', 30, 'https://images.unsplash.com/photo-1537368910025-700350fe46c7?auto=format&fit=crop&w=400&q=80'),
('Martín', 'Sosa', 'MP-3977', 6, 'Consultorio 04', 'Lun, Mié y Vie', '1,3,5', '08:30', '13:30', 30, 'https://images.unsplash.com/photo-1582750433449-648ed127bb54?auto=format&fit=crop&w=400&q=80'),
('Valeria', 'Castro', 'MO-2094', 7, 'Box Odontológico', 'Mar a Vie', '2,3,4,5', '10:00', '16:00', 30, 'https://images.unsplash.com/photo-1614608682850-e0d6ed316d47?auto=format&fit=crop&w=400&q=80');

INSERT INTO MediosPago (nombre, porcentaje_ajuste) VALUES
('Efectivo (10% Descuento)', -10.00),
('Transferencia Bancaria', 0.00),
('Tarjeta de Débito', 0.00),
('Tarjeta de Crédito - 3 Cuotas (+15%)', 15.00),
('Obra Social DOSEP (30% Cobertura)', -30.00);

INSERT INTO Clientes (dni, nombre, apellido, telefono, email) VALUES
('38123456', 'Juan', 'Rodríguez', '2664112233', 'juan.rodriguez@mail.com'),
('29456789', 'María', 'Lucero', '2664556677', 'mlucero@mail.com'),
('41987654', 'Lucas', 'Giménez', '2664889900', 'lucasg@mail.com'),
('33654321', 'Elena', 'Quiroga', '2664332211', 'elena.quiroga@mail.com');

-- Turnos de prueba ejecutando el procedimiento almacenado
EXEC sp_RegistrarTurno 1, 1, 1, 1, '2026-11-25', '09:00', 'Control anual general';
EXEC sp_RegistrarTurno 2, 4, 9, 4, '2026-11-24', '16:00', 'Extracción de lipoma superficial';
EXEC sp_RegistrarTurno 3, 5, 11, 1, '2026-11-25', '08:00', 'Aplicación intramuscular con orden médica';
EXEC sp_RegistrarTurno 4, 2, 3, 5, '2026-11-25', '15:20', 'Cefaleas recurrentes';
EXEC sp_RegistrarTurno 1, 3, 5, 2, '2026-11-26', '10:00', 'Control trimestral';
EXEC sp_RegistrarTurno 2, 7, 13, 3, '2026-11-27', '09:30', 'Apto físico deportivo';
GO

UPDATE Turnos SET estado = 'Confirmado' WHERE id_turno IN (1, 2);
UPDATE Turnos SET estado = 'Atendido' WHERE id_turno = 3;
UPDATE Turnos SET estado = 'Cancelado' WHERE id_turno = 6;
GO
