// Avisa a Bing (y demás buscadores de IndexNow) las páginas nuevas o modificadas
// cada vez que se publica el sitio en producción.
//
// Toma del sitemap.xml las direcciones cuyo <lastmod> es de los últimos 3 días.
// Para que una página se avise, alcanza con actualizar su <lastmod> en el sitemap.
// La clave pública está en /<clave>.txt, como pide el protocolo.

const SITE = "https://segurosarnedo.com";
const HOST = "segurosarnedo.com";
const KEY = "8720c698b4d416e0f57cffd8d7f42c39";
const DIAS = 3;

export async function urlsRecientes(xml, ahora = Date.now()) {
  const limite = ahora - DIAS * 24 * 60 * 60 * 1000;
  const urls = [];
  for (const bloque of xml.match(/<url>[\s\S]*?<\/url>/g) || []) {
    const loc = bloque.match(/<loc>([^<]+)<\/loc>/)?.[1];
    const lastmod = bloque.match(/<lastmod>([^<]+)<\/lastmod>/)?.[1];
    if (loc && lastmod && Date.parse(lastmod) >= limite) urls.push(loc.trim());
  }
  return urls;
}

export default {
  async deploySucceeded(event) {
    const contexto = event?.deploy?.context;
    if (contexto && contexto !== "production") {
      console.log(`IndexNow: deploy de ${contexto}, no se avisa.`);
      return;
    }
    const xml = await fetch(`${SITE}/sitemap.xml`, { cache: "no-store" }).then((r) => r.text());
    const urlList = await urlsRecientes(xml);
    if (!urlList.length) {
      console.log("IndexNow: no hay páginas con cambios recientes en el sitemap.");
      return;
    }
    const res = await fetch("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host: HOST, key: KEY, keyLocation: `${SITE}/${KEY}.txt`, urlList }),
    });
    console.log(`IndexNow: ${res.status} para ${urlList.length} páginas: ${urlList.join(", ")}`);
  },
};
