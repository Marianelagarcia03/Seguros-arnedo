/* ==========================================================================
   SegurosArnedo.com — interacciones del sitio (JavaScript sin dependencias)
   - Menú responsive (cierra al elegir opción, con Escape o tocando afuera)
   - Encabezado fijo con estado al desplazarse
   - Enlaces de WhatsApp con mensajes personalizados por producto
   - Formulario de cotización → WhatsApp o correo con los datos cargados
   - Formulario de contacto → /api/contacto (correo + panel) con manejo de errores
   - Animaciones de aparición discretas
   ========================================================================== */
(function () {
  "use strict";

  /* ---------- Origen de la visita (para saber de dónde llegan las cotizaciones) ----------
     Guarda solo fuente/medio/campaña y página de entrada; nunca datos personales.
     Regla "último origen no directo": una visita directa no pisa un origen anterior. */
  (function () {
    try {
      var K = "sa_origen", q = new URLSearchParams(location.search), ref = "";
      try { ref = sessionStorage.getItem("sa_ref") || ""; sessionStorage.removeItem("sa_ref"); } catch (e) {}
      if (!ref && document.referrer) { try { ref = new URL(document.referrer).hostname; } catch (e) {} }
      if (ref === location.hostname) ref = "";
      var src = q.get("utm_source") || "", med = q.get("utm_medium") || "";
      if (!src) {
        if (q.get("gclid")) { src = "google"; med = "cpc"; }
        else if (ref) {
          src = ref.replace(/^(www|l|lm|m)\./, "");
          med = /(^|\.)(google|bing|duckduckgo|yahoo|ecosia)\./.test(ref) ? "organic"
            : /(instagram|facebook|fb)\.com$/.test(ref) ? "social" : "referral";
        }
      }
      var prev = null;
      try { prev = JSON.parse(localStorage.getItem(K) || "null"); } catch (e) {}
      if (!src && prev && Date.now() - prev.t < 90 * 864e5) return;
      localStorage.setItem(K, JSON.stringify({
        s: (src || "(directo)").slice(0, 60), m: (med || "(ninguno)").slice(0, 40),
        c: (q.get("utm_campaign") || "").slice(0, 60), l: location.pathname.slice(0, 120), t: Date.now()
      }));
    } catch (e) {}
  })();

  var CONFIG = {
    whatsapp: "5493515161257", // +54 9 351 516-1257
    email: "",
    defaultMessage: "Hola SegurosArnedo.com, quisiera hacer una consulta.",
    // Google Analytics 4: pegá acá el ID de medición (ej. "G-ABC123XYZ").
    // Vacío = la medición queda desactivada y no se carga ningún script de Google.
    ga4Id: "G-B2FYNW5WKG",
    // Reseñas de Google (Perfil de Empresa). Mientras googleReviewUrl esté vacío,
    // la sección "Lo que dicen nuestros clientes" queda oculta.
    // googleReviewUrl: link "Pedir reseñas" del perfil (ej. "https://g.page/r/XXXX/review").
    // googleProfileUrl: link al perfil en Google Maps (para "Ver todas en Google").
    googleReviewUrl: "https://g.page/r/Ca72rK53OKsXEBM/review",
    googleProfileUrl: "https://www.google.com/maps?cid=1705518970572699310"
  };

  // Reseñas reales copiadas de Google (textuales, con el nombre como figura allí).
  // Ejemplo: { nombre: "María P.", estrellas: 5, fecha: "noviembre 2026", texto: "..." }
  // Si la lista está vacía, solo se muestra el botón para dejar una reseña.
  var REVIEWS = [
    { nombre: "Matias Trigueros", fecha: "noviembre 2026", estrellas: 5, texto: "Excelente persona y muy profesional. Tengo la flota de toda la familia asegurada con el siempre resolviendo cada inconveniente. Muy recomendable!!" },
    { nombre: "Santiago Garcia", fecha: "noviembre 2026", estrellas: 5, texto: "Tengo mi seguro de automóvil con \"Seguros Arnedo.com\"! Desde hace mucho tiempo! Porque siempre tienen la mejor opción en el mercado y además me solucionan cualquier inconveniente! que pueda tener! Son responsables y comprometidos con el cliente!!" },
    { nombre: "Franco Carrizo", fecha: "noviembre 2026", estrellas: 5, texto: "Es increíble el trato profesional que brindan, soy asegurado de hace años y ahora toda mi familia y círculo cercano está con la productora está, además la cotización y cobertura ante los siniestros es la mejor del mercado sin dudas! Cuando la gente hace bien su trabajo se ve reflejado en el crecimiento que tienen, los felicito por el servicio brindado" },
    { nombre: "Gabriel Urquiza", fecha: "diciembre 2026", estrellas: 5, texto: "buena atención y lo más importante siempre disponible" },
    { nombre: "agus chabri", fecha: "diciembre 2026", estrellas: 5, texto: "Totalmente confiable, mucho profesionalismo y resolución rapida" },
    { nombre: "Maximiliano Cordoba", fecha: "noviembre 2026", estrellas: 5, texto: "Excelente servicio y atención. Respondieron todas mis inquietudes con mucha claridad y amabilidad. Muy recomendable" }
  ];

  /* ---------- Medición (GA4) ---------- */
  function track(name, params) {
    if (typeof window.gtag === "function") window.gtag("event", name, params || {});
  }
  if (CONFIG.ga4Id) {
    var s = document.createElement("script");
    s.async = true;
    s.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(CONFIG.ga4Id);
    document.head.appendChild(s);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag("js", new Date());
    window.gtag("config", CONFIG.ga4Id);
  }
  // Clics en WhatsApp, teléfono e Instagram (se registran en toda la web)
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[href]");
    if (!a) return;
    var href = a.getAttribute("href");
    var place = a.className.indexOf("wa-float") > -1 ? "boton_flotante" : (document.body.getAttribute("data-page") || "web");
    if (href.indexOf("wa.me/" + CONFIG.whatsapp) > -1) {
      track("click_whatsapp", { ubicacion: place }); // sin el texto del mensaje: puede tener datos personales
    } else if (href.indexOf("wa.me/") > -1) {
      track("click_whatsapp_aseguradora", { destino: href });
    } else if (href.indexOf("tel:") === 0) {
      track("click_telefono", { numero: href.slice(4), ubicacion: place });
    } else if (href.indexOf("sancristobal.com.ar/pas/") > -1) {
      track("click_cotizar_sancristobal", { ubicacion: place });
    } else if (href.indexOf("instagram.com") > -1) {
      track("click_instagram", { ubicacion: place });
    }
  });

  // Mensajes sugeridos por tipo de seguro (se usan en botones y en el formulario)
  var PRODUCTS = {
    auto: "Seguro de Auto",
    moto: "Seguro de Moto",
    hogar: "Seguro de Hogar",
    vida: "Vida y Accidentes Personales",
    retiro: "Seguro de Retiro",
    comercio: "Integral de Comercio",
    otro: "Otro seguro"
  };

  document.documentElement.classList.add("js");

  function waUrl(message) {
    return "https://wa.me/" + CONFIG.whatsapp + "?text=" + encodeURIComponent(message || CONFIG.defaultMessage);
  }

  /* ---------- Año del footer ---------- */
  document.querySelectorAll("[data-year]").forEach(function (el) {
    el.textContent = String(new Date().getFullYear());
  });

  /* ---------- Encabezado y menú ---------- */
  var header = document.querySelector(".site-header");
  var toggle = document.querySelector(".nav-toggle");
  var menu = document.getElementById("nav-menu");

  function onScroll() {
    if (header) header.classList.toggle("is-scrolled", window.scrollY > 12);
  }
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  function setMenu(open) {
    if (!toggle || !menu) return;
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Cerrar menú" : "Abrir menú");
    menu.classList.toggle("is-open", open);
    header.classList.toggle("is-open", open);
    document.body.classList.toggle("no-scroll", open);
  }

  if (toggle && menu) {
    toggle.addEventListener("click", function () {
      setMenu(toggle.getAttribute("aria-expanded") !== "true");
    });
    menu.addEventListener("click", function (e) {
      if (e.target.closest("a")) setMenu(false);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && toggle.getAttribute("aria-expanded") === "true") {
        setMenu(false);
        toggle.focus();
      }
    });
    document.addEventListener("click", function (e) {
      if (toggle.getAttribute("aria-expanded") === "true" && !header.contains(e.target)) setMenu(false);
    });
    window.addEventListener("resize", function () {
      if (window.innerWidth > 960) setMenu(false);
    });
  }

  /* ---------- WhatsApp: enlaces con mensaje personalizado ----------
     Los enlaces ya traen su href completo en el HTML (funcionan sin JS).
     Con data-wa-msg se puede redefinir el texto desde un solo lugar. */
  document.querySelectorAll("a[data-wa-msg]").forEach(function (a) {
    a.href = waUrl(a.getAttribute("data-wa-msg"));
  });

  /* ---------- Preselección de producto en el formulario ----------
     Enlaces con data-quote="auto" llevan a #cotizar con el seguro elegido. */
  var quoteForm = document.getElementById("quote-form");
  function preselect(key) {
    if (!quoteForm || !key || !PRODUCTS[key]) return;
    var select = quoteForm.querySelector("[name='seguro']");
    if (select) select.value = key;
  }
  document.querySelectorAll("[data-quote]").forEach(function (a) {
    a.addEventListener("click", function () {
      preselect(a.getAttribute("data-quote"));
    });
  });
  var params = new URLSearchParams(window.location.search);
  preselect(params.get("seguro"));

  /* ---------- Validación simple y accesible ---------- */
  function validate(form) {
    var ok = true;
    var first = null;
    form.querySelectorAll("[required], [type='email'], [type='tel']").forEach(function (input) {
      var field = input.closest(".field");
      var error = field ? field.querySelector(".field-error") : null;
      var msg = "";
      var value = input.value.trim();
      if (input.hasAttribute("required") && !value) {
        msg = "Este dato es necesario.";
      } else if (value && input.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)) {
        msg = "Revisá el correo electrónico.";
      } else if (value && input.type === "tel" && value.replace(/\D/g, "").length < 8) {
        msg = "Ingresá un teléfono con código de área.";
      }
      if (field) field.classList.toggle("has-error", !!msg);
      if (error) error.textContent = msg;
      input.setAttribute("aria-invalid", msg ? "true" : "false");
      if (msg) {
        ok = false;
        if (!first) first = input;
      }
    });
    if (first) first.focus();
    return ok;
  }

  function status(form, type, html) {
    var box = form.querySelector(".form-status");
    if (!box) return;
    box.className = "form-status is-visible " + (type === "ok" ? "is-success" : "is-error");
    box.innerHTML = html;
  }

  /* ---------- Formulario de cotización → WhatsApp / correo ---------- */
  if (quoteForm) {
    var buildMessage = function () {
      var data = new FormData(quoteForm);
      var key = data.get("seguro");
      var lines = [
        "Hola SegurosArnedo.com, quiero solicitar una cotización.",
        "",
        "• Seguro: " + (PRODUCTS[key] || key || "-"),
        "• Nombre: " + (data.get("nombre") || "").toString().trim(),
        "• Teléfono: " + (data.get("telefono") || "").toString().trim()
      ];
      var email = (data.get("email") || "").toString().trim();
      var consulta = (data.get("consulta") || "").toString().trim();
      if (email) lines.push("• Email: " + email);
      if (consulta) lines.push("• Consulta: " + consulta);
      return lines.join("\n");
    };

    quoteForm.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!validate(quoteForm)) return;
      var via = (e.submitter && e.submitter.value) || "whatsapp";
      var message = buildMessage();
      track("generate_lead", { formulario: "cotizacion", tipo_seguro: quoteForm.seguro.value, via: via });
      if (via === "email") {
        window.location.href =
          "mailto:" + CONFIG.email +
          "?subject=" + encodeURIComponent("Solicitud de cotización - " + (PRODUCTS[quoteForm.seguro.value] || "Seguro")) +
          "&body=" + encodeURIComponent(message);
        status(quoteForm, "ok", "Abrimos tu aplicación de correo con la consulta lista. Solo falta que la envíes desde ahí.");
      } else {
        var win = window.open(waUrl(message), "_blank", "noopener");
        if (!win) window.location.href = waUrl(message);
        status(quoteForm, "ok", "Abrimos WhatsApp con tu consulta lista. Solo falta tocar <strong>Enviar</strong> en el chat.");
      }
    });
  }

  /* ---------- Formulario de contacto → /api/contacto (correo + panel) ---------- */
  var contactForm = document.getElementById("contact-form");
  if (contactForm) {
    var newContactKey = function () {
      return window.crypto && crypto.randomUUID ? crypto.randomUUID() : "c" + Date.now() + Math.random().toString(36).slice(2, 10);
    };
    var contactKey = newContactKey();
    var siniestroHtml = ' Si tuviste un siniestro, cargá los datos ahora en <a href="./denuncia.html">la página de denuncia</a> para ganar tiempo.';
    var contactFail = function () {
      status(
        contactForm,
        "error",
        'No pudimos enviar el mensaje en este momento. Escribinos por <a href="' +
          waUrl(CONFIG.defaultMessage) +
          '" target="_blank" rel="noopener">WhatsApp</a>.'
      );
    };
    // Vuelta del envío sin JavaScript (?envio=ok|error)
    var envio = new URLSearchParams(window.location.search).get("envio");
    if (envio === "ok") status(contactForm, "ok", "¡Gracias! Recibimos tu mensaje y te vamos a responder a la brevedad.");
    else if (envio === "error") contactFail();

    contactForm.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!validate(contactForm)) return;
      var btn = contactForm.querySelector("[type='submit']");
      var label = btn ? btn.innerHTML : "";
      if (btn) {
        btn.disabled = true;
        btn.textContent = "Enviando…";
      }
      var fd = new FormData(contactForm);
      var data = { idem: contactKey };
      ["nombre", "telefono", "email", "motivo", "consulta", "_gotcha"].forEach(function (k) {
        data[k] = (fd.get(k) || "").toString();
      });
      try {
        var o = JSON.parse(localStorage.getItem("sa_origen") || "null");
        if (o) data.origen = { fuente: o.s, medio: o.m, campania: o.c, entrada: o.l };
      } catch (err) { /* sin origen */ }
      fetch("/api/contacto", {
        method: "POST",
        body: JSON.stringify(data),
        headers: { "Content-Type": "application/json", Accept: "application/json" }
      })
        .then(function (res) {
          return res.json().catch(function () { return {}; }).then(function (body) {
            if (res.status === 422 && body.errors) {
              Object.keys(body.errors).forEach(function (k) {
                var input = contactForm.elements[k];
                var field = input && input.closest ? input.closest(".field") : null;
                if (!field) return;
                field.classList.add("has-error");
                var er = field.querySelector(".field-error");
                if (er) er.textContent = body.errors[k];
                input.setAttribute("aria-invalid", "true");
              });
              status(contactForm, "error", "Revisá los campos marcados en rojo.");
              return;
            }
            if (!res.ok || !body.ok) throw new Error("HTTP " + res.status);
            track("generate_lead", { formulario: "contacto", motivo: data.motivo, origen_fuente: (data.origen && data.origen.fuente) || "" });
            contactForm.reset();
            contactKey = newContactKey();
            status(
              contactForm,
              "ok",
              "¡Gracias! Recibimos tu mensaje y te vamos a responder a la brevedad." +
                (body.motivo === "Tuve un siniestro" ? siniestroHtml : "")
            );
          });
        })
        .catch(contactFail)
        .then(function () {
          if (btn) {
            btn.disabled = false;
            btn.innerHTML = label;
          }
        });
    });
  }

  /* ---------- Chips de productos: resalta la sección visible ---------- */
  var chips = document.querySelectorAll(".chip[href^='#']");
  if (chips.length && "IntersectionObserver" in window) {
    var byId = {};
    chips.forEach(function (c) {
      byId[c.getAttribute("href").slice(1)] = c;
    });
    var spy = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting && byId[entry.target.id]) {
            chips.forEach(function (c) { c.classList.remove("is-active"); });
            byId[entry.target.id].classList.add("is-active");
          }
        });
      },
      { rootMargin: "-45% 0px -50% 0px" }
    );
    Object.keys(byId).forEach(function (id) {
      var section = document.getElementById(id);
      if (section) spy.observe(section);
    });
  }

  /* ---------- Reseñas ---------- */
  (function () {
    var section = document.getElementById("resenas");
    if (!section || !CONFIG.googleReviewUrl) return;
    var STAR = '<svg class="icon" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5l2.94 5.96 6.58.96-4.76 4.64 1.12 6.55L12 17.52l-5.88 3.09 1.12-6.55L2.48 9.42l6.58-.96z"/></svg>';
    function esc(t) {
      var d = document.createElement("div");
      d.textContent = String(t == null ? "" : t);
      return d.innerHTML;
    }
    var write = document.getElementById("review-write");
    write.href = CONFIG.googleReviewUrl;
    if (CONFIG.googleProfileUrl) {
      var all = document.getElementById("review-all");
      all.href = CONFIG.googleProfileUrl;
      all.hidden = false;
    }
    var list = document.getElementById("reviews-list");
    if (REVIEWS.length) {
      list.innerHTML = REVIEWS.map(function (r) {
        var n = Math.max(1, Math.min(5, Math.round(r.estrellas || 5))), stars = "";
        for (var i = 1; i <= 5; i++) stars += i <= n ? STAR : STAR.replace('class="icon"', 'class="icon is-off"');
        return '<li class="reveal"><figure class="review">' +
          '<span class="review-stars" role="img" aria-label="' + n + ' de 5 estrellas">' + stars + '</span>' +
          '<blockquote>“' + esc(r.texto) + '”</blockquote>' +
          '<figcaption><strong>' + esc(r.nombre) + '</strong><span>' + esc(r.fecha ? "Google · " + r.fecha : "Reseña de Google") + '</span></figcaption>' +
          '</figure></li>';
      }).join("");
      list.hidden = false;
    }
    section.hidden = false;
    section.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest("#review-write, #review-all");
      if (a) track(a.id === "review-write" ? "click_dejar_resena" : "click_ver_resenas", { ubicacion: "inicio" });
    });
  })();

  /* ---------- Animaciones de aparición ---------- */
  var reveals = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            io.unobserve(entry.target);
          }
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }
    );
    reveals.forEach(function (el) { io.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add("is-visible"); });
  }
})();
