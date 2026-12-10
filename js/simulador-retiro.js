/* ==========================================================================
   SegurosArnedo.com — Simulador de seguro de retiro (pages/seguro-de-retiro-cordoba.html)
   - Calcula al instante los años de ahorro y el total aportado (sin rendimientos)
   - Envía la simulación a /api/cotizacion (tipo "retiro"): llega por correo a JMA
     y queda en el panel; el cliente recibe copia si dejó su correo
   - Después del envío, botón para mandar el resumen por WhatsApp
   ========================================================================== */
(function () {
  "use strict";

  var form = document.getElementById("retiro-form");
  if (!form) return;

  var WHATSAPP = "5493515161257";
  var ENDPOINT = form.getAttribute("action") || "/api/cotizacion";
  var $ = function (id) { return document.getElementById(id); };
  var edadR = $("r-edad"), aporteR = $("r-aporte-rango"), aporteN = $("r-aporte"), nac = $("r-nacimiento");
  var statusBox = $("retiro-status"), submitBtn = $("retiro-submit"), okPanel = $("retiro-ok");
  var sending = false, resumen = "", ref = "";
  var idem = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : "r" + Date.now() + Math.random().toString(36).slice(2, 10);

  function digits(v) { return String(v || "").replace(/\D/g, ""); }
  function pesos(n) { return "$ " + Number(n).toLocaleString("es-AR", { maximumFractionDigits: 0 }); }
  function edadDe(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return NaN;
    var p = iso.split("-").map(Number), t = new Date();
    var a = t.getFullYear() - p[0];
    if (t.getMonth() + 1 < p[1] || (t.getMonth() + 1 === p[1] && t.getDate() < p[2])) a--;
    return a;
  }
  function radio(name) {
    var r = form.querySelector("input[name='" + name + "']:checked");
    return r ? r.value : "";
  }

  /* ---------- Cálculo en vivo ---------- */
  function actualizar() {
    var er = parseInt(edadR.value, 10);
    var ap = parseInt(digits(aporteN.value), 10) || 0;
    var edad = edadDe(nac.value);
    $("r-edad-valor").textContent = er + " años";
    var anios = edad >= 18 && er > edad ? er - edad : 0;
    $("r-anios").textContent = anios ? anios + (anios === 1 ? " año" : " años") : "—";
    $("r-total").textContent = anios && ap ? pesos(ap * 12 * anios) : "—";
    $("r-mensual").textContent = ap ? pesos(ap) : "—";
  }
  edadR.addEventListener("input", actualizar);
  nac.addEventListener("change", actualizar);
  nac.addEventListener("input", actualizar);
  aporteR.addEventListener("input", function () { aporteN.value = Number(aporteR.value).toLocaleString("es-AR"); actualizar(); });
  aporteN.addEventListener("input", function () {
    var n = parseInt(digits(aporteN.value), 10) || 0;
    aporteN.value = n ? n.toLocaleString("es-AR") : "";
    if (n >= +aporteR.min && n <= +aporteR.max) aporteR.value = n;
    actualizar();
  });
  aporteN.value = Number(aporteR.value).toLocaleString("es-AR");
  actualizar();

  /* ---------- Errores ---------- */
  function setError(name, msg) {
    var el = form.querySelector("[data-for='" + name + "']");
    if (!el) return;
    var box = el.closest(".field, .choice");
    if (box) box.classList.toggle("has-error", !!msg);
    el.textContent = msg || "";
  }
  form.addEventListener("input", function (ev) {
    var t = ev.target, n = t.name === "retiro_aporte" || t.id === "r-aporte-rango" ? "retiro_aporte" : t.name;
    if (n) setError(n, "");
    if (t.name === "retiro_nacimiento") setError("retiro_edad", "");
  });
  form.addEventListener("change", function (ev) { if (ev.target.name) setError(ev.target.name, ""); });
  function clearErrors() { form.querySelectorAll("[data-for]").forEach(function (e) { setError(e.getAttribute("data-for"), ""); }); }
  function status(msg, tipo) {
    statusBox.className = "form-status" + (msg ? " is-visible is-" + tipo : "");
    statusBox.textContent = msg || "";
  }

  function validar(d) {
    var e = {};
    if (!d.retiro_nombre) e.retiro_nombre = "Completá tu nombre y apellido.";
    if (!d.retiro_sexo) e.retiro_sexo = "Elegí una opción.";
    var edad = edadDe(d.retiro_nacimiento);
    if (!(edad >= 18 && edad <= 75)) e.retiro_nacimiento = "Revisá la fecha de nacimiento (entre 18 y 75 años).";
    else if (+d.retiro_edad <= edad) e.retiro_edad = "La edad de retiro tiene que ser mayor que tu edad actual.";
    if (!(+d.retiro_aporte >= 1000)) e.retiro_aporte = "Indicá cuánto querés ahorrar por mes.";
    if (digits(d.telefono).length < 8) e.telefono = "Ingresá un celular válido, con código de área.";
    if (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email)) e.email = "Revisá el correo electrónico.";
    return e;
  }

  function waUrl() {
    var txt = resumen || ("Hola SegurosArnedo.com, quiero mi propuesta de seguro de retiro" + (ref ? " (" + ref + ")" : "") + ".");
    return "https://wa.me/" + WHATSAPP + "?text=" + encodeURIComponent(txt);
  }
  document.querySelectorAll("[data-retiro-wa]").forEach(function (b) {
    b.addEventListener("click", function () {
      if (typeof window.gtag === "function") window.gtag("event", "click_whatsapp", { ubicacion: "simulador_retiro", tipo_seguro: "retiro" });
      window.open(waUrl(), "_blank", "noopener");
    });
  });

  form.addEventListener("submit", function (ev) {
    ev.preventDefault();
    if (sending) return;
    clearErrors();
    status("");
    var d = {
      tipo: "retiro",
      retiro_nombre: form.elements.retiro_nombre.value.trim(),
      retiro_sexo: radio("retiro_sexo"),
      retiro_nacimiento: nac.value,
      retiro_edad: String(edadR.value),
      retiro_aporte: digits(aporteN.value),
      retiro_compania: radio("retiro_compania") || "comparar",
      telefono: form.elements.telefono.value.trim(),
      email: form.elements.email.value.trim(),
      sitio_web: form.elements.sitio_web.value,
      idem: idem
    };
    try {
      var o = JSON.parse(localStorage.getItem("sa_origen") || "null");
      if (o) d.origen = { fuente: o.s, medio: o.m, campania: o.c, entrada: o.l };
    } catch (e) {}
    var errs = validar(d);
    if (Object.keys(errs).length) {
      Object.keys(errs).forEach(function (k) { setError(k, errs[k]); });
      status("Revisá los campos marcados en rojo.", "error");
      var first = form.querySelector(".has-error input");
      if (first) first.focus();
      return;
    }
    sending = true;
    submitBtn.disabled = true;
    submitBtn.querySelector(".btn-text").textContent = "Enviando…";
    fetch(ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(d) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { status: r.status, j: j }; }); })
      .then(function (res) {
        if (res.status === 200 && res.j.ok) {
          ref = res.j.ref || "";
          resumen = res.j.resumen || "";
          if (ref) { $("retiro-ref").hidden = false; $("retiro-ref").querySelector("strong").textContent = ref; }
          form.hidden = true;
          okPanel.hidden = false;
          okPanel.focus();
          if (typeof window.gtag === "function") window.gtag("event", "generate_lead", { formulario: "simulador_retiro", tipo_seguro: "retiro", origen_fuente: (d.origen && d.origen.fuente) || "", origen_medio: (d.origen && d.origen.medio) || "" });
          return;
        }
        if (res.status === 422 && res.j.errors) Object.keys(res.j.errors).forEach(function (k) { setError(k, res.j.errors[k]); });
        throw new Error(res.j.message || "No pudimos enviar la simulación.");
      })
      .catch(function (err) {
        status((err && err.message ? err.message : "No pudimos enviar la simulación.") + " Podés enviárnosla por WhatsApp.", "error");
        $("retiro-wa-alt").hidden = false;
      })
      .then(function () {
        sending = false;
        submitBtn.disabled = false;
        submitBtn.querySelector(".btn-text").textContent = "Quiero mi propuesta";
      });
  });
})();
