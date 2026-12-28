/* Panel privado · Consultas de cotización de la web — SegurosArnedo.com.
   Se engancha en js/admin.js (rutas #/consultas...). Todo se pide a
   /api/admin/consultas, que comprueba la sesión en el servidor. */
(function () {
  "use strict";

  var P = function () { return window.JMAPanel; };
  var TZ = "America/Argentina/Cordoba";
  var ESTADOS = [
    { id: "nueva", label: "Nueva" },
    { id: "contactado", label: "Contactado" },
    { id: "cotizada", label: "Cotización enviada" },
    { id: "ganada", label: "Ganada" },
    { id: "perdida", label: "Perdida" }
  ];
  var CERRADOS = ["ganada", "perdida"];

  function $(id) { return document.getElementById(id); }
  function esc(s) { return P().esc(s); }
  function hoy() { return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date()); }
  function sumarDias(n) { var d = new Date(hoy() + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function dmy(iso) { return iso ? iso.split("-").reverse().join("/") : ""; }
  function label(id) { var e = ESTADOS.filter(function (x) { return x.id === id; })[0]; return e ? e.label : id; }
  function badge(id) { return '<span class="ad-status ad-status--c-' + esc(id) + '">' + esc(label(id)) + "</span>"; }
  function abierta(c) { return CERRADOS.indexOf(c.estado) < 0; }
  // vencido: la fecha ya pasó · hoy: toca hoy · "" sin alerta
  function alerta(c) {
    if (!abierta(c) || !c.seguimiento) return "";
    var h = hoy();
    return c.seguimiento < h ? "vencido" : c.seguimiento === h ? "hoy" : "";
  }
  function seguimientoHtml(c) {
    if (!c.seguimiento) return abierta(c) ? '<span class="ad-muted">Sin fecha</span>' : "—";
    var a = alerta(c);
    return '<span class="cs-seg' + (a ? " cs-seg--" + a : "") + '">' + (a === "hoy" ? "Hoy" : esc(dmy(c.seguimiento))) + (a === "vencido" ? "<small>Atrasado</small>" : "") + "</span>";
  }
  function primerNombre(n) { return String(n || "").trim().split(/[ ,]+/)[0] || ""; }
  function mensajeWA(c) {
    var n = primerNombre(c.nombre);
    if (c.tipo === "contacto") {
      return "Hola" + (n ? " " + n : "") + ", ¿cómo estás? Soy Juan Manuel Arnedo, Productor Asesor de Seguros de SegurosArnedo.com. " +
        "Recibí tu consulta desde la web (" + c.ref + ") y te escribo por acá para ayudarte.";
    }
    return "Hola" + (n ? " " + n : "") + ", ¿cómo estás? Soy Juan Manuel Arnedo, Productor Asesor de Seguros de SegurosArnedo.com. " +
      "Recibí tu solicitud de cotización de " + String(c.seguro || "seguro").replace(/^Otro seguro$/, "seguro").replace(/^([A-ZÁÉÍÓÚ])(?=[a-záéíóúñ])/, function (x) { return x.toLowerCase(); }) +
      " (" + c.ref + "). Ya estoy trabajando en las opciones y te escribo por acá.";
  }

  // ---------- Listado ----------
  function viewLista(params) {
    var p = P();
    p.setTop(true, "consultas");
    p.app.innerHTML = '<p class="ad-muted">Cargando consultas…</p>';
    p.api("GET", "/consultas").then(function (j) {
      var all = j.consultas || [];
      var eSel = params.get("estado") || "abiertas";
      var cuenta = function (fn) { return all.filter(fn).length; };
      var k = {
        abiertas: cuenta(abierta),
        seguir: cuenta(function (c) { return alerta(c) !== ""; }),
        nueva: cuenta(function (c) { return c.estado === "nueva"; }),
        cotizada: cuenta(function (c) { return c.estado === "cotizada"; }),
        ganada: cuenta(function (c) { return c.estado === "ganada"; }),
        perdida: cuenta(function (c) { return c.estado === "perdida"; })
      };
      var kpi = function (id, n, txt, extra) {
        return '<button type="button" class="pr-kpi' + (eSel === id ? " is-active" : "") + (extra || "") + '" data-kpi="' + id + '"><b>' + n + "</b><span>" + txt + "</span></button>";
      };
      var tipos = {};
      all.forEach(function (c) { tipos[c.tipo] = c.tipo === "otro" ? "Otros seguros" : c.tipo === "contacto" ? "Formulario de contacto" : c.seguro || c.tipo; });
      var cerradas = k.ganada + k.perdida;
      p.app.innerHTML = '<div class="ad-head"><div><h1 class="ad-h1">Consultas</h1><p class="ad-muted">Cotizaciones y consultas que llegan desde la web. Marcá en qué quedó cada una y cuándo volver a contactarla.</p></div></div>' +
        '<div class="pr-kpis">' +
        kpi("abiertas", k.abiertas, "Abiertas", " pr-kpi--total") +
        kpi("seguir", k.seguir, "Para contactar hoy", k.seguir ? " cs-kpi--alerta" : "") +
        kpi("nueva", k.nueva, "Nuevas") +
        kpi("cotizada", k.cotizada, "Cotización enviada") +
        kpi("ganada", k.ganada, "Ganadas") +
        kpi("perdida", k.perdida, "Perdidas") + "</div>" +
        '<p class="ad-muted ad-small pr-kpi-note">' + all.length + " consulta" + (all.length === 1 ? "" : "s") + " en total" +
        (cerradas ? " · Tasa de cierre: " + Math.round((k.ganada / cerradas) * 100) + "% de las cerradas" : "") +
        ". «Para contactar hoy» suma las que tienen seguimiento para hoy o atrasado.</p>" +
        '<div class="ad-filters"><label class="ad-f">Estado<select id="c-estado">' +
        '<option value="abiertas"' + (eSel === "abiertas" ? " selected" : "") + ">Abiertas</option>" +
        '<option value="seguir"' + (eSel === "seguir" ? " selected" : "") + ">Para contactar hoy</option>" +
        '<option value="todas"' + (eSel === "todas" ? " selected" : "") + ">Todas</option>" +
        ESTADOS.map(function (e) { return '<option value="' + e.id + '"' + (eSel === e.id ? " selected" : "") + ">" + esc(e.label) + "</option>"; }).join("") + "</select></label>" +
        '<label class="ad-f">Seguro<select id="c-tipo"><option value="">Todos</option>' + Object.keys(tipos).map(function (t) { return '<option value="' + esc(t) + '">' + esc(tipos[t]) + "</option>"; }).join("") + "</select></label>" +
        '<label class="ad-f ad-f--wide">Buscar<input id="c-q" type="search" placeholder="Nombre, teléfono o referencia"></label></div>' +
        '<div id="c-list"></div>';

      function draw() {
        var e = $("c-estado").value, t = $("c-tipo").value, q = $("c-q").value.trim().toLowerCase();
        var rows = all.filter(function (c) {
          var okE = e === "todas" || (e === "abiertas" ? abierta(c) : e === "seguir" ? alerta(c) !== "" : c.estado === e);
          return okE && (!t || c.tipo === t) && (!q || (c.nombre + " " + c.telefono + " " + c.ref).toLowerCase().indexOf(q) >= 0);
        });
        // Primero lo atrasado, después lo de hoy y después por fecha de llegada.
        var peso = { vencido: 0, hoy: 1, "": 2 };
        rows.sort(function (a, b) { var d = peso[alerta(a)] - peso[alerta(b)]; return d || (a.createdAt < b.createdAt ? 1 : -1); });
        $("c-list").innerHTML = rows.length ? '<div class="ad-table cs-table" role="table" aria-label="Consultas"><div class="ad-tr ad-th" role="row"><span role="columnheader">Cliente</span><span role="columnheader">Seguro</span><span role="columnheader">Recibida</span><span role="columnheader">Seguimiento</span><span role="columnheader">Estado</span></div>' +
          rows.map(function (c) {
            return '<a class="ad-tr' + (alerta(c) ? " cs-tr--" + alerta(c) : "") + '" role="row" href="#/consultas/' + esc(c.id) + '"><span role="cell" class="ad-name">' + esc(c.nombre || "(sin nombre)") + "<small>" + esc(c.ref) + (c.nota ? " · " + esc(c.nota) : "") + '</small></span><span role="cell">' + esc(c.seguro) + (c.localidad ? "<small>" + esc(c.localidad) + "</small>" : "") + '</span><span role="cell">' + esc(P().fecha(c.createdAt)) + (c.fuente ? "<small>Vino de: " + esc(c.fuente) + "</small>" : "") + '</span><span role="cell">' + seguimientoHtml(c) + '</span><span role="cell">' + badge(c.estado) + "</span></a>";
          }).join("") + "</div>"
          : '<div class="ad-card"><p class="ad-muted">' + (all.length ? "No hay consultas con esos filtros." : "Todavía no llegó ninguna consulta desde que se activó esta sección. Las nuevas cotizaciones y consultas de la web van a aparecer acá.") + "</p></div>";
      }
      function setEstado(v) {
        $("c-estado").value = v;
        history.replaceState(null, "", "#/consultas" + (v !== "abiertas" ? "?estado=" + v : ""));
        p.app.querySelectorAll("[data-kpi]").forEach(function (b) { b.classList.toggle("is-active", b.getAttribute("data-kpi") === v); });
        draw();
      }
      p.app.querySelectorAll("[data-kpi]").forEach(function (b) { b.addEventListener("click", function () { setEstado(b.getAttribute("data-kpi")); }); });
      $("c-estado").addEventListener("change", function () { setEstado($("c-estado").value); });
      $("c-tipo").addEventListener("change", draw);
      $("c-q").addEventListener("input", draw);
      draw();
    }).catch(function () {});
  }

  // ---------- Detalle ----------
  function viewDetalle(id) {
    var p = P();
    p.setTop(true, "consultas");
    p.app.innerHTML = '<p class="ad-muted">Cargando consulta…</p>';
    p.api("GET", "/consultas/" + encodeURIComponent(id)).then(function (j) {
      if (!j.ok) { p.app.innerHTML = '<p class="ad-muted">' + esc(j.error) + ' <a href="#/consultas">Volver</a></p>'; return; }
      var c = j.consulta;
      var wa = c.telefono ? "https://wa.me/" + p.waNumber(c.telefono) + "?text=" + encodeURIComponent(mensajeWA(c)) : "";
      var rapidas = [["Mañana", 1], ["En 3 días", 3], ["En 1 semana", 7], ["En 1 mes", 30]];
      p.app.innerHTML = '<div class="ad-head"><div><a class="ad-back" href="#/consultas">← Consultas</a><h1 class="ad-h1">' + esc(c.nombre || "Consulta") + "</h1>" +
        '<p class="ad-muted">' + esc(c.seguro) + " · " + esc(c.ref) + " · Recibida el " + esc(p.fecha(c.createdAt)) + "</p></div>" +
        '<div class="ad-head-actions"><button class="btn btn-outline btn-sm" type="button" id="cd-copiar">Copiar datos</button></div></div>' +
        '<div class="ad-detail"><div class="ad-detail-main"><section class="ad-card"><h2 class="ad-h2">Datos de la solicitud</h2><pre class="cs-pre">' + esc(c.detalle) + "</pre>" +
        (c.origen ? '<p class="ad-muted ad-small">' + esc(c.origen) + "</p>" : "") + '</section><section class="ad-card" id="ad-docs"></section></div>' +
        '<aside class="ad-detail-side"><section class="ad-card"><h2 class="ad-h2">Responder</h2>' +
        (wa ? '<a class="btn btn-whatsapp btn-sm btn-block" id="cd-wa" href="' + esc(wa) + '" target="_blank" rel="noopener">Responder por WhatsApp</a><p class="ad-muted ad-small">Abre WhatsApp con un saludo ya escrito. Lo podés cambiar antes de enviarlo.</p>' : "") +
        (c.email ? '<a class="ad-btn" href="mailto:' + esc(c.email) + "?subject=" + encodeURIComponent("Tu cotización " + c.ref + " · SegurosArnedo.com") + '">Responder por correo</a>' : "") +
        (c.telefono ? ' <a class="ad-btn" href="tel:' + esc(String(c.telefono).replace(/[^\d+]/g, "")) + '">Llamar</a>' : "") + "</section>" +
        '<section class="ad-card"><h2 class="ad-h2">Seguimiento</h2>' +
        '<label class="ad-f">Estado<select id="cd-estado">' + ESTADOS.map(function (e) { return '<option value="' + e.id + '"' + (c.estado === e.id ? " selected" : "") + ">" + esc(e.label) + "</option>"; }).join("") + "</select></label>" +
        '<label class="ad-f">Volver a contactar el<input type="date" id="cd-seg" value="' + esc(c.seguimiento || "") + '"></label>' +
        '<div class="cs-rapidas">' + rapidas.map(function (r) { return '<button type="button" class="ad-btn ad-btn--sm" data-dias="' + r[1] + '">' + r[0] + "</button>"; }).join("") + '<button type="button" class="ad-btn ad-btn--sm" data-dias="">Sin fecha</button></div>' +
        '<label class="ad-f">Nota interna <span class="opt">(solo la ves vos)</span><textarea id="cd-nota" rows="3" placeholder="Ej.: le pasé 3 opciones, espera respuesta del marido">' + esc(c.nota || "") + "</textarea></label>" +
        '<button class="btn btn-primary btn-sm btn-block" type="button" id="cd-guardar">Guardar</button></section>' +
        '<section class="ad-card"><h2 class="ad-h2">Historial</h2><ul class="ad-log">' + (c.log || []).slice().reverse().map(function (l) { return "<li><b>" + esc(p.fecha(l.at)) + "</b> " + esc(l.accion) + "</li>"; }).join("") + "</ul></section>" +
        '<section class="ad-card ad-danger-zone"><h2 class="ad-h2">Eliminar</h2><button class="ad-btn ad-btn--danger" type="button" id="cd-borrar">Eliminar consulta</button>' +
        '<p class="ad-muted ad-small">Se borra solo del panel. El correo y la planilla de registro no se tocan.</p></section></aside></div>';

      window.JMADocumentos.mount($("ad-docs"), "consultas", c.id);
      p.app.querySelectorAll("[data-dias]").forEach(function (b) {
        b.addEventListener("click", function () { var d = b.getAttribute("data-dias"); $("cd-seg").value = d ? sumarDias(+d) : ""; });
      });
      $("cd-guardar").addEventListener("click", function () {
        var estado = $("cd-estado").value, seg = $("cd-seg").value;
        if (CERRADOS.indexOf(estado) >= 0) seg = ""; // cerrada: ya no hace falta seguimiento
        p.api("POST", "/consultas/" + encodeURIComponent(c.id) + "/estado", { estado: estado, seguimiento: seg, nota: $("cd-nota").value }).then(function (r) {
          if (r.ok) { p.toast("Guardado."); viewDetalle(c.id); } else p.toast(r.error || "No se pudo guardar.", true);
        }).catch(function () {});
      });
      if ($("cd-wa")) $("cd-wa").addEventListener("click", function () {
        var body = { accion: "whatsapp" };
        if (c.estado === "nueva") body.estado = "contactado"; // primer contacto
        p.api("POST", "/consultas/" + encodeURIComponent(c.id) + "/estado", body).then(function (r) { if (r.ok && body.estado) { p.toast("Marcada como «Contactado»."); viewDetalle(c.id); } }).catch(function () {});
      });
      $("cd-copiar").addEventListener("click", function () { p.copy(c.detalle).then(function () { p.toast("Datos copiados. Pegalos en el cotizador de la compañía."); }); });
      $("cd-borrar").addEventListener("click", function () {
        p.modal({ title: "¿Eliminar esta consulta?", html: "Se borra del panel la consulta de <b>" + esc(c.nombre || c.ref) + "</b>. No se puede deshacer.", ok: "Eliminar consulta", danger: true, typeText: "ELIMINAR" }).then(function (y) {
          if (y) p.api("DELETE", "/consultas/" + encodeURIComponent(c.id)).then(function (r) { if (r.ok) { p.toast("Consulta eliminada."); location.hash = "#/consultas"; } }).catch(function () {});
        });
      });
    }).catch(function () {});
  }

  function route(parts, params) {
    if (parts[0]) return viewDetalle(parts[0]);
    return viewLista(params);
  }

  window.JMAConsultas = { route: route };
})();
