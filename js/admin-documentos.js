/* Panel privado · Documentación adjunta — SegurosArnedo.com.
   Tarjeta para subir, ver, descargar y borrar archivos en la ficha de cada
   caso. La usan consultas, siniestros, respuestas y productores. */
(function () {
  "use strict";

  var MAX = 4 * 1024 * 1024;
  var FOTO = { lado: 2400, calidad: 0.85, desde: 1.5 * 1024 * 1024 };
  var P = function () { return window.JMAPanel; };

  function peso(n) { return n < 1048576 ? Math.max(1, Math.round(n / 1024)) + " KB" : (n / 1048576).toFixed(1).replace(".", ",") + " MB"; }

  // Achica las fotos pesadas del celular; el resto se sube tal cual.
  function preparar(file) {
    if (!/^image\//.test(file.type) || file.size < FOTO.desde || !window.createImageBitmap) return Promise.resolve(file);
    return createImageBitmap(file, { imageOrientation: "from-image" }).then(function (img) {
      var k = Math.min(1, FOTO.lado / Math.max(img.width, img.height));
      var c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      var x = c.getContext("2d");
      x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
      x.drawImage(img, 0, 0, c.width, c.height);
      return new Promise(function (ok) { c.toBlob(ok, "image/jpeg", FOTO.calidad); });
    }).then(function (b) { return b && b.size < file.size ? b : file; }).catch(function () { return file; });
  }

  function mount(box, seccion, id) {
    if (!box) return;
    var p = P(), esc = p.esc;
    var ruta = "/documentos/" + seccion + "/" + encodeURIComponent(id);
    box.innerHTML = '<h2 class="ad-h2">Documentación adjunta</h2>' +
      '<p class="ad-muted ad-small">Archivos que sumás vos: pólizas, certificados, presupuestos, etc. Solo se ven desde este panel.</p>' +
      '<div class="dc-list" aria-live="polite"><p class="ad-muted ad-small">Cargando…</p></div>' +
      '<label class="dc-drop"><input type="file" class="visually-hidden" multiple accept=".pdf,.jpg,.jpeg,.png,.webp,.heic,.doc,.docx,.xls,.xlsx"><b>Adjuntar archivos</b><span>o arrastralos acá · PDF, fotos, Word o Excel · hasta 4 MB cada uno</span></label>' +
      '<div class="dc-msg" role="alert"></div>';
    var list = box.querySelector(".dc-list"), drop = box.querySelector(".dc-drop"), input = drop.querySelector("input"), msg = box.querySelector(".dc-msg");
    var titulo = drop.querySelector("b"), ocupado = false;

    function cargar() {
      return p.api("GET", ruta).then(function (j) {
        if (!j.ok) { list.innerHTML = '<p class="ad-muted ad-small">' + esc(j.error) + "</p>"; return; }
        var docs = j.documentos || [];
        list.innerHTML = docs.length ? '<ul class="dc-items">' + docs.map(function (d) {
          var u = "/api/admin" + ruta + "/" + encodeURIComponent(d.id);
          var seVe = /^(image\/(jpeg|png|webp)|application\/pdf)$/.test(d.type);
          return '<li><span class="dc-ext">' + esc(d.ext.toUpperCase()) + '</span><div class="dc-info"><a href="' + u + (seVe ? '?ver=1" target="_blank" rel="noopener"' : '" download') + ">" + esc(d.nombre) + "</a><small>" + peso(d.size) + " · " + esc(p.fecha(d.at)) + '</small></div><a class="ad-btn ad-btn--sm" href="' + u + '" download>Descargar</a><button type="button" class="sn-del" data-doc="' + esc(d.id) + '" data-nombre="' + esc(d.nombre) + '" aria-label="Eliminar ' + esc(d.nombre) + '" title="Eliminar">✕</button></li>';
        }).join("") + "</ul>" : '<p class="ad-muted ad-small">Todavía no adjuntaste documentación.</p>';
      });
    }

    function subirUno(file) {
      return preparar(file).then(function (b) {
        if (b.size > MAX) return "«" + file.name + "» pesa " + peso(b.size) + " y el máximo es 4 MB.";
        return fetch("/api/admin" + ruta, {
          method: "POST", credentials: "same-origin",
          headers: { "content-type": "application/octet-stream", "x-jma-panel": "1", "x-nombre": encodeURIComponent(file.name.slice(-150)) },
          body: b
        }).then(function (r) {
          return r.json().catch(function () { return {}; }).then(function (j) { return j.ok ? "" : "«" + file.name + "»: " + (j.error || "no se pudo subir. Probá de nuevo."); });
        });
      }).catch(function () { return "«" + file.name + "»: no se pudo subir. Revisá la conexión."; });
    }

    function subir(files) {
      files = Array.prototype.slice.call(files || []);
      if (!files.length || ocupado) return;
      ocupado = true; input.disabled = true; msg.textContent = "";
      var errores = [];
      files.reduce(function (prev, f, i) {
        return prev.then(function () {
          titulo.textContent = "Subiendo " + (i + 1) + " de " + files.length + "…";
          return subirUno(f).then(function (e) { if (e) errores.push(e); });
        });
      }, Promise.resolve()).then(function () {
        ocupado = false; input.disabled = false; input.value = ""; titulo.textContent = "Adjuntar archivos";
        msg.innerHTML = errores.map(function (e) { return "<p>" + esc(e) + "</p>"; }).join("");
        var bien = files.length - errores.length;
        if (bien) p.toast(bien === 1 ? "Documento adjuntado." : bien + " documentos adjuntados.");
        return cargar();
      }).catch(function () {});
    }

    input.addEventListener("change", function () { subir(input.files); });
    ["dragenter", "dragover"].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add("is-over"); }); });
    ["dragleave", "drop"].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove("is-over"); }); });
    drop.addEventListener("drop", function (e) { subir(e.dataTransfer && e.dataTransfer.files); });
    list.addEventListener("click", function (e) {
      var b = e.target.closest("[data-doc]"); if (!b) return;
      p.modal({ title: "¿Eliminar este documento?", html: "Se borra <b>" + esc(b.getAttribute("data-nombre")) + "</b>. No se puede deshacer.", ok: "Eliminar documento", danger: true }).then(function (y) {
        if (y) p.api("DELETE", ruta + "/" + encodeURIComponent(b.getAttribute("data-doc"))).then(function (r) { if (r.ok) p.toast("Documento eliminado."); else p.toast(r.error || "No se pudo eliminar.", true); return cargar(); }).catch(function () {});
      });
    });
    cargar().catch(function () {});
  }

  window.JMADocumentos = { mount: mount };
})();
