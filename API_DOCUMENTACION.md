# 📡 API IoT — Documentación de Integración

API pública para consultar datos de sensores y vehículos (tracking) mediante **API Keys**.

> Los nombres de sensores, entidades y datos de ejemplo en este documento son ficticios.

## 1. Arquitectura

| Servicio | URL base | Uso |
|----------|----------|-----|
| **Gestión** (crear/revocar keys) | `https://<host>/` (puerto auth) | Autenticado con JWT (`x-token`) |
| **Datos** (consultar sensores) | `https://<host>/` (puerto data) | Autenticado con API Key (`x-api-key`) |

> En producción ambas URL deben servirse por **HTTPS**. Los puertos y hosts exactos los proporciona tu integrador.

## 2. Conceptos clave

- **API Key**: token `sk_` + 64 caracteres hex. Se envía en el header `x-api-key` en **cada** petición.
- **Scope dinámico**: los permisos de una key **no se congelan al crearla**. El backend lee en cada request el rol y las sedes/áreas del usuario dueño. Si un administrador cambia permisos en la plataforma, la key refleja el cambio **inmediatamente**.
- **Contrato de respuesta**: los endpoints responden `{ success: boolean, ... }`. Errores: `{ success: false, msg: "..." }`.
- **Colección por sensor**: cada sensor/vehículo guarda sus datos en una colección con su nombre (`modulo_id` o placa).

## 3. Generación de API Keys (requiere sesión JWT)

Todas las rutas de gestión usan el header `x-token` (el token de la plataforma).

### 3.1 Crear API Key — `POST /user/apikey`

| Campo | Tipo | Requisito |
|-------|------|-----------|
| `name` | string | Nombre descriptivo, ej: `"Integración ERP"` |
| `expires_at` | string (ISO) | Fecha futura obligatoria, ej: `"2027-12-31T23:59:59.000Z"` |

**Respuesta 201 (la key se muestra UNA única vez):**

```json
{
  "ok": true,
  "message": "API key creada. Guárdala ahora: no se volverá a mostrar.",
  "apikey": {
    "id": "64abc1234567890def123456",
    "name": "Integración ERP",
    "prefix": "sk_8f3a9c1b2d",
    "expires_at": "2027-12-31T23:59:59.000Z",
    "createdAt": "2026-08-01T10:00:00.000Z"
  },
  "key": "sk_8f3a9c1b2d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a"
}
```

> ⚠️ **Si se pierde, no se puede recuperar.** Solo se guarda su hash; revócala y crea otra.

**Errores:**

| HTTP | `message` |
|------|-----------|
| 400 | `El campo 'name' es requerido` |
| 400 | `El campo 'expires_at' es obligatorio (toda API key debe tener vencimiento)` |
| 400 | `La fecha de expiración debe ser futura` |
| 401 | `No hay token` (sin JWT) |

### 3.2 Listar mis keys — `GET /user/apikeys`

Devuelve las keys del usuario autenticado. Nunca expone el hash ni la key completa, solo el `prefix`.

```json
{
  "ok": true,
  "count": 1,
  "apikeys": [
    {
      "_id": "64abc1234567890def123456",
      "name": "Integración ERP",
      "prefix": "sk_8f3a9c1b2d",
      "expires_at": "2027-12-31T23:59:59.000Z",
      "last_used_at": null,
      "is_active": true,
      "createdAt": "2026-08-01T10:00:00.000Z"
    }
  ]
}
```

### 3.3 Revocar API Key — `DELETE /user/apikey/:id`

- Solo el dueño puede revocar (otro usuario recibe `403`).
- La revocación es inmediata: cualquier request posterior recibe `401 API key inválida o revocada`.

## 4. Permisos por rol

| Rol del usuario dueño | Sensores accesibles |
|-----------------------|---------------------|
| `superAdmin` | Todos los sensores de todas las entidades |
| `entidadAdmin` | Todos los sensores de su entidad |
| `sedeAdmin` | Sensores de sus sedes asignadas (todas las áreas) |
| `user` | Solo sensores de las áreas asignadas dentro de sus sedes |

> Ejemplo: un `user` con acceso a 1 área verá únicamente los sensores de esa área; un `superAdmin` verá todos.

## 5. Endpoints de consulta de datos (requieren `x-api-key`)

Base: `https://<host>/api/v1`

| Método | Endpoint | Descripción |
|--------|----------|-------------|
| GET | `/data/sensors/allowed` | Lista los sensores que la key puede consultar |
| GET | `/data/sensor/:id_sensor/time/:init/:end` | Datos de un sensor en un rango de fechas |
| GET | `/data/sensors/:sensor_ids/time/:init/:end` | Múltiples sensores (IDs separados por coma) |
| GET | `/data/sensor/:id_sensor/last` | Último dato registrado |
| GET | `/data/sensor/:id_sensor/length/:n` | Últimos N registros (1 a 1000) |
| GET | `/data/sensor/:id_sensor/historico/:h` | Histórico predefinido |

**Históricos** (`h`): `0` = últimos 30 registros · `1` = últimas 23 horas · `3` = últimos 30 días.

> **Tracking**: los vehículos usan la **placa** como `id_sensor` (ej: `/data/sensor/ABC-123/last`).

### 5.1 Descubrimiento — `GET /data/sensors/allowed`

Siempre el primer paso: indica exactamente qué puedes consultar.

