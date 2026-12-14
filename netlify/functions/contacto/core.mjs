// Formulario de contacto (/pages/contacto.html). Reemplaza a Formspree: valida del
// lado del servidor, avisa por correo (Resend) y guarda la consulta en el panel
// privado (pestaña Consultas) para hacerle seguimiento, igual que las cotizaciones.
// También deja una copia en la planilla de registro web.

import { createHash } from "node:crypto";
import { sendWithResend, originAllowed, origenTexto } from "../cotizacion/core.mjs";
import { enviarAPlanilla, formId } from "../../lib/planilla.mjs";
import { getStore } from "../../lib/formularios/store.mjs";
import { guardarConsulta } from "../../lib/consultas.mjs";

const DEFAULT_TO = "juanmanuelarnedo@gmail.com";
const TZ = "America/Argentina/Cordoba";
const MAX_BODY = 32 * 1024;
const VOLVER = "/pages/contacto.html";

export const MOTIVOS = ["Quiero cotizar un seguro", "Consulta sobre mi póliza", "Tuve un siniestro", "Otra consulta"];

const clean = (v) => (typeof v === "string" ? v.replace(/\r\n?/g, "\n").trim() : "");
const digits = (v) => String(v ?? "").replace(/\D/g, "");
const todayAR = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());

export function validate(body) {
  const errors = {};
  const d = {
    nombre: clean(body.nombre),
    telefono: clean(body.telefono),
    email: clean(body.email),
    motivo: MOTIVOS.includes(clean(body.motivo)) ? clean(body.motivo) : "Otra consulta",
    consulta: clean(body.consulta),
  };
  if (!d.nombre) errors.nombre = "Completá este campo.";
  else if (d.nombre.length > 120) errors.nombre = "Máximo 120 caracteres.";
  if (d.telefono && (digits(d.telefono).length < 8 || d.telefono.length > 30)) errors.telefono = "Ingresá un teléfono válido, con código de área.";
  if (!d.email) errors.email = "Completá este campo.";
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email) || d.email.length > 120) errors.email = "Revisá el correo electrónico.";
  if (!d.consulta) errors.consulta = "Completá este campo.";
  else if (d.consulta.length > 4000) errors.consulta = "Máximo 4000 caracteres.";
  return { ok: Object.keys(errors).length === 0, errors, data: d };
}

export function buildText(d, ref) {
  return [
    `Nueva consulta desde la web · ${d.motivo}`,
    `Consulta ${ref}`,
    "",
    `Nombre y apellido: ${d.nombre}`,
    `Correo: ${d.email}`,
    d.telefono ? `Teléfono / WhatsApp: ${d.telefono}` : "Teléfono: no lo dejó",
    "",
    "Consulta:",
    d.consulta,
  ].join("\n");
}

// Mismo número para los reintentos de un mismo envío
export function makeRef(idem) {
  const h = createHash("sha256").update(String(idem || Math.random())).digest("hex").slice(0, 5).toUpperCase();
  return `CON-${todayAR().replace(/-/g, "")}-${h}`;
}

const json = (status, obj) =>
  new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });

// Sin JavaScript el navegador manda el formulario común: se responde volviendo a la página.
const volver = (estado) => new Response(null, { status: 303, headers: { Location: `${VOLVER}?envio=${estado}#contact-form`, "Cache-Control": "no-store" } });

async function leerCuerpo(req) {
  const raw = await req.text();
  if (raw.length > MAX_BODY) return { error: 413 };
  const tipo = String(req.headers.get("content-type") || "");
  if (tipo.includes("application/x-www-form-urlencoded")) {
    return { body: Object.fromEntries(new URLSearchParams(raw)), comun: true };
  }
  try {
    const body = JSON.parse(raw);
    return body && typeof body === "object" && !Array.isArray(body) ? { body } : { error: 400 };
  } catch {
    return { error: 400 };
  }
}

