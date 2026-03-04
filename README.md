# 🛒 Tienda — Órdenes de Compra con Node.js + PostgreSQL

Proyecto de práctica: backend transaccional con `pg` y frontend en HTML vanilla.
## 📁 Estructura del proyecto

tienda/
├── backend/
│   ├── db.js          ← pool de conexiones (pg)
│   ├── server.js      ← servidor Express con todas las rutas
│   ├── schema.sql     ← tablas + datos de prueba
│   ├── package.json
│   └── .env.example   ← copia esto a ".env" y ajusta tus datos
└── frontend/
    └── index.html     ← interfaz completa (SPA en vanilla JS)
### 4 · Abrir el frontend

Abre tu navegador en **http://localhost:3000**

El servidor ya sirve el `frontend/index.html` automáticamente.

---

## 🔌 Endpoints de la API

| Método | URL | Descripción |
|--------|-----|-------------|
| GET | `/api?filtro=productos` | Todos los productos |
| GET | `/api?filtro=productos&id=1` | Producto por id |
| GET | `/api?filtro=productos&orden=1` | Productos de una orden |
| GET | `/api?filtro=ordenes&rut=12345678-9` | Órdenes por RUT |
| GET | `/api?filtro=clientes` | Todos los clientes |
| GET | `/api?filtro=clientes&rut=12345678-9` | Cliente por RUT |
| GET | `/api?filtro=direcciones&rut=12345678-9` | Direcciones por RUT |
| GET | `/api?filtro=despachos&orden=1` | Despacho de una orden |
| POST | `/api/orden` | **Crear orden (transaccional)** |

### Body del POST /api/orden

json
{
  "rut": "12345678-9",
  "id_direccion": 1,
  "fecha_despacho": "2025-08-01",
  "productos": [
    { "id_producto": 1, "cantidad": 2 },
    { "id_producto": 3, "cantidad": 1 }
  ]
}


### Respuestas

| Situación | HTTP | JSON |
|-----------|------|------|
| Orden creada ✅ | `201` | `{ ok: true, mensaje: "...", orden: {...} }` |
| Stock insuficiente ❌ | `409` | `{ ok: false, mensaje: "Stock insuficiente..." }` |
| Error inesperado 💥 | `500` | `{ ok: false, mensaje: "..." }` |

---

## 🔄 Flujo de la transacción (POST /orden)

BEGIN
  ├── Verificar stock de cada producto     → si falla: ROLLBACK + 409
  ├── INSERT INTO orden                    → obtener id_orden
  ├── INSERT INTO despachos
  ├── INSERT INTO lista_productos (loop)
  └── UPDATE productos SET existencias - N (loop)
COMMIT → 201


Si **cualquier paso** falla, el `ROLLBACK` deshace **todo**,
garantizando que nunca quede la BD en un estado inconsistente.

---

## 🧪 Datos de prueba disponibles

| RUT | Cliente |
|-----|---------|
| `12345678-9` | Ana López (2 direcciones) |
| `98765432-1` | Carlos Vera |
| `11111111-1` | María Soto |
