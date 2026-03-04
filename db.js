// ============================================================
// db.js — Configura y exporta el pool de conexiones a PostgreSQL
//
// ¿Qué es un pool?
//   En lugar de abrir/cerrar la conexión en cada consulta,
//   el pool mantiene varias conexiones abiertas y las reutiliza,
//   lo que es mucho más eficiente.
// ============================================================

const { Pool } = require('pg');   // importamos Pool desde la librería pg
require('dotenv').config();       // carga las variables del archivo .env

// Creamos el pool con las variables de entorno
const pool = new Pool({
  host:     process.env.DB_HOST,
  port:     process.env.DB_PORT,
  database: process.env.DB_NAME,
  user:     process.env.DB_USER,
  password: process.env.DB_PASSWORD,
});

// Prueba rápida al iniciar: intenta conectarse y muestra si funcionó
pool.connect((err, client, release) => {
  if (err) {
    console.error('❌  Error al conectar con la base de datos:', err.message);
  } else {
    console.log('✅  Conectado a PostgreSQL correctamente');
    release(); // devuelve la conexión al pool
  }
});

module.exports = pool; // exportamos el pool para usarlo en el servidor