export async function handle(req, env = process.env, fetchImpl = fetch) {
  const configurado = Boolean(String(env.RESEND_API_KEY || "").trim());
  if (req.method === "GET") return json(200, { ok: true, configurado });
  if (req.method !== "POST") return json(405, { ok: false, message: "Método no permitido." });
  if (!originAllowed(req.headers.get("origin"), env)) return json(403, { ok: false, message: "Origen no permitido." });
  if (Number(req.headers.get("content-length") || 0) > MAX_BODY) return json(413, { ok: false, message: "El mensaje es demasiado largo." });

  const { body, comun, error } = await leerCuerpo(req);
  if (error === 413) return json(413, { ok: false, message: "El mensaje es demasiado largo." });
  if (error) return json(400, { ok: false, message: "No pudimos leer los datos enviados." });
  const responder = (status, obj) => (comun ? volver(obj.ok ? "ok" : "error") : json(status, obj));

  if (clean(body._gotcha) || clean(body.sitio_web)) return responder(200, { ok: true }); // trampa para bots

  const { ok, errors, data } = validate(body);
  if (!ok) return responder(422, { ok: false, message: "Revisá los campos marcados en rojo.", errors });
  if (!configurado) {
    console.error("[contacto] Falta la variable de entorno RESEND_API_KEY");
    return responder(500, { ok: false, message: "No pudimos enviar el mensaje en este momento." });
  }

  const idem = /^[A-Za-z0-9-]{8,64}$/.test(clean(body.idem)) ? clean(body.idem) : "";
  const ref = makeRef(idem || Math.random());
  const texto = buildText(data, ref);
  const origen = origenTexto(body.origen);
  const sentAt = new Intl.DateTimeFormat("es-AR", { timeZone: TZ, dateStyle: "short", timeStyle: "short" }).format(new Date());

  try {
    const id = await sendWithResend({
      to: env.CONTACTO_TO || env.COTIZACION_TO || env.DENUNCIA_TO || DEFAULT_TO,
      subject: `Contacto web | ${data.motivo} | ${data.nombre} | ${ref}`,
      text: `${texto}\n\n${origen ? origen + "\n" : ""}Enviada desde segurosarnedo.com el ${sentAt} (hora de Argentina). Respondé este correo para contestarle directo.`,
      replyTo: data.email,
      idempotencyKey: idem ? `con-${idem}` : undefined,
    }, env, fetchImpl);
    console.log(`[contacto] ${ref} enviada (${id})`);
  } catch (err) {
    console.error(`[contacto] ${ref} no enviada:`, err.message);
    return responder(502, { ok: false, message: "No pudimos enviar el mensaje en este momento." });
  }

  const extras = [];
  // Panel privado: entra como «Nueva» en Consultas.
  extras.push((async () => {
    const store = await getStore(env);
    const fuente = body.origen && typeof body.origen === "object" ? String(body.origen.fuente || "") : "";
    await guardarConsulta(store, {
      ref, tipo: "contacto", seguro: `Contacto web · ${data.motivo}`,
      nombre: data.nombre, telefono: data.telefono, email: data.email, localidad: "",
      detalle: texto, resumen: texto, origen, fuente: fuente.replace(/[^\p{L}\p{N} ._\/()#:+-]/gu, ""),
    });
  })().catch((e) => console.error(`[contacto] ${ref} no se guardó en el panel:`, e.message)));

  // Copia en la planilla de registro web (misma que cotizaciones y denuncias).
  if (formId(env)) {
    extras.push(enviarAPlanilla({
      hoja: "Contacto", ref, enviada: sentAt, tipo: `Contacto web · ${data.motivo}`,
      nombre: data.nombre, telefono: data.telefono, email: data.email, localidad: "", detalle: texto, origen,
    }, env, fetchImpl).catch((e) => console.error(`[contacto] ${ref} no se registró en la planilla:`, e.message)));
  }

  // Acuse al cliente, con la misma llave que las cotizaciones.
  if (env.COTIZACION_COPIA_CLIENTE === "si") {
    const nombre = data.nombre.split(/[ ,]/)[0];
    extras.push(sendWithResend({
      to: data.email,
      subject: `Recibimos tu consulta ${ref}`,
      text: [
        `Hola${nombre ? ", " + nombre : ""}:`,
        "",
        `Recibimos tu consulta (${ref}). Te vamos a responder de lunes a viernes, de 9 a 17.`,
        data.motivo === "Tuve un siniestro" ? "\nSi todavía no lo hiciste, podés cargar los datos del siniestro acá: https://segurosarnedo.com/pages/denuncia" : "",
        "",
        "SegurosArnedo.com · Juan Manuel Arnedo, Productor Asesor de Seguros (Matrícula SSN N° 86525)",
        "WhatsApp: +54 9 351 516-1257 · segurosarnedo.com",
      ].filter((l, i, a) => !(l === "" && a[i - 1] === "")).join("\n"),
      idempotencyKey: idem ? `con-copia-${idem}` : undefined,
    }, env, fetchImpl).catch((e) => console.error(`[contacto] ${ref} copia al cliente no enviada:`, e.message)));
  }
  await Promise.all(extras);

  return responder(200, { ok: true, ref, motivo: data.motivo });
}
