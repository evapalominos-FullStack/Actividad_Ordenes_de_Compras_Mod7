-- ============================================================
-- ESQUEMA DE BASE DE DATOS: Tienda con Órdenes de Compra
-- Ejecuta este archivo en PostgreSQL para crear las tablas
-- y cargar datos de prueba
-- ============================================================

-- Elimina las tablas si ya existen (orden importante por las FK)
DROP TABLE IF EXISTS lista_productos CASCADE;
DROP TABLE IF EXISTS despachos      CASCADE;
DROP TABLE IF EXISTS orden          CASCADE;
DROP TABLE IF EXISTS direcciones    CASCADE;
DROP TABLE IF EXISTS clientes       CASCADE;
DROP TABLE IF EXISTS productos      CASCADE;

-- ──────────────────────────────────────────────
-- TABLA: productos
--   Almacena el catálogo de productos y su stock
-- ──────────────────────────────────────────────
CREATE TABLE productos (
  id_producto  SERIAL PRIMARY KEY,
  nombre       VARCHAR(100) NOT NULL,
  precio       NUMERIC(10,2) NOT NULL,
  existencias  INT NOT NULL DEFAULT 0  -- cantidad disponible en bodega
);

-- ──────────────────────────────────────────────
-- TABLA: clientes
--   RUT es la clave primaria (identificador único)
-- ──────────────────────────────────────────────
CREATE TABLE clientes (
  rut    VARCHAR(12) PRIMARY KEY,       -- Ej: "12345678-9"
  nombre VARCHAR(100) NOT NULL,
  email  VARCHAR(100)
);

-- ──────────────────────────────────────────────
-- TABLA: direcciones
--   Un cliente puede tener varias direcciones
-- ──────────────────────────────────────────────
CREATE TABLE direcciones (
  id_direccion SERIAL PRIMARY KEY,
  rut          VARCHAR(12) NOT NULL REFERENCES clientes(rut),
  calle        VARCHAR(150) NOT NULL,
  ciudad       VARCHAR(80)  NOT NULL
);

-- ──────────────────────────────────────────────
-- TABLA: orden
--   Cabecera de cada orden de compra
-- ──────────────────────────────────────────────
CREATE TABLE orden (
  id_orden SERIAL PRIMARY KEY,
  rut      VARCHAR(12) NOT NULL REFERENCES clientes(rut),
  fecha    TIMESTAMP NOT NULL DEFAULT NOW(),
  total    NUMERIC(12,2) NOT NULL DEFAULT 0
);

-- ──────────────────────────────────────────────
-- TABLA: despachos
--   Cada orden tiene exactamente un despacho
-- ──────────────────────────────────────────────
CREATE TABLE despachos (
  id_despacho    SERIAL PRIMARY KEY,
  id_orden       INT NOT NULL REFERENCES orden(id_orden),
  id_direccion   INT NOT NULL REFERENCES direcciones(id_direccion),
  fecha_despacho DATE NOT NULL
);

-- ──────────────────────────────────────────────
-- TABLA: lista_productos
--   Detalle de qué productos y cuántos lleva cada orden
-- ──────────────────────────────────────────────
CREATE TABLE lista_productos (
  id_orden          INT NOT NULL REFERENCES orden(id_orden),
  id_producto       INT NOT NULL REFERENCES productos(id_producto),
  cantidad_producto INT  NOT NULL CHECK (cantidad_producto > 0),
  precio_unitario   NUMERIC(10,2) NOT NULL,
  PRIMARY KEY (id_orden, id_producto)   -- una orden no repite el mismo producto
);

-- ============================================================
-- DATOS DE PRUEBA
-- ============================================================

INSERT INTO productos (nombre, precio, existencias) VALUES
  ('Teclado Mecánico',   45990,  10),
  ('Mouse Inalámbrico',  19990,  25),
  ('Monitor 24"',       189990,   5),
  ('Auriculares USB',    34990,  15),
  ('Webcam HD',          49990,   8);

INSERT INTO clientes (rut, nombre, email) VALUES
  ('12345678-9', 'Ana López',    'ana@mail.com'),
  ('98765432-1', 'Carlos Vera',  'carlos@mail.com'),
  ('11111111-1', 'María Soto',   'maria@mail.com');

INSERT INTO direcciones (rut, calle, ciudad) VALUES
  ('12345678-9', 'Av. Providencia 1234', 'Santiago'),
  ('12345678-9', 'Calle Larga 56',       'Valparaíso'),
  ('98765432-1', 'Los Leones 789',       'Santiago'),
  ('11111111-1', 'Gran Avenida 321',     'Santiago');
