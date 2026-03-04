// ============================================================
// server.js — Servidor principal
//
// Rutas que expone:
//   GET  /api?filtro=...    → consultas de datos
//   POST /api/orden         → crear orden con transacción
// ============================================================

const express = require('express');
const cors    = require('cors');
require('dotenv').config();

const pool   = require('./db');        // nuestro pool de conexiones
const app    = express();
const PORT   = process.env.PORT || 3000;

// ── Middlewares básicos ──────────────────────────────────────
app.use(cors());                       // permite peticiones desde el frontend
app.use(express.json());               // permite leer JSON en el body del POST

// ── Servir el frontend estático ──────────────────────────────
// Así con un solo servidor tenemos back + front
const path = require('path');
app.use(express.static(path.join(__dirname, '../frontend'))); // ajusta la ruta según tu estructura

// ============================================================
//  GET /api  — todas las consultas de lectura
//
//  Se decide qué devolver según el parámetro "filtro" en la URL
//  Ejemplos:
//    /api?filtro=producto
//    /api?filtro=producto&id=1
//    /api?filtro=ordenes&rut=12345678-9
// ============================================================
app.get('/api', async (req, res) => {
  // Extraemos los parámetros de la URL (?filtro=... &id=... etc.)
  const { filtro, id, rut, orden } = req.query;

  try {

    // ── 1. LISTA DE PRODUCTOS ─────────────────────────────────
    if (filtro === 'productos' && !id && !orden) {
      const q = { text: 'SELECT * FROM productos ORDER BY id_producto' };
      const { rows } = await pool.query(q);
      return res.json(rows);
    }

    // ── 2. PRODUCTO POR ID ────────────────────────────────────
    if (filtro === 'productos' && id) {
      const q = {
        text:   'SELECT * FROM productos WHERE id_producto = $1',
        values: [id],   // $1 se reemplaza por el valor de "id" → evita SQL injection
      };
      const { rows } = await pool.query(q);
      if (rows.length === 0) return res.status(404).json({ mensaje: 'Producto no encontrado' });
      return res.json(rows[0]);
    }

    // ── 3. PRODUCTOS DE UNA ORDEN ─────────────────────────────
    if (filtro === 'productos' && orden) {
      const q = {
        text: `
          SELECT p.id_producto, p.nombre, lp.cantidad_producto, lp.precio_unitario
          FROM   lista_productos lp
          JOIN   productos p ON p.id_producto = lp.id_producto
          WHERE  lp.id_orden = $1
        `,
        values: [orden],
      };
      const { rows } = await pool.query(q);
      return res.json(rows);
    }

    // ── 4. ÓRDENES POR RUT DE CLIENTE ─────────────────────────
    if (filtro === 'ordenes' && rut) {
      const q = {
        text:   'SELECT * FROM orden WHERE rut = $1 ORDER BY fecha DESC',
        values: [rut],
      };
      const { rows } = await pool.query(q);
      return res.json(rows);
    }

    // ── 5. LISTA DE CLIENTES ──────────────────────────────────
    if (filtro === 'clientes' && !rut) {
      const q = { text: 'SELECT * FROM clientes ORDER BY nombre' };
      const { rows } = await pool.query(q);
      return res.json(rows);
    }

    // ── 6. CLIENTE POR RUT ────────────────────────────────────
    if (filtro === 'clientes' && rut) {
      const q = {
        text:   'SELECT * FROM clientes WHERE rut = $1',
        values: [rut],
      };
      const { rows } = await pool.query(q);
      if (rows.length === 0) return res.status(404).json({ mensaje: 'Cliente no encontrado' });
      return res.json(rows[0]);
    }

    // ── 7. DIRECCIONES POR RUT ────────────────────────────────
    if (filtro === 'direcciones' && rut) {
      const q = {
        text:   'SELECT * FROM direcciones WHERE rut = $1',
        values: [rut],
      };
      const { rows } = await pool.query(q);
      return res.json(rows);
    }

    // ── 8. DESPACHO POR ID DE ORDEN ───────────────────────────
    if (filtro === 'despachos' && orden) {
      const q = {
        text: `
          SELECT d.*, dir.calle, dir.ciudad
          FROM   despachos d
          JOIN   direcciones dir ON dir.id_direccion = d.id_direccion
          WHERE  d.id_orden = $1
        `,
        values: [orden],
      };
      const { rows } = await pool.query(q);
      if (rows.length === 0) return res.status(404).json({ mensaje: 'Despacho no encontrado' });
      return res.json(rows[0]);
    }

    // Si no coincidió ningún filtro conocido
    return res.status(400).json({ mensaje: 'Parámetro "filtro" no reconocido' });

  } catch (err) {
    console.error('Error en GET /api:', err.message);
    return res.status(500).json({ mensaje: 'Error interno del servidor' });
  }
});

