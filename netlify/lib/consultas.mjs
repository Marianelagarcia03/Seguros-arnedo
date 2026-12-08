// Consultas de cotización que llegan desde la web (/api/cotizacion).
// Se guardan en el mismo almacenamiento privado del panel para hacerles
// seguimiento: estado, próxima fecha de contacto y nota interna.
//
// Claves:
//   cons/<ref>      consulta completa (incluye el detalle con DNI y domicilio)
//   considx/<ref>   resumen para el listado (sin datos sensibles)

export const ESTADOS_CONSULTA = [
  { id: "nueva", label: "Nueva" },
  { id: "contactado", label: "Contactado" },
  { id: "cotizada", label: "Cotización enviada" },
  { id: "ganada", label: "Ganada" },
  { id: "perdida", label: "Perdida" },
];
export const CERRADOS = ["ganada", "perdida"];

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const txt = (v, n) => String(v ?? "").slice(0, n);

export function indexConsulta(c) {
  return {
    id: c.id, ref: c.ref, tipo: c.tipo, seguro: c.seguro, nombre: c.nombre, telefono: c.telefono,
    localidad: c.localidad, fuente: c.fuente, createdAt: c.createdAt, estado: c.estado,
    seguimiento: c.seguimiento || "", nota: c.nota ? c.nota.slice(0, 140) : "", updatedAt: c.updatedAt,
  };
}

async function save(store, c) {
  await store.setJSON("cons/" + c.id, c);
  await store.setJSON("considx/" + c.id, indexConsulta(c));
}

// Guarda una consulta nueva. Si ya existe (reintento del mismo envío), no la pisa.
export async function guardarConsulta(store, d) {
  const id = txt(d.ref, 40);
  if (!/^[A-Za-z0-9_-]{8,40}$/.test(id)) throw new Error("referencia inválida");
  if (await store.getJSON("cons/" + id)) return false;
  const now = new Date().toISOString();
  const c = {
    id, ref: id,
    tipo: txt(d.tipo, 20),
    seguro: txt(d.seguro, 80),
    nombre: txt(d.nombre, 120),
    telefono: txt(d.telefono, 40),
    email: txt(d.email, 120),
    localidad: txt(d.localidad, 120),
    detalle: txt(d.detalle, 20000),
    resumen: txt(d.resumen, 20000),
    origen: txt(d.origen, 400),
    fuente: txt(d.fuente, 60),
    createdAt: now, updatedAt: now,
    estado: "nueva", seguimiento: "", nota: "",
    log: [{ at: now, accion: "Consulta recibida desde la web" }],
  };
  await save(store, c);
  return true;
}

export async function actualizarConsulta(store, c, b) {
  const now = new Date().toISOString();
  if (b.estado !== undefined) {
    const e = ESTADOS_CONSULTA.find((x) => x.id === b.estado);
    if (!e) return { error: "Estado inválido." };
    if (b.estado !== c.estado) c.log.push({ at: now, accion: "Estado: " + e.label });
    c.estado = b.estado;
  }
  if (b.seguimiento !== undefined) {
    const s = String(b.seguimiento || "");
    if (s && !ISO_DAY.test(s)) return { error: "Fecha de seguimiento inválida." };
    if (s !== (c.seguimiento || "")) c.log.push({ at: now, accion: s ? "Seguimiento: " + s.split("-").reverse().join("/") : "Sin fecha de seguimiento" });
    c.seguimiento = s;
  }
  if (b.nota !== undefined) c.nota = txt(b.nota, 2000);
  if (b.accion === "whatsapp") c.log.push({ at: now, accion: "Se abrió WhatsApp para responder" });
  c.updatedAt = now;
  await save(store, c);
  return { consulta: c };
}

export async function borrarConsulta(store, id) {
  await store.del("considx/" + id);
  await store.del("cons/" + id);
}
