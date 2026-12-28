// Documentación que se adjunta a mano desde el panel (pólizas, certificados,
// presupuestos, etc.) en consultas, siniestros, respuestas y productores.
// Es privada: solo se lee con la sesión del panel. No se le avisa al cliente.
//
// Claves:
//   docs/<seccion>/<id>/<docId>      archivo (bytes)
//   docmeta/<seccion>/<id>/<docId>   { id, nombre, ext, type, size, at, por }

import { getMany } from "./formularios/store.mjs";
import { json, randomId } from "./formularios/seguridad.mjs";
import { sniffFile } from "./formularios/esquema.mjs";

// Dónde está guardado el caso de cada sección.
const SECCIONES = { consultas: "cons/", siniestros: "sin/", respuestas: "subs/", productores: "prod/sol/" };
const ID_RE = /^[A-Za-z0-9_-]{8,40}$/;
export const MAX_DOC = 4 * 1024 * 1024; // las funciones de Netlify no aceptan pedidos mucho más grandes
export const MAX_DOCS = 40;

const OFFICE = {
  docx: ["zip", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
  xlsx: ["zip", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
  doc: ["ole", "application/msword"],
  xls: ["ole", "application/vnd.ms-excel"],
};

// El tipo se decide por el contenido del archivo, no por lo que declara el navegador.
export function tipoDocumento(bytes, nombre) {
  const k = sniffFile(bytes);
  if (k) return { ext: k.ext, type: k.type };
  const ext = (String(nombre).match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase();
  const o = OFFICE[ext];
  if (!o) return null;
  const firma = o[0] === "zip" ? [0x50, 0x4b, 0x03, 0x04] : [0xd0, 0xcf, 0x11, 0xe0];
  return firma.every((x, i) => bytes[i] === x) ? { ext, type: o[1] } : null;
}

function nombreLimpio(header, ext) {
  let n = "";
  try { n = decodeURIComponent(String(header || "")); } catch {}
  n = n.replace(/\.[^.]*$/, "").replace(/[^\p{L}\p{N} ._()-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 100);
  return `${n || "documento"}.${ext}`;
}

export async function borrarDocumentos(store, seccion, id) {
  for (const base of ["docs", "docmeta"]) {
    for (const k of await store.list(`${base}/${seccion}/${id}/`)) await store.del(k);
  }
}

export async function handleDocumentos(req, store, parts, session, url) {
  const [seccion, id, docId] = parts;
  const no = (error = "No encontrado.", status = 404) => json({ ok: false, error }, status);
  if (!Object.hasOwn(SECCIONES, seccion || "") || !ID_RE.test(id || "")) return no();
  if (docId !== undefined && !ID_RE.test(docId)) return no();
  if (!(await store.getJSON(SECCIONES[seccion] + id))) return no("Ese caso ya no existe.");
  const carpeta = `${seccion}/${id}/`;

  if (!docId && req.method === "GET") {
    const metas = (await getMany(store, await store.list("docmeta/" + carpeta))).filter(Boolean);
    metas.sort((a, b) => (a.at < b.at ? 1 : -1));
    return json({ ok: true, documentos: metas });
  }

  if (!docId && req.method === "POST") {
    const pesado = "El archivo es muy pesado (máximo 4 MB).";
    if (Number(req.headers.get("content-length") || 0) > MAX_DOC) return no(pesado, 413);
    const bytes = new Uint8Array(await req.arrayBuffer());
    if (!bytes.length) return no("El archivo está vacío.", 422);
    if (bytes.length > MAX_DOC) return no(pesado, 413);
    const header = req.headers.get("x-nombre");
    let original = "";
    try { original = decodeURIComponent(header || ""); } catch {}
    const t = tipoDocumento(bytes, original);
    if (!t) return no("Solo se aceptan PDF, fotos (JPG, PNG, WEBP, HEIC), Word o Excel.", 422);
    if ((await store.list("docmeta/" + carpeta)).length >= MAX_DOCS) return no(`Este caso ya tiene el máximo de ${MAX_DOCS} documentos.`, 422);
    const doc = { id: randomId(9), nombre: nombreLimpio(header, t.ext), ext: t.ext, type: t.type, size: bytes.length, at: new Date().toISOString(), por: session.u };
    await store.setBytes("docs/" + carpeta + doc.id, bytes.buffer, { type: t.type });
    await store.setJSON("docmeta/" + carpeta + doc.id, doc);
    return json({ ok: true, documento: doc });
  }

  if (docId && (req.method === "GET" || req.method === "DELETE")) {
    const doc = await store.getJSON("docmeta/" + carpeta + docId);
    if (!doc) return no("Documento no encontrado.");
    if (req.method === "DELETE") {
      await store.del("docmeta/" + carpeta + docId);
      await store.del("docs/" + carpeta + docId);
      return json({ ok: true });
    }
    const blob = await store.getBytes("docs/" + carpeta + docId);
    if (!blob) return no("Documento no encontrado.");
    const ver = url.searchParams.get("ver") === "1" && /^(image\/(jpeg|png|webp)|application\/pdf)$/.test(doc.type);
    const ascii = doc.nombre.normalize("NFD").replace(/[^\x20-\x7e]/g, "").replace(/["\\]/g, "") || "documento." + doc.ext;
    const utf8 = encodeURIComponent(doc.nombre).replace(/[()']/g, (c) => "%" + c.charCodeAt(0).toString(16));
    return new Response(blob.data, {
      status: 200,
      headers: {
        "content-type": doc.type,
        "content-disposition": `${ver ? "inline" : "attachment"}; filename="${ascii}"; filename*=UTF-8''${utf8}`,
        "cache-control": "private, no-store",
        "x-content-type-options": "nosniff",
        "content-security-policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'",
      },
    });
  }
  return no();
}
