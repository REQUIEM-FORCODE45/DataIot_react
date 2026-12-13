import type { ReactNode } from "react";

function SectionTitle({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <h2 id={id} className="mt-10 mb-3 text-lg font-semibold text-[#1e293b]">
      {children}
    </h2>
  );
}

function SubTitle({ children }: { children: ReactNode }) {
  return (
    <h3 className="mt-6 mb-2 text-base font-semibold text-[#334155]">{children}</h3>
  );
}

function Table({ headers, rows }: { headers: string[]; rows: ReactNode[][] }) {
  return (
    <div className="my-3 overflow-x-auto rounded-[10px] border border-black/10">
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-[#00554f] text-white">
            {headers.map((h, i) => (
              <th key={i} className="px-4 py-2.5 text-left font-semibold whitespace-nowrap">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className={i % 2 ? "bg-slate-50" : "bg-white"}>
              {row.map((cell, j) => (
                <td key={j} className="px-4 py-2.5 align-top text-[#334155]">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CodeBlock({ code }: { code: string }) {
  return (
    <pre className="my-3 overflow-x-auto rounded-[10px] bg-[#0f172a] p-4 text-[13px] leading-relaxed text-slate-100">
      <code>{code}</code>
    </pre>
  );
}

function InlineCode({ children }: { children: ReactNode }) {
  return (
    <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[13px] text-[#00554f]">
      {children}
    </code>
  );
}

function Note({ children }: { children: ReactNode }) {
  return (
    <div className="my-3 rounded-[10px] border-l-4 border-amber-400 bg-amber-50 px-4 py-3 text-sm text-amber-800">
      {children}
    </div>
  );
}

function Tip({ children }: { children: ReactNode }) {
  return (
    <div className="my-3 rounded-[10px] border-l-4 border-[#00554f] bg-teal-50 px-4 py-3 text-sm text-teal-900">
      {children}
    </div>
  );
}

export const ApiDocumentation = () => {
  return (
    <div className="text-sm text-[#475569]">
      <div className="mb-6">
        <p className="text-xs uppercase tracking-[0.3em] text-[#64748b]">Integraciones</p>
        <h1 className="mt-1 text-xl font-semibold text-[#1e293b]">
          📡 API IoT — Documentación de Integración
        </h1>
        <p className="mt-2">
          API pública para consultar datos de sensores y vehículos (tracking) mediante{" "}
          <strong>API Keys</strong>.
        </p>
        <p className="mt-2 text-xs text-[#94a3b8]">
          Los nombres de sensores, entidades y datos de ejemplo en este documento son ficticios.
        </p>
      </div>

      <SectionTitle id="arquitectura">1. Arquitectura</SectionTitle>
      <Table
        headers={["Servicio", "URL base", "Uso"]}
        rows={[
          [
            <strong key="a">Gestión</strong>,
            <InlineCode key="b">https://&lt;host&gt;/</InlineCode>,
            <span key="c">Autenticado con JWT (<InlineCode>x-token</InlineCode>)</span>,
          ],
          [
            <strong key="d">Datos</strong>,
            <InlineCode key="e">https://&lt;host&gt;/</InlineCode>,
            <span key="f">Autenticado con API Key (<InlineCode>x-api-key</InlineCode>)</span>,
          ],
        ]}
      />
      <Tip>
        En producción ambas URL deben servirse por <strong>HTTPS</strong>. Los puertos y hosts
        exactos los proporciona tu integrador.
      </Tip>

      <SectionTitle id="conceptos">2. Conceptos clave</SectionTitle>
      <ul className="my-3 list-disc space-y-2 pl-5">
        <li>
          <strong>API Key</strong>: token <InlineCode>sk_</InlineCode> + 64 caracteres hex. Se envía
          en el header <InlineCode>x-api-key</InlineCode> en <strong>cada</strong> petición.
        </li>
        <li>
          <strong>Scope dinámico</strong>: los permisos de una key{" "}
          <strong>no se congelan al crearla</strong>. El backend lee en cada request el rol y las
          sedes/áreas del usuario dueño. Si un administrador cambia permisos en la plataforma, la
          key refleja el cambio <strong>inmediatamente</strong>.
        </li>
        <li>
          <strong>Contrato de respuesta</strong>: los endpoints responden{" "}
          <InlineCode>{"{ success: boolean, ... }"}</InlineCode>. Errores:{" "}
          <InlineCode>{"{ success: false, msg: \"...\" }"}</InlineCode>.
        </li>
        <li>
          <strong>Colección por sensor</strong>: cada sensor/vehículo guarda sus datos en una
          colección con su nombre (<InlineCode>modulo_id</InlineCode> o placa).
        </li>
      </ul>

      <SectionTitle id="generacion">3. Generación de API Keys (requiere sesión JWT)</SectionTitle>
      <p className="my-2">
        Todas las rutas de gestión usan el header <InlineCode>x-token</InlineCode> (el token de la
        plataforma).
      </p>

      <SubTitle>3.1 Crear API Key — POST /user/apikey</SubTitle>
      <Table
        headers={["Campo", "Tipo", "Requisito"]}
        rows={[
          [
            <InlineCode key="n">name</InlineCode>,
            <span key="t">string</span>,
            <span key="r">
              Nombre descriptivo, ej: <InlineCode>"Integración ERP"</InlineCode>
            </span>,
          ],
          [
            <InlineCode key="n2">expires_at</InlineCode>,
            <span key="t2">string (ISO)</span>,
            <span key="r2">
              Fecha futura obligatoria, ej: <InlineCode>"2027-12-31T23:59:59.000Z"</InlineCode>
            </span>,
          ],
        ]}
      />
      <p className="my-2">
        <strong>Respuesta 201 (la key se muestra UNA única vez):</strong>
      </p>
      <CodeBlock
        code={`{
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
}`}
      />
      <Note>
        ⚠️ <strong>Si se pierde, no se puede recuperar.</strong> Solo se guarda su hash; revócala y
        crea otra.
      </Note>
      <p className="my-2">Errores:</p>
      <Table
        headers={["HTTP", "message"]}
        rows={[
          [<InlineCode key="e1">400</InlineCode>, <span key="m1">El campo 'name' es requerido</span>],
          [
            <InlineCode key="e2">400</InlineCode>,
            <span key="m2">
              El campo 'expires_at' es obligatorio (toda API key debe tener vencimiento)
            </span>,
          ],
          [
            <InlineCode key="e3">400</InlineCode>,
            <span key="m3">La fecha de expiración debe ser futura</span>,
          ],
          [<InlineCode key="e4">401</InlineCode>, <span key="m4">No hay token (sin JWT)</span>],
        ]}
      />

      <SubTitle>3.2 Listar mis keys — GET /user/apikeys</SubTitle>
      <p className="my-2">
        Devuelve las keys del usuario autenticado. Nunca expone el hash ni la key completa, solo el{" "}
        <InlineCode>prefix</InlineCode>.
      </p>
      <CodeBlock
        code={`{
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
}`}
      />

      <SubTitle>3.3 Revocar API Key — DELETE /user/apikey/:id</SubTitle>
      <ul className="my-3 list-disc space-y-2 pl-5">
        <li>Solo el dueño puede revocar (otro usuario recibe <InlineCode>403</InlineCode>).</li>
        <li>
          La revocación es inmediata: cualquier request posterior recibe{" "}
          <InlineCode>401 API key inválida o revocada</InlineCode>.
        </li>
      </ul>

      <SectionTitle id="permisos">4. Permisos por rol</SectionTitle>
      <Table
        headers={["Rol del usuario dueño", "Sensores accesibles"]}
        rows={[
          [<InlineCode key="a">superAdmin</InlineCode>, "Todos los sensores de todas las entidades"],
          [
            <InlineCode key="b">entidadAdmin</InlineCode>,
            "Todos los sensores de su entidad",
          ],
          [
            <InlineCode key="c">sedeAdmin</InlineCode>,
            "Sensores de sus sedes asignadas (todas las áreas)",
          ],
          [
            <InlineCode key="d">user</InlineCode>,
            "Solo sensores de las áreas asignadas dentro de sus sedes",
          ],
        ]}
      />
      <Tip>
        Ejemplo: un <InlineCode>user</InlineCode> con acceso a 1 área verá únicamente los sensores
        de esa área; un <InlineCode>superAdmin</InlineCode> verá todos.
      </Tip>

      <SectionTitle id="endpoints">5. Endpoints de consulta de datos (requieren x-api-key)</SectionTitle>
      <p className="my-2">
        Base: <InlineCode>https://&lt;host&gt;/api/v1</InlineCode>
      </p>
      <Table
        headers={["Método", "Endpoint", "Descripción"]}
        rows={[
          [
            <span key="m" className="font-semibold text-emerald-700">GET</span>,
            <InlineCode key="e">/data/sensors/allowed</InlineCode>,
            "Lista los sensores que la key puede consultar",
          ],
          [
            <span key="m2" className="font-semibold text-emerald-700">GET</span>,
            <InlineCode key="e2">/data/sensor/:id_sensor/time/:init/:end</InlineCode>,
            "Datos de un sensor en un rango de fechas",
          ],
          [
            <span key="m3" className="font-semibold text-emerald-700">GET</span>,
            <InlineCode key="e3">/data/sensors/:sensor_ids/time/:init/:end</InlineCode>,
            "Múltiples sensores (IDs separados por coma)",
          ],
          [
            <span key="m4" className="font-semibold text-emerald-700">GET</span>,
            <InlineCode key="e4">/data/sensor/:id_sensor/last</InlineCode>,
            "Último dato registrado",
          ],
          [
            <span key="m5" className="font-semibold text-emerald-700">GET</span>,
            <InlineCode key="e5">/data/sensor/:id_sensor/length/:n</InlineCode>,
            "Últimos N registros (1 a 1000)",
          ],
          [
            <span key="m6" className="font-semibold text-emerald-700">GET</span>,
            <InlineCode key="e6">/data/sensor/:id_sensor/historico/:h</InlineCode>,
            "Histórico predefinido",
          ],
        ]}
      />
      <p className="my-2">
        <strong>Históricos</strong> (<InlineCode>h</InlineCode>): <InlineCode>0</InlineCode> =
        últimos 30 registros · <InlineCode>1</InlineCode> = últimas 23 horas ·{" "}
        <InlineCode>3</InlineCode> = últimos 30 días.
      </p>
      <Tip>
        <strong>Tracking</strong>: los vehículos usan la <strong>placa</strong> como{" "}
        <InlineCode>id_sensor</InlineCode> (ej: <InlineCode>/data/sensor/ABC-123/last</InlineCode>).
      </Tip>

      <SubTitle>5.1 Descubrimiento — GET /data/sensors/allowed</SubTitle>
      <p className="my-2">Siempre el primer paso: indica exactamente qué puedes consultar.</p>
      <CodeBlock
        code={`{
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
}`}
      />

      <SubTitle>5.2 Rango de fechas — GET /data/sensor/:id_sensor/time/:init/:end</SubTitle>
      <CodeBlock
        code={`curl "https://<host>/api/v1/data/sensor/SENSOR_TEMP_001/time/2027-01-01T00:00:00.000Z/2027-01-31T23:59:59.000Z" \\
  -H "x-api-key: sk_TU_API_KEY"`}
      />
      <CodeBlock
        code={`{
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
}`}
      />
      <ul className="my-3 list-disc space-y-2 pl-5">
        <li>Datos ordenados del más reciente al más antiguo.</li>
        <li>
          Campos variables según el sensor: <InlineCode>temp</InlineCode> (temperatura),{" "}
          <InlineCode>value1</InlineCode>-<InlineCode>value4</InlineCode> (ambiente),{" "}
          <InlineCode>lat</InlineCode>/<InlineCode>lng</InlineCode>/<InlineCode>speed</InlineCode>/
          <InlineCode>altitude</InlineCode>/<InlineCode>heading</InlineCode> (tracking). La fecha
          siempre es <InlineCode>createAt</InlineCode>.
        </li>
        <li>
          <InlineCode>count: 0</InlineCode> con <InlineCode>data: []</InlineCode>{" "}
          <strong>no es un error</strong>: solo significa que no hay datos en ese rango.
        </li>
      </ul>

      <SubTitle>5.3 Múltiples sensores — GET /data/sensors/:sensor_ids/time/:init/:end</SubTitle>
      <p className="my-2">
        Política: se responden los permitidos y los no permitidos se reportan en{" "}
        <InlineCode>denied</InlineCode> (no rompe la consulta).
      </p>
      <CodeBlock
        code={`{
  "success": true,
  "init": "2027-01-01T00:00:00.000Z",
  "end": "2027-01-31T23:59:59.000Z",
  "results": {
    "SENSOR_TEMP_001": { "count": 25, "data": [...], "config": [] }
  },
  "denied": ["SENSOR_SIN_ACCESO", "SENSOR_INEXISTENTE"]
}`}
      />

      <SubTitle>5.4 Último dato y últimos N</SubTitle>
      <CodeBlock
        code={`curl "https://<host>/api/v1/data/sensor/SENSOR_TEMP_001/last" -H "x-api-key: sk_TU_API_KEY"
curl "https://<host>/api/v1/data/sensor/SENSOR_TEMP_001/length/100" -H "x-api-key: sk_TU_API_KEY"`}
      />
      <p className="my-2">Ejemplo de documento de tracking (vehículo con placa <InlineCode>ABC-123</InlineCode>):</p>
      <CodeBlock
        code={`{
  "_id": "64abc...",
  "lat": 1.20429,
  "lng": -77.28497,
  "speed": 53.1,
  "altitude": 2537.6,
  "heading": 22.6,
  "createAt": "2027-01-31T15:45:37.412Z"
}`}
      />

      <SectionTitle id="rate-limiting">6. Rate limiting</SectionTitle>
      <ul className="my-3 list-disc space-y-2 pl-5">
        <li>
          <strong>Límite: 100 peticiones por minuto por key.</strong>
        </li>
        <li>
          Respuesta <InlineCode>429</InlineCode>:{" "}
          <InlineCode>{"{ \"success\": false, \"msg\": \"Demasiadas peticiones...\" }"}</InlineCode>
          .
        </li>
        <li>
          Headers estándar: <InlineCode>RateLimit-Limit</InlineCode>,{" "}
          <InlineCode>RateLimit-Remaining</InlineCode> — úsalos para autogestionarte.
        </li>
        <li>
          <strong>Consejo</strong>: usa el multi-sensor para traer varios sensores en una sola
          petición y no gastar el límite.
        </li>
      </ul>

      <SectionTitle id="errores">7. Códigos de error</SectionTitle>
      <Table
        headers={["HTTP", "Causa"]}
        rows={[
          [
            <InlineCode key="e1">400</InlineCode>,
            <span key="m1">
              Parámetros inválidos (fechas mal formadas, <InlineCode>length</InlineCode> fuera de
              1-1000, <InlineCode>historico</InlineCode> no permitido)
            </span>,
          ],
          [
            <InlineCode key="e2">401</InlineCode>,
            <span key="m2">Sin key, key falsa, expirada o revocada</span>,
          ],
          [
            <InlineCode key="e3">403</InlineCode>,
            <span key="m3">Key válida pero el sensor no está en tu scope</span>,
          ],
          [<InlineCode key="e4">429</InlineCode>, <span key="m4">Límite de peticiones excedido</span>],
        ]}
      />

      <SectionTitle id="ejemplos">8. Ejemplos de integración</SectionTitle>

      <SubTitle>JavaScript (fetch)</SubTitle>
      <CodeBlock
        code={`const API = 'https://<host>/api/v1';
const KEY = 'sk_TU_API_KEY';

async function consultar(sensor, init, end) {
  const resp = await fetch(\`\${API}/data/sensor/\${sensor}/time/\${init}/\${end}\`, {
    headers: { 'x-api-key': KEY }
  });
  if (resp.status === 429) {
    await new Promise(r => setTimeout(r, 60000));
    return consultar(sensor, init, end);
  }
  const json = await resp.json();
  if (!json.success) throw new Error(json.msg);
  return json;
}`}
      />

      <SubTitle>Python (requests)</SubTitle>
      <CodeBlock
        code={`import requests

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
print('Sin acceso:', resp['denied'])`}
      />

      <SectionTitle id="buenas-practicas">9. Buenas prácticas</SectionTitle>
      <ol className="my-3 list-decimal space-y-2 pl-5">
        <li>
          <strong>HTTPS obligatorio en producción</strong> — la key viaja en el header; sin TLS
          cualquiera puede leerla.
        </li>
        <li>
          <strong>Nunca incrustes la key en código cliente</strong> ni en repositorios públicos.
        </li>
        <li>
          <strong>Una key por integración</strong> ("Power BI", "ERP", "Reportes") — facilita
          revocar solo la afectada.
        </li>
        <li>
          <strong>Rota las keys</strong>: crea la nueva antes de revocar la anterior (sin downtime).
        </li>
        <li>
          <strong>Consulta <InlineCode>/data/sensors/allowed</InlineCode> periódicamente</strong> —
          siempre te dice el scope actual.
        </li>
        <li>
          <strong>Fechas en ISO 8601</strong>; los datos se almacenan con hora de Colombia (GMT-5).
        </li>
        <li>
          <strong>Maneja el 429</strong> con reintentos y respeta{" "}
          <InlineCode>RateLimit-Remaining</InlineCode>.
        </li>
      </ol>
    </div>
  );
};
