/* Panel privado · Siniestros denunciados desde la web — SegurosArnedo.com.
   Se engancha en js/admin.js (rutas #/siniestros...). Todo se pide a
   /api/admin/siniestros, que comprueba la sesión en el servidor. */
(function () {
  "use strict";

  var P = function () { return window.JMAPanel; };
  var ESTADOS = [
    { id: "recibido", label: "Recibido" },
    { id: "falta_doc", label: "Falta documentación" },
    { id: "denunciado", label: "Denunciado en la compañía" },
    { id: "tramite", label: "En trámite" },
    { id: "aprobado", label: "Aprobado / Pagado" },
    { id: "rechazado", label: "Rechazado" },
    { id: "cerrado", label: "Cerrado" }
  ];
  var CERRADOS = ["aprobado", "rechazado", "cerrado"];
  // Color de la fila: rojo si falta cargarlo en la compañía, verde si ya está denunciado
  var SIN_CARGAR = ["recibido", "falta_doc"];
  var CARGADOS = ["denunciado", "tramite", "aprobado"];
  var COMPANIAS = ["Zurich", "La Segunda", "Federación Patronal", "San Cristóbal", "Sancor Seguros", "Galicia Seguros", "Mercantil Andina", "Premiar", "Universal Assistance"];

  function $(id) { return document.getElementById(id); }
  function esc(s) { return P().esc(s); }
  function dmy(iso) { return iso ? String(iso).slice(0, 10).split("-").reverse().join("/") : ""; }
  function label(id) { var e = ESTADOS.filter(function (x) { return x.id === id; })[0]; return e ? e.label : id; }
  function badge(id) { return '<span class="ad-status ad-status--s-' + esc(id) + '">' + esc(label(id)) + "</span>"; }
  function color(s) { return SIN_CARGAR.indexOf(s.estado) >= 0 ? " sn-tr--falta" : CARGADOS.indexOf(s.estado) >= 0 ? " sn-tr--ok" : ""; }
  function abierto(s) { return CERRADOS.indexOf(s.estado) < 0; }
  function primerNombre(n) { return String(n || "").trim().split(/[ ,]+/)[0] || ""; }

  // ---------- Listado ----------
  function viewLista(params) {
    var p = P();
    p.setTop(true, "siniestros");
    p.app.innerHTML = '<p class="ad-muted">Cargando siniestros…</p>';
    p.api("GET", "/siniestros").then(function (j) {
      var all = j.siniestros || [];
      var eSel = params.get("estado") || "abiertos";
      p.app.innerHTML = '<div class="ad-head"><div><h1 class="ad-h1">Siniestros</h1><p class="ad-muted">Las denuncias que cargan tus asegurados en la web. Llevá cada caso hasta que se cierra.</p></div></div>' +
        '<div class="ad-filters"><label class="ad-f">Estado<select id="s-estado">' +
        '<option value="abiertos"' + (eSel === "abiertos" ? " selected" : "") + ">Abiertos</option>" +
        '<option value="todos"' + (eSel === "todos" ? " selected" : "") + ">Todos</option>" +
        ESTADOS.map(function (e) { return '<option value="' + e.id + '"' + (eSel === e.id ? " selected" : "") + ">" + esc(e.label) + "</option>"; }).join("") + "</select></label>" +
        '<label class="ad-f ad-f--wide">Buscar<input id="s-q" type="search" placeholder="Asegurado, patente, N.º de siniestro o referencia"></label></div>' +
        '<div id="s-list"></div>';
      function draw() {
        var e = $("s-estado").value, q = $("s-q").value.trim().toLowerCase();
        var rows = all.filter(function (s) {
          var okE = e === "todos" || (e === "abiertos" ? abierto(s) : s.estado === e);
          return okE && (!q || [s.asegurado, s.patente, s.nroSiniestro, s.ref].join(" ").toLowerCase().indexOf(q) >= 0);
        });
        $("s-list").innerHTML = rows.length ? '<div class="ad-table sn-table" role="table" aria-label="Siniestros"><div class="ad-tr ad-th" role="row"><span role="columnheader">Asegurado</span><span role="columnheader">Siniestro</span><span role="columnheader">Compañía</span><span role="columnheader">Fecha del hecho</span><span role="columnheader">Estado</span></div>' +
          rows.map(function (s) {
            return '<a class="ad-tr' + color(s) + '" role="row" href="#/siniestros/' + esc(s.id) + '"><span role="cell" class="ad-name">' + esc(s.asegurado || "(sin nombre)") + "<small>" + esc(s.ref) + '</small></span><span role="cell">' + esc(s.tipoLabel) + "<small>Patente " + esc(s.patente) + '</small></span><span role="cell">' + esc(s.compania || "Sin definir") + (s.nroSiniestro ? "<small>N.º " + esc(s.nroSiniestro) + "</small>" : "") + '</span><span role="cell">' + esc(dmy(s.fecha)) + '</span><span role="cell">' + badge(s.estado) + (s.pendientes && abierto(s) ? '<small class="sn-falta">Faltan ' + s.pendientes + " documento" + (s.pendientes === 1 ? "" : "s") + "</small>" : "") + "</span></a>";
          }).join("") + "</div>"
          : '<div class="ad-card"><p class="ad-muted">' + (all.length ? "No hay siniestros con esos filtros." : "Todavía no llegó ninguna denuncia desde que se activó esta sección. Las nuevas denuncias de la web van a aparecer acá.") + "</p></div>";
      }
      $("s-estado").addEventListener("change", function () {
        var v = $("s-estado").value;
        history.replaceState(null, "", "#/siniestros" + (v !== "abiertos" ? "?estado=" + v : ""));
        draw();
      });
      $("s-q").addEventListener("input", draw);
      draw();
    }).catch(function () {});
  }

  // ---------- Detalle ----------
  function viewDetalle(id) {
    var p = P();
    p.setTop(true, "siniestros");
    p.app.innerHTML = '<p class="ad-muted">Cargando siniestro…</p>';
    p.api("GET", "/siniestros/" + encodeURIComponent(id)).then(function (j) {
      if (!j.ok) { p.app.innerHTML = '<p class="ad-muted">' + esc(j.error) + ' <a href="#/siniestros">Volver</a></p>'; return; }
      draw(j.siniestro);
    }).catch(function () {});

    function draw(s) {
      var CL = JSON.parse(JSON.stringify(s.checklist || []));
      var fileUrl = function (fid, ver) { return "/api/admin/siniestros/" + encodeURIComponent(s.id) + "/archivo/" + encodeURIComponent(fid) + (ver ? "?ver=1" : ""); };
      var grupos = {};
      (s.files || []).forEach(function (f) { (grupos[f.grupo || "Fotos"] = grupos[f.grupo || "Fotos"] || []).push(f); });
      var fotos = Object.keys(grupos).map(function (g) {
        return '<div class="ad-dt ad-dt--files"><span>' + esc(g) + '</span><div class="ad-thumbs">' + grupos[g].map(function (f) {
          var img = /^image\/(jpeg|png|webp)$/.test(f.type);
          return '<figure class="ad-thumb">' + (img ? '<a href="' + fileUrl(f.id, true) + '" target="_blank" rel="noopener"><img src="' + fileUrl(f.id, true) + '" alt="' + esc(g) + '" loading="lazy"></a>' : '<a class="ad-thumb-doc" href="' + fileUrl(f.id, true) + '" target="_blank" rel="noopener">' + esc(f.ext.toUpperCase()) + "</a>") +
            '<figcaption><a href="' + fileUrl(f.id) + '" download>Descargar</a></figcaption></figure>';
        }).join("") + "</div></div>";
      }).join("");
      var listaCias = COMPANIAS.slice();
      if (s.compania && listaCias.indexOf(s.compania) < 0) listaCias.unshift(s.compania);

      p.app.innerHTML = '<div class="ad-head"><div><a class="ad-back" href="#/siniestros">← Siniestros</a><h1 class="ad-h1">' + esc(s.asegurado || "Siniestro") + "</h1>" +
        '<p class="ad-muted">' + esc(s.tipoLabel) + " · Patente " + esc(s.patente) + " · Hecho del " + esc(dmy(s.fecha)) + (s.hora ? " a las " + esc(s.hora) : "") + " · " + esc(s.ref) + "</p></div>" +
        '<div class="ad-head-actions"><button class="btn btn-outline btn-sm" type="button" id="sd-copiar">Copiar datos</button>' +
        ((s.files || []).length ? '<button class="btn btn-primary btn-sm" type="button" id="sd-zip">Descargar fotos (.zip)</button>' : "") + "</div></div>" +
        '<div class="ad-detail sn-detail"><div class="ad-detail-main">' +
        ((s.files || []).length ? '<section class="ad-card"><h2 class="ad-h2">Fotos</h2>' + fotos + "</section>" : "") +
        '<section class="ad-card"><h2 class="ad-h2">Denuncia del asegurado</h2><pre class="cs-pre">' + esc(s.detalle) + '</pre></section><section class="ad-card" id="ad-docs"></section></div>' +
        '<aside class="ad-detail-side">' +
        '<section class="ad-card"><h2 class="ad-h2">Estado del caso</h2>' +
        '<label class="ad-f">Estado<select id="sd-estado">' + ESTADOS.map(function (e) { return '<option value="' + e.id + '"' + (s.estado === e.id ? " selected" : "") + ">" + esc(e.label) + "</option>"; }).join("") + "</select></label>" +
        '<label class="ad-f">Compañía<input id="sd-cia" list="sd-cias" value="' + esc(s.compania || "") + '" placeholder="Elegí o escribí la compañía"><datalist id="sd-cias">' + listaCias.map(function (c) { return '<option value="' + esc(c) + '">'; }).join("") + "</datalist></label>" +
        '<label class="ad-f">N.º de siniestro en la compañía<input id="sd-nro" value="' + esc(s.nroSiniestro || "") + '" maxlength="40" autocomplete="off"></label>' +
        '<label class="ad-f">Fecha en que lo denunciaste<input type="date" id="sd-fden" value="' + esc(s.fechaDenuncia || "") + '"></label>' +
        (s.poliza ? '<p class="ad-muted ad-small">Póliza informada por el asegurado: <b>' + esc(s.poliza) + "</b></p>" : "") + "</section>" +
        '<section class="ad-card"><h2 class="ad-h2">Documentación</h2><p class="ad-muted ad-small">Tildá lo que ya tenés. Lo que llegó con la denuncia web ya está marcado.</p>' +
        '<ul class="sn-check" id="sd-check"></ul>' +
        '<div class="sn-add"><input id="sd-item" placeholder="Agregar documento (ej.: certificado de cobertura)" maxlength="120"><button class="ad-btn ad-btn--sm" type="button" id="sd-add">Agregar</button></div>' +
        (s.telefono ? '<a class="btn btn-whatsapp btn-sm btn-block" id="sd-wa" href="#" target="_blank" rel="noopener">Pedir lo que falta por WhatsApp</a>' : "") + "</section>" +
        '<button class="btn btn-primary btn-block" type="button" id="sd-guardar">Guardar cambios</button>' +
        '<section class="ad-card"><h2 class="ad-h2">Contacto</h2><div class="sn-contact">' +
        (s.telefono ? '<a class="ad-btn" href="https://wa.me/' + esc(p.waNumber(s.telefono)) + '" target="_blank" rel="noopener">WhatsApp</a> <a class="ad-btn" href="tel:' + esc(String(s.telefono).replace(/[^\d+]/g, "")) + '">Llamar</a> ' : "") +
        (s.email ? '<a class="ad-btn" href="mailto:' + esc(s.email) + "?subject=" + encodeURIComponent("Tu siniestro " + s.ref + " · SegurosArnedo.com") + '">Correo</a>' : "") + "</div></section>" +
        '<section class="ad-card ad-danger-zone"><h2 class="ad-h2">Eliminar</h2><button class="ad-btn ad-btn--danger" type="button" id="sd-borrar">Eliminar siniestro</button>' +
        '<p class="ad-muted ad-small">Se borran del panel los datos y las fotos. El correo y la planilla no se tocan. Antes de eliminar, verificá los plazos de conservación de documentación que te corresponden como productor.</p></section></aside></div>';

      window.JMADocumentos.mount($("ad-docs"), "siniestros", s.id);

      function faltan() { return CL.filter(function (x) { return !x.ok; }); }
      function mensaje() {
        var f = faltan(), n = primerNombre(s.asegurado);
        if (!f.length) return "Hola" + (n ? " " + n : "") + ", ¿cómo estás? Te escribe Juan Manuel Arnedo de SegurosArnedo.com por tu siniestro (patente " + s.patente + "). Ya tengo toda la documentación, te aviso cualquier novedad.";
        return "Hola" + (n ? " " + n : "") + ", ¿cómo estás? Te escribe Juan Manuel Arnedo de SegurosArnedo.com por tu siniestro (patente " + s.patente + ").\n\nPara avanzar con la compañía me falta:\n" +
          f.map(function (x) { return "• " + x.label; }).join("\n") + "\n\nMe lo podés mandar por acá, con fotos claras y completas. ¡Gracias!";
      }
      function drawCheck() {
        $("sd-check").innerHTML = CL.map(function (x, i) {
          return '<li><label class="ad-check"><input type="checkbox" data-i="' + i + '"' + (x.ok ? " checked" : "") + "> " + esc(x.label) + '</label><button type="button" class="sn-del" data-del="' + i + '" aria-label="Quitar ' + esc(x.label) + '" title="Quitar">✕</button></li>';
        }).join("") || '<li class="ad-muted ad-small">Sin documentos en la lista.</li>';
        $("sd-check").querySelectorAll("[data-i]").forEach(function (c) { c.addEventListener("change", function () { CL[+c.getAttribute("data-i")].ok = c.checked; updWa(); }); });
        $("sd-check").querySelectorAll("[data-del]").forEach(function (b) { b.addEventListener("click", function () { CL.splice(+b.getAttribute("data-del"), 1); drawCheck(); }); });
        updWa();
      }
      function updWa() {
        var a = $("sd-wa"); if (!a) return;
        a.href = "https://wa.me/" + p.waNumber(s.telefono) + "?text=" + encodeURIComponent(mensaje());
        a.textContent = faltan().length ? "Pedir lo que falta por WhatsApp (" + faltan().length + ")" : "Avisarle por WhatsApp";
      }
      drawCheck();

      $("sd-add").addEventListener("click", function () {
        var v = $("sd-item").value.trim(); if (!v) return;
        CL.push({ id: "", label: v, ok: false }); $("sd-item").value = ""; drawCheck();
      });
      $("sd-item").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); $("sd-add").click(); } });
      $("sd-guardar").addEventListener("click", function () {
        var body = { estado: $("sd-estado").value, compania: $("sd-cia").value, nroSiniestro: $("sd-nro").value, fechaDenuncia: $("sd-fden").value, checklist: CL };
        p.api("POST", "/siniestros/" + encodeURIComponent(s.id), body).then(function (r) {
          if (r.ok) { p.toast("Guardado."); draw(r.siniestro); } else p.toast(r.error || "No se pudo guardar.", true);
        }).catch(function () {});
      });
      $("sd-copiar").addEventListener("click", function () { p.copy(s.detalle).then(function () { p.toast("Datos copiados. Pegalos en la denuncia de la compañía."); }); });
      if ($("sd-zip")) $("sd-zip").addEventListener("click", function () {
        var btn = $("sd-zip"); btn.disabled = true; btn.textContent = "Preparando…";
        Promise.all(s.files.map(function (f) {
          return fetch(fileUrl(f.id), { credentials: "same-origin" }).then(function (r) { if (!r.ok) throw new Error(); return r.arrayBuffer(); }).then(function (b) { return { name: f.name, data: new Uint8Array(b) }; });
        })).then(function (entries) {
          var a = document.createElement("a");
          a.href = URL.createObjectURL(p.makeZip(entries));
          a.download = "Siniestro_" + s.patente + "_" + s.ref + ".zip";
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
        }).catch(function () { p.toast("No se pudieron descargar las fotos.", true); }).then(function () { btn.disabled = false; btn.textContent = "Descargar fotos (.zip)"; });
      });
      $("sd-borrar").addEventListener("click", function () {
        p.modal({ title: "¿Eliminar este siniestro?", html: "Se borran del panel los datos y las fotos de <b>" + esc(s.asegurado || s.ref) + "</b>. No se puede deshacer.", ok: "Eliminar siniestro", danger: true, typeText: "ELIMINAR" }).then(function (y) {
          if (y) p.api("DELETE", "/siniestros/" + encodeURIComponent(s.id)).then(function (r) { if (r.ok) { p.toast("Siniestro eliminado."); location.hash = "#/siniestros"; } }).catch(function () {});
        });
      });
    }
  }

  function route(parts, params) {
    if (parts[0]) return viewDetalle(parts[0]);
    return viewLista(params);
  }

  window.JMASiniestros = { route: route };
})();
