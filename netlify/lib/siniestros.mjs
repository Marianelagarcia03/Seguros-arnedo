// Denuncias de siniestro que llegan desde la web (/api/denuncia).
// Se guardan en el almacenamiento privado del panel para llevar cada caso:
// estado, checklist de documentación y datos de la compañía.
//
// Claves:
//   sin/<ref>                 caso completo (incluye el texto de la denuncia)
//   sinidx/<ref>              resumen para el listado
//   sinfiles/<ref>/<fileId>   fotos (bytes) con metadatos

export const ESTADOS_SINIESTRO = [
  { id: "recibido", label: "Recibido" },
  { id: "falta_doc", label: "Falta documentación" },
  { id: "denunciado", label: "Denunciado en la compañía" },
  { id: "tramite", label: "En trámite" },
  { id: "aprobado", label: "Aprobado / Pagado" },
  { id: "rechazado", label: "Rechazado" },
  { id: "cerrado", label: "Cerrado" },
];
export const CERRADOS_SINIESTRO = ["aprobado", "rechazado", "cerrado"];

// Documentación habitual por tipo. Es una guía editable: cada compañía puede
// pedir otra cosa, por eso en el panel se pueden agregar ítems.
export const CHECKLIST = {
  choque: [
    ["denuncia_firmada", "Denuncia de siniestro firmada"],
    ["carnet", "Carnet de conducir (frente y dorso)"],
    ["cedula", "Cédula del vehículo"],
    ["fotos", "Fotos de los daños"],
    ["tercero", "Datos y póliza del tercero"],
    ["presupuesto", "Presupuesto de reparación"],
  ],
  robo: [
    ["denuncia_firmada", "Denuncia de siniestro firmada"],
    ["policial", "Denuncia policial"],
    ["cedula", "Cédula del vehículo"],
    ["titulo", "Título del automotor"],
    ["llaves", "Juego de llaves"],
  ],
  incendio: [
    ["denuncia_firmada", "Denuncia de siniestro firmada"],
    ["fotos", "Fotos de los daños"],
    ["policial", "Denuncia policial o informe de bomberos"],
    ["presupuesto", "Presupuesto de reparación"],
  ],
  granizo: [
    ["fotos", "Fotos de los daños"],
    ["presupuesto", "Presupuesto de reparación"],
  ],
  cristales: [
    ["fotos", "Fotos de la rotura"],
    ["presupuesto", "Presupuesto o factura del cristal"],
  ],
  otro: [
    ["denuncia_firmada", "Denuncia de siniestro firmada"],
    ["fotos", "Fotos de los daños"],
    ["presupuesto", "Presupuesto de reparación"],
  ],
};

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const txt = (v, n) => String(v ?? "").slice(0, n);

export function checklistInicial(tipo, recibido) {
  const items = (CHECKLIST[tipo] || CHECKLIST.otro)
    .filter(([id]) => !(id === "tercero" && recibido.sinTerceros))
    .map(([id, label]) => ({ id, label, ok: !!recibido[id] }));
  if (tipo === "cristales" && recibido.policial) items.push({ id: "policial", label: "Denuncia policial (robo de rueda)", ok: true });
  return items;
}

export function indexSiniestro(s) {
  const pend = (s.checklist || []).filter((x) => !x.ok).length;
  return {
    id: s.id, ref: s.ref, tipo: s.tipo, tipoLabel: s.tipoLabel, asegurado: s.asegurado, telefono: s.telefono,
    patente: s.patente, compania: s.compania, fecha: s.fecha, createdAt: s.createdAt, estado: s.estado,
    nroSiniestro: s.nroSiniestro || "", pendientes: pend, fotos: (s.files || []).length,
  };
}

async function save(store, s) {
  await store.setJSON("sin/" + s.id, s);
  await store.setJSON("sinidx/" + s.id, indexSiniestro(s));
}

// d: datos ya validados de la denuncia + texto del correo + fotos [{ bytes, ext, type, name, grupo }]
export async function guardarSiniestro(store, d) {
  const id = txt(d.ref, 40);
  if (!/^[A-Za-z0-9_-]{8,40}$/.test(id)) throw new Error("referencia inválida");
  if (await store.getJSON("sin/" + id)) return false;
  const files = [];
  for (const [i, f] of (d.fotos || []).entries()) {
    const fid = "f" + (i + 1);
    await store.setBytes(`sinfiles/${id}/${fid}`, f.bytes, { type: f.type });
    files.push({ id: fid, name: txt(f.name, 80) + "." + f.ext, ext: f.ext, type: f.type, size: f.bytes.length, grupo: txt(f.grupo, 60) });
  }
  const now = new Date().toISOString();
  const s = {
    id, ref: id,
    tipo: txt(d.tipo, 20), tipoLabel: txt(d.tipoLabel, 80),
    asegurado: txt(d.asegurado, 120), telefono: txt(d.telefono, 40), email: txt(d.email, 120),
    compania: txt(d.compania, 60), poliza: txt(d.poliza, 40), patente: txt(d.patente, 10),
    fecha: txt(d.fecha, 10), hora: txt(d.hora, 5), direccion: txt(d.direccion, 200),
    detalle: txt(d.detalle, 40000),
    files,
    estado: "recibido",
    checklist: checklistInicial(d.tipo, d.recibido || {}),
    nroSiniestro: "", fechaDenuncia: "",
    createdAt: now, updatedAt: now,
  };
  await save(store, s);
  return true;
}

export async function actualizarSiniestro(store, s, b) {
  if (b.estado !== undefined) {
    if (!ESTADOS_SINIESTRO.some((x) => x.id === b.estado)) return { error: "Estado inválido." };
    s.estado = b.estado;
  }
  if (b.compania !== undefined) s.compania = txt(b.compania, 60).trim();
  if (b.nroSiniestro !== undefined) s.nroSiniestro = txt(b.nroSiniestro, 40).trim();
  if (b.fechaDenuncia !== undefined) {
    const f = String(b.fechaDenuncia || "");
    if (f && !ISO_DAY.test(f)) return { error: "Fecha de denuncia inválida." };
    s.fechaDenuncia = f;
  }
  if (b.checklist !== undefined) {
    if (!Array.isArray(b.checklist) || b.checklist.length > 30) return { error: "Checklist inválido." };
    const out = [];
    for (const [i, x] of b.checklist.entries()) {
      const label = txt(x && x.label, 120).trim();
      if (!label) continue;
      const id = /^[a-z0-9_]{1,30}$/.test(x.id || "") ? x.id : "extra_" + (i + 1);
      out.push({ id, label, ok: !!x.ok });
    }
    s.checklist = out;
  }
  s.updatedAt = new Date().toISOString();
  await save(store, s);
  return { siniestro: s };
}

export async function borrarSiniestro(store, id) {
  for (const k of await store.list(`sinfiles/${id}/`)) await store.del(k);
  await store.del("sinidx/" + id);
  await store.del("sin/" + id);
}
