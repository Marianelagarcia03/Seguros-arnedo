/* Panel privado · Federación Patronal (API) — SegurosArnedo.com.
   Prueba la conexión y muestra qué productos habilitó la compañía. Las claves
   no pasan por acá: están en el servidor (netlify/lib/fedpat.mjs). */
(function () {
  "use strict";
  var P = function () { return window.JMAPanel; };
  function esc(s) { return P().esc(s === undefined || s === null ? "" : String(s)); }
  function campo(o, re) { var k = Object.keys(o || {}).filter(function (x) { return re.test(x); })[0]; return k ? o[k] : ""; }
  function volver() { return '<p><a class="ad-btn" href="#/fedpat">Volver</a></p>'; }

  function lista(titulo, r, fila) {
    var h = "<h2>" + titulo + "</h2>";
    if (r.error) return h + '<p class="ad-muted">' + esc(r.error) + "</p>";
    if (!Array.isArray(r.datos) || !r.datos.length) return h + '<p class="ad-muted">Federación no devolvió datos.</p>';
    return h + "<ul>" + r.datos.map(fila).join("") + "</ul>";
  }
  function filaRamo(r) {
    var ramo = r.codigo_ramo;
    return "<li><b>" + esc(ramo) + " · " + esc(r.descripcion_ramo) + "</b><ul>" + (r.productos || []).map(function (p) {
      var cod = typeof p === "object" ? campo(p, /^codigo/) : p, des = typeof p === "object" ? campo(p, /^descripcion/) : "";
      return '<li><a href="#/fedpat/' + encodeURIComponent(ramo) + "/" + encodeURIComponent(cod) + '">' + esc(cod) + (des ? " · " + esc(des) : "") + "</a></li>";
    }).join("") + "</ul></li>";
  }

  function viewInicio() {
    var app = P().app;
    app.innerHTML = '<p class="ad-muted">Conectando con Federación Patronal…</p>';
    P().api("GET", "/fedpat").then(function (j) {
      var h = '<div class="ad-head"><div><h1 class="ad-h1">Federación Patronal</h1><p class="ad-muted">Ambiente: ' + (j.ambiente === "produccion" ? "producción" : "pruebas (sandbox)") + "</p></div></div>";
      if (!j.ok) h += "<p>" + esc(j.error || "No se pudo cargar.") + "</p>";
      else if (j.faltan.length) h += "<p><b>Falta cargar en Netlify:</b></p><ul>" + j.faltan.map(function (v) { return "<li><code>" + esc(v) + "</code></li>"; }).join("") + "</ul>";
      else if (!j.conectado) h += "<p><b>No se pudo ingresar.</b> " + esc(j.error) + "</p>";
      else h += "<p><b>Conexión correcta.</b></p>" + lista("Productos habilitados para cotizar", j.cotizar, filaRamo) + lista("Productos habilitados para emitir", j.emitir, filaRamo);
      app.innerHTML = '<div class="fp">' + h + "</div>";
    }).catch(function (e) { if (e.message !== "401") app.innerHTML = '<p class="ad-muted">No se pudo conectar con el servidor.</p>'; });
  }

  function viewProducto(ramo, prod) {
    var app = P().app;
    app.innerHTML = '<p class="ad-muted">Cargando producto…</p>';
    P().api("GET", "/fedpat/producto/" + encodeURIComponent(ramo) + "/" + encodeURIComponent(prod)).then(function (j) {
      if (!j.ok) { app.innerHTML = volver() + "<p>" + esc(j.error) + "</p>"; return; }
      app.innerHTML = '<div class="fp">' + volver() + '<h1 class="ad-h1">Ramo ' + esc(ramo) + " · Producto " + esc(prod) + "</h1>" +
        lista("Planes", j.planes, function (x) { return "<li><b>" + esc(x.codigo_plan) + "</b> · " + esc(x.descripcion) + (x.detalle ? "<br>" + esc(x.detalle) : "") + "</li>"; }) +
        lista("Vigencias", j.vigencias, function (x) { return "<li><b>" + esc(x.codigo_vigencia) + "</b> · " + esc(x.descripcion) + "</li>"; }) +
        lista("Coberturas", j.coberturas, function (x) {
          return "<li><b>" + esc(x.descripcion) + "</b><ul>" + (x.coberturas || []).map(function (c) { return "<li>" + esc(typeof c === "object" ? campo(c, /^descripcion/) || campo(c, /^codigo/) : c) + "</li>"; }).join("") + "</ul></li>";
        }) + "</div>";
    }).catch(function (e) { if (e.message !== "401") app.innerHTML = volver() + '<p class="ad-muted">No se pudo conectar con el servidor.</p>'; });
  }

  window.JMAFedpat = { route: function (parts) {
    P().setTop(true, "fedpat");
    if (parts.length === 2) return viewProducto(decodeURIComponent(parts[0]), decodeURIComponent(parts[1]));
    return viewInicio();
  } };
})();
