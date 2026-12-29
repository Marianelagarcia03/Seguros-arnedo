// Datos del vehículo leídos de la foto de la cédula (js/lector-cedula.js).
// La lectura se hace en el navegador del panel; acá solo se validan y guardan
// en la respuesta: sub.cedula = { fileId, datos, revisar, confirmado, at }.

export const CAMPOS_CEDULA = ["dominio", "marca", "modelo", "tipo", "anio", "motor", "chasis", "uso", "titular", "documento"];

export function normalizarCedula(sub, b) {
  const fotos = Object.values(sub.files || {}).flat().map((f) => f.id);
  if (!b || typeof b !== "object" || !fotos.includes(b.fileId)) return { error: "No encontramos esa foto en la solicitud." };
  const datos = {};
  for (const k of CAMPOS_CEDULA) {
    const v = String((b.datos && b.datos[k]) ?? "").replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 90);
    if (v) datos[k] = v;
  }
  const confirmado = b.confirmado === true;
  const revisar = confirmado ? [] : CAMPOS_CEDULA.filter((k) => datos[k] && Array.isArray(b.revisar) && b.revisar.includes(k));
  return { cedula: { fileId: b.fileId, datos, revisar, confirmado, at: new Date().toISOString() } };
}