```json
{
  "success": true,
  "count": 2,
  "sensors": [
    {
      "modulo_id": "SENSOR_TEMP_001",
      "entidad_name": "MI_ENTIDAD",
      "sede_name": "MI_SEDE",
      "area_name": "MI_AREA",
      "ubicacion": "UBICACIÓN DE EJEMPLO",
      "tipo": "temp"
    }
  ]
}
```

### 5.2 Rango de fechas — `GET /data/sensor/:id_sensor/time/:init/:end`

```bash
curl "https://<host>/api/v1/data/sensor/SENSOR_TEMP_001/time/2027-01-01T00:00:00.000Z/2027-01-31T23:59:59.000Z" \
  -H "x-api-key: sk_TU_API_KEY"
```

```json
{
  "success": true,
  "sensor": "SENSOR_TEMP_001",
  "init": "2027-01-01T00:00:00.000Z",
  "end": "2027-01-31T23:59:59.000Z",
  "count": 25,
  "data": [
    {
      "_id": "64abc...",
      "temp": 19.56,
      "createAt": "2027-01-31T11:15:36.561Z"
    }
  ],
  "config": []
}
```

- Datos ordenados del más reciente al más antiguo.
- Campos variables según el sensor: `temp` (temperatura), `value1`-`value4` (ambiente), `lat`/`lng`/`speed`/`altitude`/`heading` (tracking). La fecha siempre es `createAt`.
- `count: 0` con `data: []` **no es un error**: solo significa que no hay datos en ese rango.

### 5.3 Múltiples sensores — `GET /data/sensors/:sensor_ids/time/:init/:end`

Política: se responden los permitidos y los no permitidos se reportan en `denied` (no rompe la consulta).

```json
{
  "success": true,
  "init": "2027-01-01T00:00:00.000Z",
  "end": "2027-01-31T23:59:59.000Z",
  "results": {
    "SENSOR_TEMP_001": { "count": 25, "data": [...], "config": [] }
  },
  "denied": ["SENSOR_SIN_ACCESO", "SENSOR_INEXISTENTE"]
}
```

### 5.4 Último dato y últimos N

```bash
curl "https://<host>/api/v1/data/sensor/SENSOR_TEMP_001/last" -H "x-api-key: sk_TU_API_KEY"
curl "https://<host>/api/v1/data/sensor/SENSOR_TEMP_001/length/100" -H "x-api-key: sk_TU_API_KEY"
```

Ejemplo de documento de tracking (vehículo con placa `ABC-123`):

```json
{
  "_id": "64abc...",
  "lat": 1.20429,
  "lng": -77.28497,
  "speed": 53.1,
  "altitude": 2537.6,
  "heading": 22.6,
  "createAt": "2027-01-31T15:45:37.412Z"
}
```

## 6. Rate limiting

- **Límite: 100 peticiones por minuto por key.**
- Respuesta `429`: `{ "success": false, "msg": "Demasiadas peticiones..." }`.
- Headers estándar: `RateLimit-Limit`, `RateLimit-Remaining` — úsalos para autogestionarte.
- **Consejo**: usa el multi-sensor para traer varios sensores en una sola petición y no gastar el límite.

## 7. Códigos de error

| HTTP | Causa |
|------|-------|
| 400 | Parámetros inválidos (fechas mal formadas, `length` fuera de 1-1000, `historico` no permitido) |
| 401 | Sin key, key falsa, expirada o revocada |
| 403 | Key válida pero el sensor no está en tu scope |
| 429 | Límite de peticiones excedido |

## 8. Ejemplos de integración

### JavaScript (fetch)

```javascript
const API = 'https://<host>/api/v1';
const KEY = 'sk_TU_API_KEY';

async function consultar(sensor, init, end) {
  const resp = await fetch(`${API}/data/sensor/${sensor}/time/${init}/${end}`, {
    headers: { 'x-api-key': KEY }
  });
  if (resp.status === 429) {
    await new Promise(r => setTimeout(r, 60000));
    return consultar(sensor, init, end);
  }
  const json = await resp.json();
  if (!json.success) throw new Error(json.msg);
  return json;
}
```

### Python (requests)

```python
import requests

API = 'https://<host>/api/v1'
HEADERS = {'x-api-key': 'sk_TU_API_KEY'}

sensores = requests.get(f'{API}/data/sensors/allowed', headers=HEADERS).json()
ids = [s['modulo_id'] for s in sensores['sensors']]

resp = requests.get(
    f"{API}/data/sensors/{','.join(ids)}/time/2027-01-01T00:00:00.000Z/2027-01-31T23:59:59.000Z",
    headers=HEADERS
).json()

for sensor_id, resultado in resp['results'].items():
    print(sensor_id, '→', resultado['count'], 'registros')
print('Sin acceso:', resp['denied'])
```

## 9. Buenas prácticas

1. **HTTPS obligatorio en producción** — la key viaja en el header; sin TLS cualquiera puede leerla.
2. **Nunca incrustes la key en código cliente** ni en repositorios públicos.
3. **Una key por integración** ("Power BI", "ERP", "Reportes") — facilita revocar solo la afectada.
4. **Rota las keys**: crea la nueva antes de revocar la anterior (sin downtime).
5. **Consulta `/data/sensors/allowed`** periódicamente — siempre te dice el scope actual.
6. **Fechas en ISO 8601**; los datos se almacenan con hora de Colombia (GMT-5).
7. **Maneja el 429** con reintentos y respeta `RateLimit-Remaining`.
