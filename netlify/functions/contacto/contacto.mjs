// Netlify Function: recibe el formulario de contacto, avisa por correo y lo guarda
// en el panel (Consultas). Variables de entorno: RESEND_API_KEY (obligatoria);
// opcionales CONTACTO_TO, COTIZACION_COPIA_CLIENTE, SHEETS_FORM_ID.
import { handle } from "./core.mjs";

export default async (req) => handle(req, process.env);

export const config = { path: "/api/contacto" };
