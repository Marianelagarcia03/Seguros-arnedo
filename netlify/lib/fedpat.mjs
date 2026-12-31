// API de Federación Patronal (https://api-sandbox.fedpat.com.ar/).
// Las credenciales viven SOLO en las variables de entorno de Netlify: este
// repositorio es público. Nunca se mandan al navegador ni se escriben en el log.
//   FEDPAT_CLIENT_ID · FEDPAT_CLIENT_SECRET · FEDPAT_USERNAME · FEDPAT_PASSWORD
//   FEDPAT_AMBIENTE (opcional): «sandbox» (por defecto) o «produccion»
import { json } from "./formularios/seguridad.mjs";

const URLS = { sandbox: "https://api-sandbox.fedpat.com.ar", produccion: "https://api.fedpat.com.ar" };
const VARS = ["FEDPAT_CLIENT_ID", "FEDPAT_CLIENT_SECRET", "FEDPAT_USERNAME", "FEDPAT_PASSWORD"];
const TIMEOUT = 8000;
const val = (env, k) => String(env[k] ?? "").trim();

export const faltantes = (env) => VARS.filter((k) => !val(env, k));
export const ambiente = (env) => (val(env, "FEDPAT_AMBIENTE").toLowerCase() === "produccion" ? "produccion" : "sandbox");

export class FedpatError extends Error {
  constructor(msg, status = 502) { super(msg); this.status = status; }
}

const TOKEN_MSG = {
  invalid_client: "Federación no reconoce el client_id o el client_secret. Revisá esas dos variables.",
  invalid_grant: "Federación no reconoce el usuario o la contraseña. Revisá esas dos variables.",
  unauthorized_client: "El cliente API no está habilitado para este tipo de acceso. Hay que pedírselo a Federación.",
};

async function pedir(fetchImpl, url, opts) {
  try {
    return await fetchImpl(url, { ...opts, redirect: "error", signal: AbortSignal.timeout(TIMEOUT) });
  } catch {
    throw new FedpatError("No se pudo conectar con Federación Patronal. Probá de nuevo en unos minutos.", 504);
  }
}

let cache = null; // token en memoria, mientras viva la función
export const olvidarToken = () => { cache = null; };

export async function token(env, fetchImpl = fetch) {
  const base = URLS[ambiente(env)];
  const quien = [base, ...VARS.map((k) => val(env, k))].join("\n");
  if (cache && cache.quien === quien && cache.exp > Date.now()) return cache.token;
  const basic = Buffer.from(`${val(env, "FEDPAT_CLIENT_ID")}:${val(env, "FEDPAT_CLIENT_SECRET")}`).toString("base64");
  const r = await pedir(fetchImpl, base + "/oauth/token", {
    method: "POST",
    headers: { authorization: "Basic " + basic, "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
    body: new URLSearchParams({ grant_type: "password", username: val(env, "FEDPAT_USERNAME"), password: val(env, "FEDPAT_PASSWORD") }).toString(),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new FedpatError(TOKEN_MSG[j.error] || `Federación rechazó el ingreso (código ${r.status}).`);
  const seg = Number(j.expires_in) || 0;
  cache = { quien, token: j.access_token, exp: Date.now() + Math.max(0, seg - 60) * 1000 };
  return j.access_token;
}

export async function consultar(env, path, fetchImpl = fetch) {
  const base = URLS[ambiente(env)];
  const ir = async () => pedir(fetchImpl, base + path, { headers: { authorization: "Bearer " + (await token(env, fetchImpl)), accept: "application/json" } });
  let r = await ir();
  if (r.status === 401) { olvidarToken(); r = await ir(); } // token vencido: se pide otro una sola vez
  if (r.status === 403) throw new FedpatError("Las credenciales funcionan, pero Federación no habilitó este servicio.", 403);
  if (!r.ok) throw new FedpatError(`Federación respondió con un error (código ${r.status}).`);
  const j = await r.json().catch(() => null);
  if (j === null) throw new FedpatError("Federación mandó una respuesta que no se pudo leer.");
  return j;
}

// Rutas del panel (la sesión ya fue comprobada en api-panel.mjs). Solo lectura.
//   GET /api/admin/fedpat                              → prueba de conexión y productos habilitados
//   GET /api/admin/fedpat/producto/<ramo>/<producto>   → planes, vigencias y coberturas
export async function handleFedpat(req, env, parts, fetchImpl = fetch) {
  if (req.method !== "GET") return json({ ok: false, error: "Método no permitido." }, 405);
  const faltan = faltantes(env);
  if (faltan.length) return json({ ok: true, conectado: false, faltan, ambiente: ambiente(env) });
  const probar = async (path) => {
    try { return { datos: await consultar(env, path, fetchImpl) }; } catch (e) {
      if (!(e instanceof FedpatError)) throw e;
      return { error: e.message };
    }
  };
  if (!parts.length) {
    try { await token(env, fetchImpl); } catch (e) {
      if (!(e instanceof FedpatError)) throw e;
      return json({ ok: true, conectado: false, faltan: [], ambiente: ambiente(env), error: e.message });
    }
    const [cotizar, emitir] = await Promise.all([probar("/productos/habilitados/cotizar"), probar("/productos/habilitados/emitir")]);
    return json({ ok: true, conectado: true, faltan: [], ambiente: ambiente(env), cotizar, emitir });
  }
  if (parts[0] === "producto" && parts.length === 3 && /^\d{1,4}$/.test(parts[1]) && /^[A-Za-z0-9_-]{1,20}$/.test(parts[2])) {
    const p = `/productos/${parts[1]}/${parts[2]}/`;
    const [planes, vigencias, coberturas] = await Promise.all(["planes", "vigencias", "coberturas"].map((x) => probar(p + x)));
    return json({ ok: true, planes, vigencias, coberturas });
  }
  return json({ ok: false, error: "No encontrado." }, 404);
}