// ============================================================
//  POST /api/orden — CREAR UNA ORDEN (con transacción)
//
//  Body JSON esperado:
//  {
//    "rut":          "12345678-9",
//    "id_direccion": 1,
//    "fecha_despacho": "2025-08-01",
//    "productos": [
//      { "id_producto": 1, "cantidad": 2 },
//      { "id_producto": 3, "cantidad": 1 }
//    ]
//  }
// ============================================================
app.post('/api/orden', async (req, res) => {
  // Extraemos los datos del body
  const { rut, id_direccion, fecha_despacho, productos } = req.body;

  // Validación básica de que llegaron todos los campos requeridos
  if (!rut || !id_direccion || !fecha_despacho || !productos || productos.length === 0) {
    return res.status(400).json({ ok: false, mensaje: 'Faltan datos requeridos' });
  }

  // ────────────────────────────────────────────────────────────
  // TRANSACCIÓN
  //   Pedimos una conexión exclusiva del pool (no una consulta
  //   suelta) porque BEGIN/COMMIT deben ir en la misma conexión.
  // ────────────────────────────────────────────────────────────
  const client = await pool.connect(); // obtenemos conexión dedicada

  try {
    // PASO 1 — Iniciamos la transacción
    await client.query('BEGIN');
    console.log('🔵 Transacción iniciada');

    // ── Calcular total de la orden ──────────────────────────
    // Primero obtenemos los precios actuales de los productos
    // solicitados para calcular el total
    let total = 0;

    // Array que usaremos después para insertar en lista_productos
    const detalles = [];

    for (const item of productos) {
      const { rows } = await client.query({
        text:   'SELECT precio, existencias FROM productos WHERE id_producto = $1',
        values: [item.id_producto],
      });

      // Si el producto no existe, lanzamos un error → ROLLBACK
      if (rows.length === 0) {
        throw new Error(`Producto con id ${item.id_producto} no existe`);
      }

      const producto = rows[0];

      // PASO 2 — Validar stock ANTES de continuar
      // Si las existencias actuales son menores que lo pedido → error
      if (producto.existencias < item.cantidad) {
        throw new Error(
          `Stock insuficiente para producto id ${item.id_producto}: ` +
          `solicitado ${item.cantidad}, disponible ${producto.existencias}`
        );
      }

      total += producto.precio * item.cantidad;

      // Guardamos el precio actual (para registrar el precio de venta)
      detalles.push({
        id_producto:     item.id_producto,
        cantidad:        item.cantidad,
        precio_unitario: producto.precio,
      });
    }

    // PASO 3 — Insertar la orden (cabecera)
    const ordenResult = await client.query({
      text:   'INSERT INTO orden (rut, total) VALUES ($1, $2) RETURNING *',
      values: [rut, total],
    });
    const nuevaOrden = ordenResult.rows[0]; // contiene el id_orden generado
    console.log(`📋 Orden ${nuevaOrden.id_orden} insertada`);

    // PASO 4 — Insertar el despacho
    await client.query({
      text:   'INSERT INTO despachos (id_orden, id_direccion, fecha_despacho) VALUES ($1, $2, $3)',
      values: [nuevaOrden.id_orden, id_direccion, fecha_despacho],
    });
    console.log(`🚚 Despacho insertado para orden ${nuevaOrden.id_orden}`);

    // PASO 5 — Insertar los productos de la orden y descontar stock
    for (const detalle of detalles) {
      // 5a. Registrar el ítem en lista_productos
      await client.query({
        text: `
          INSERT INTO lista_productos (id_orden, id_producto, cantidad_producto, precio_unitario)
          VALUES ($1, $2, $3, $4)
        `,
        values: [nuevaOrden.id_orden, detalle.id_producto, detalle.cantidad, detalle.precio_unitario],
      });

      // 5b. Descontar del stock → actualizamos la columna existencias
      await client.query({
        text:   'UPDATE productos SET existencias = existencias - $1 WHERE id_producto = $2',
        values: [detalle.cantidad, detalle.id_producto],
      });
      console.log(`📦 Stock actualizado: producto ${detalle.id_producto} - ${detalle.cantidad} unidades`);
    }

    // PASO 6 — Todo salió bien → COMMIT (guardamos todo en la BD)
    await client.query('COMMIT');
    console.log('✅ COMMIT exitoso');

    // Respondemos con 201 (Created) y los datos de la orden
    return res.status(201).json({
      ok:      true,
      mensaje: 'Orden creada correctamente',
      orden:   nuevaOrden,
    });

  } catch (err) {
    // Si algo falló (stock insuficiente u otro error) → ROLLBACK
    // Esto deshace TODOS los cambios de esta transacción
    await client.query('ROLLBACK');
    console.error('🔴 ROLLBACK ejecutado:', err.message);

    // Elegimos el código HTTP según el tipo de error:
    // 409 Conflict = falla de negocio (stock)   |   500 = error inesperado
    const esFallaDeNegocio = err.message.includes('Stock insuficiente') ||
                             err.message.includes('no existe');

    return res.status(esFallaDeNegocio ? 409 : 500).json({
      ok:      false,
      mensaje: err.message,
    });

  } finally {
    // SIEMPRE devolvemos la conexión al pool, haya o no error
    client.release();
    console.log('🔓 Conexión liberada al pool');
  }
});

// ── Iniciar el servidor ──────────────────────────────────────
app.listen(PORT, () => {
  console.log(`🚀 Servidor corriendo en http://localhost:${PORT}`);
});
