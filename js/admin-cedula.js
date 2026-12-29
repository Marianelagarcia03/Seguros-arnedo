/* Panel privado · Datos del vehículo — SegurosArnedo.com.
   Recuadro debajo de los datos del tomador con lo que se lee de la foto de la
   cédula (js/lector-cedula.js). Se lee sola la primera vez que se abre la
   solicitud y queda guardada; los datos se pueden corregir y copiar. */
(function () {
  "use strict";

  var P = function () { return window.JMAPanel; };
  var ES_CEDULA = /c[eé]dula|tarjeta\s+(verde|del\s+(auto|veh))/i, ES_DORSO = /dorso|reverso|atr[aá]s/i;

  function camposDe(s) { return (s.campos || []).reduce(function (a, sec) { return a.concat(sec.fields); }, []); }

  // La foto del frente de la cédula, si la solicitud la tiene.
  function buscar(s) {
    var f = camposDe(s).filter(function (c) {
      var t = c.label + " " + c.id.replace(/_/g, " ");
      return (s.files || {})[c.id] && ES_CEDULA.test(t) && !ES_DORSO.test(t) && !/azul|identidad/i.test(t);
    })[0];
    return f ? s.files[f.id][0] : null;
  }
  // Va después de la sección del tomador (o de la primera, si no hay una).
  function seccionTomador(s) {
    var i = (s.campos || []).findIndex(function (sec) { return /tomador|asegurado|titular/i.test(sec.title); });
    if (i < 0) i = (s.campos || []).findIndex(function (sec) { return sec.fields.some(function (f) { return f.type === "dni"; }); });
    return Math.max(0, i);
  }

  function mount(box, s, foto, src) {
    if (!box) return;
    var p = P(), esc = p.esc, L = window.LectorCedula, ruta = "/respuestas/" + encodeURIComponent(s.id) + "/cedula";
    var legible = /^image\/(jpeg|png|webp)$/.test(foto.type), ocupado = false;

    function cabecera(sub) { return '<h2 class="ad-h2">Datos del vehículo</h2><p class="ad-muted ad-small">' + sub + "</p>"; }

    function dibujar(c) {
      var n = Object.keys(c.datos).length;
      var texto = c.confirmado ? "Leídos de la cédula y revisados por vos."
        : n ? "Leídos automáticamente de la foto de la cédula. <b>Comparalos con la foto antes de emitir</b>: los marcados en amarillo son los más dudosos."
        : "No se pudieron leer los datos: la foto puede estar borrosa o cortada. Podés completarlos a mano o pedir otra foto.";
      box.innerHTML = cabecera(texto) + '<div class="cd-wrap"><a class="cd-foto" href="' + src + '" target="_blank" rel="noopener" title="Abrir la foto en grande"><img src="' + src + '" alt="Cédula del vehículo, frente"></a>' +
        '<form class="cd-campos" autocomplete="off">' + L.CAMPOS.map(function (f) {
          var v = c.datos[f.id] || "", rev = !c.confirmado && c.revisar.indexOf(f.id) >= 0;
          return '<div class="cd-campo' + (rev ? " is-revisar" : "") + '"><label for="cd-' + f.id + '">' + esc(f.label) + (rev ? " <em>revisar</em>" : "") + '</label><div><input id="cd-' + f.id + '" name="' + f.id + '" maxlength="90" spellcheck="false" placeholder="No se leyó" value="' + esc(v) + '"><button type="button" class="ad-btn ad-btn--sm" data-cd="' + f.id + '" aria-label="Copiar ' + esc(f.label) + '">Copiar</button></div></div>';
        }).join("") + '<div class="cd-acciones"><button type="submit" class="btn btn-primary btn-sm">Guardar datos revisados</button><button type="button" class="ad-btn" data-todo>Copiar todo</button>' + (legible ? '<button type="button" class="ad-btn" data-releer>Volver a leer</button>' : "") + "</div></form></div>";

      var form = box.querySelector("form");
      function valores() { var o = {}; L.CAMPOS.forEach(function (f) { o[f.id] = form.elements[f.id].value.trim(); }); return o; }
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        guardar({ fileId: foto.id, datos: valores(), confirmado: true }).then(function (r) { if (r.ok) { p.toast("Datos del vehículo guardados."); dibujar(r.cedula); } else p.toast(r.error, true); }).catch(function () {});
      });
      form.addEventListener("click", function (e) {
        var b = e.target.closest("button"); if (!b) return;
        var uno = b.getAttribute("data-cd"), v = valores();
        if (uno) { if (v[uno]) p.copy(v[uno]).then(function () { p.toast("Copiado."); }); }
        else if (b.hasAttribute("data-todo")) p.copy(L.CAMPOS.filter(function (f) { return v[f.id]; }).map(function (f) { return f.label + ": " + v[f.id]; }).join("\n")).then(function () { p.toast("Datos copiados."); });
        else if (b.hasAttribute("data-releer")) {
          if (!c.confirmado) { leer(); return; }
          p.modal({ title: "¿Volver a leer la cédula?", html: "Se reemplazan los datos que ya revisaste por los que se lean de la foto.", ok: "Volver a leer" }).then(function (y) { if (y) leer(); });
        }
      });
    }

    function guardar(datos) { return p.api("POST", ruta, datos); }

    function leer() {
      if (ocupado) return;
      ocupado = true;
      box.innerHTML = cabecera("Se leen de la foto de la cédula. Tarda unos segundos.") + '<p class="cd-estado" role="status"><span class="cd-giro" aria-hidden="true"></span><span></span></p>';
      var est = box.querySelector(".cd-estado span:last-child");
      fetch(src, { credentials: "same-origin" }).then(function (r) { if (!r.ok) throw new Error("foto"); return r.blob(); })
        .then(function (b) { return L.leer(b, function (t) { est.textContent = t; }); })
        .then(function (r) {
          var ids = Object.keys(r), c = { fileId: foto.id, datos: {}, revisar: ids.filter(function (k) { return r[k].revisar; }), confirmado: false };
          ids.forEach(function (k) { c.datos[k] = r[k].valor; });
          if (!box.isConnected) return ids.length ? guardar(c) : null;
          dibujar(c);
          // Si no se leyó nada no se guarda, así se vuelve a intentar la próxima vez.
          return ids.length ? guardar(c).then(function (g) { if (!g.ok) p.toast(g.error, true); }) : null;
        })
        .catch(function (e) {
          if (e && e.message === "401") return;
          if (!box.isConnected) return;
          dibujar({ datos: {}, revisar: [], confirmado: false });
          p.toast("No se pudo leer la cédula. Probá con «Volver a leer».", true);
        }).then(function () { ocupado = false; });
    }

    if (s.cedula && s.cedula.fileId === foto.id) dibujar(s.cedula);
    else if (legible) leer();
    else dibujar({ datos: {}, revisar: [], confirmado: false });
  }

  window.JMACedula = { buscar: buscar, seccionTomador: seccionTomador, mount: mount };
})();
