/* Lector de la cédula del vehículo (tarjeta verde) — SegurosArnedo.com.
   Lee la foto en este mismo navegador, con Tesseract (js/vendor/tesseract):
   la imagen no se manda a ningún servicio externo.
   LectorCedula.interpretar(palabras) es puro y se prueba sin navegador. */
(function (root) {
  "use strict";

  var CAMPOS = [
    { id: "dominio", label: "Patente (dominio)" }, { id: "marca", label: "Marca" }, { id: "modelo", label: "Modelo" },
    { id: "tipo", label: "Tipo" }, { id: "anio", label: "Año" }, { id: "motor", label: "N.º de motor" },
    { id: "chasis", label: "N.º de chasis" }, { id: "uso", label: "Uso" }, { id: "titular", label: "Titular" },
    { id: "documento", label: "DNI / CUIT del titular" }
  ];

  var MARCAS = ("ALFA ROMEO|AUDI|BAIC|BAJAJ|BENELLI|BMW|BYD|CHERY|CHEVROLET|CHRYSLER|CITROEN|CORVEN|DAEWOO|DAIHATSU|DODGE|DS|FIAT|FORD|FOTON|GEELY|GILERA|GREAT WALL|GUERRERO|GWM|HARLEY DAVIDSON|HAVAL|HERO|HONDA|HYUNDAI|ISUZU|IVECO|JAC|JAGUAR|JEEP|JETOUR|KAWASAKI|KELLER|KIA|KTM|KYMCO|LAND ROVER|LEXUS|LIFAN|MAZDA|MERCEDES BENZ|MINI|MITSUBISHI|MONDIAL|MOTOMEL|NISSAN|PEUGEOT|PIAGGIO|PORSCHE|RAM|RENAULT|ROVER|ROYAL ENFIELD|SCANIA|SEAT|SMART|SSANGYONG|SUBARU|SUZUKI|SYM|TOYOTA|TRIUMPH|TVS|VESPA|VOLKSWAGEN|VOLVO|YAMAHA|ZANELLA|ZONGSHEN").split("|");

  function norm(s) { return String(s || "").toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }
  function soloLN(s) { return norm(s).replace(/[^A-Z0-9]/g, ""); }
  function dist(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 9;
    var p = [], i, j, q;
    for (j = 0; j <= b.length; j++) p[j] = j;
    for (i = 1; i <= a.length; i++) {
      q = [i];
      for (j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      p = q;
    }
    return p[b.length];
  }
  function parece(t, w) { return t === w || (w.length >= 5 && dist(t, w) <= 1); }

  // ---------- Correcciones según el formato de cada dato ----------
  var A_LETRA = { "0": "O", "1": "I", "2": "Z", "5": "S", "8": "B", "6": "G", "4": "A" };
  var A_NUM = { O: "0", Q: "0", D: "0", I: "1", L: "1", Z: "2", S: "5", B: "8", G: "6", A: "4", T: "7" };
  // L = letra, N = número. Autos: AA123BB y AAA123. Motos: A123BCD y 123ABC.
  var FORMATOS = ["LLNNNLL", "LNNNLLL", "LLLNNN", "NNNLLL"];
  function patente(raw) {
    var t = soloLN(raw), mejor = null;
    FORMATOS.forEach(function (f) {
      if (t.length !== f.length) return;
      var out = "", cambios = 0;
      for (var i = 0; i < f.length; i++) {
        var c = t[i], num = /\d/.test(c);
        if (f[i] === "L" && num) { c = A_LETRA[c]; cambios++; }
        if (f[i] === "N" && !num) { c = A_NUM[c]; cambios++; }
        if (!c) return;
        out += c;
      }
      if (cambios <= 2 && (!mejor || cambios < mejor.cambios)) mejor = { valor: out, cambios: cambios };
    });
    return mejor;
  }
  // Un chasis moderno tiene 17 caracteres y nunca lleva I, O ni Q.
  function chasis(raw) {
    var t = soloLN(raw);
    return t.length === 17 ? t.replace(/[OQ]/g, "0").replace(/I/g, "1") : t;
  }
  function esVin(t) { return /^[A-HJ-NPR-Z0-9]{17}$/.test(t) && /\d{4}$/.test(t) && /[A-Z]/.test(t); }
  function marcaConocida(texto) {
    var t = norm(texto).replace(/[^A-Z0-9]+/g, " ").trim(), hit = "";
    if (!t) return "";
    MARCAS.forEach(function (m) {
      if ((" " + t + " ").indexOf(" " + m + " ") >= 0 && m.length > hit.length) hit = m;
    });
    if (!hit) t.split(" ").forEach(function (w) { MARCAS.forEach(function (m) { if (!hit && m.length >= 5 && w.length >= 5 && dist(w, m) <= 1) hit = m; }); });
    return hit;
  }

  // ---------- Etiquetas impresas en la cédula ----------
  var UNION = /^(N|NO|NRO|NUM|NUMERO|DE|DEL|LA|EL|N0|NE|Y)$/;
  function etiqueta(toks, i) {
    var t = function (k) { return toks[k] ? toks[k].n : ""; };
    var fin = function (k) { while (toks[k] && (UNION.test(toks[k].n) || !toks[k].n)) k++; return k; };
    var a = t(i), j;
    if (!a) return null;
    if (parece(a, "MARCA")) {
      j = fin(i + 1);
      if (parece(t(j), "MOTOR") || parece(t(j), "CHASIS") || parece(t(j), "CUADRO")) return { id: "_otro", fin: fin(j + 1) };
      return { id: "marca", fin: i + 1 };
    }
    if (parece(a, "MOTOR") || parece(a, "CHASIS") || parece(a, "CUADRO")) {
      j = fin(i + 1);
      if (parece(t(j), "MARCA")) return { id: "_otro", fin: j + 1 };
      return { id: parece(a, "MOTOR") ? "motor" : "chasis", fin: j };
    }
    if (UNION.test(a) && !/^(Y|LA|EL)$/.test(a)) {
      j = fin(i);
      if (parece(t(j), "MOTOR")) return { id: "motor", fin: j + 1 };
      if (parece(t(j), "CHASIS") || parece(t(j), "CUADRO")) return { id: "chasis", fin: j + 1 };
      return null;
    }
    if (parece(a, "DOMINIO") || parece(a, "PATENTE")) return { id: "dominio", fin: i + 1 };
    if (a === "ANO" || a === "AN0") return { id: "anio", fin: parece(t(i + 1), "MODELO") ? i + 2 : i + 1 };
    if (parece(a, "MODELO")) return t(i + 1) === "ANO" ? { id: "anio", fin: i + 2 } : { id: "modelo", fin: i + 1 };
    if (a === "TIPO") return { id: "tipo", fin: i + 1 };
    if (a === "USO") return { id: "uso", fin: i + 1 };
    if (parece(a, "TITULAR")) return { id: "titular", fin: i + 1 };
    if (parece(a, "APELLIDO")) { j = i + 1; while (/^(Y|O|NOMBRE|NOMBRES|DENOMINACION|S)$/.test(t(j))) j++; return { id: "titular", fin: j }; }
    if (a === "DNI" || a === "CUIT" || a === "CUIL" || a === "DOCUMENTO") { j = i + 1; while (/^(DNI|CUIT|CUIL|N|NRO|NO|O)$/.test(t(j))) j++; return { id: "documento", fin: j }; }
    if (parece(a, "VENCIMIENTO") || a === "VTO" || parece(a, "DOMICILIO") || parece(a, "REGISTRO") || parece(a, "SECCIONAL") || parece(a, "EXPEDICION") || parece(a, "EMISION") || parece(a, "CONTROL")) return { id: "_otro", fin: i + 1 };
    return null;
  }

  function renglones(palabras) {
    var ws = palabras.map(function (w) {
      return { t: String(w.text || "").trim(), n: soloLN(w.text), x0: w.x0, x1: w.x1, y0: w.y0, y1: w.y1, c: w.conf == null ? 100 : w.conf };
    }).filter(function (w) { return w.t && w.y1 > w.y0 && (w.n || w.t === "-"); });
    // «DOMINIO:AB123CD» viene pegado: se separa en etiqueta y dato.
    ws = ws.reduce(function (acc, w) {
      var m = w.t.match(/^([A-Za-zÁÉÍÓÚÑáéíóúñ°º.]{3,}):(.+)$/);
      if (!m) { acc.push(w); return acc; }
      var x = w.x0 + (w.x1 - w.x0) * (m[1].length + 1) / w.t.length;
      acc.push({ t: m[1], n: soloLN(m[1]), x0: w.x0, x1: x, y0: w.y0, y1: w.y1, c: w.c }, { t: m[2], n: soloLN(m[2]), x0: x, x1: w.x1, y0: w.y0, y1: w.y1, c: w.c });
      return acc;
    }, []);
    ws.sort(function (a, b) { return (a.y0 + a.y1) - (b.y0 + b.y1); });
    var filas = [];
    ws.forEach(function (w) {
      var cy = (w.y0 + w.y1) / 2, h = w.y1 - w.y0;
      var f = filas.filter(function (r) { return Math.abs(r.cy - cy) < 0.5 * Math.min(r.h, h * 1.6); }).pop();
      if (f) { f.w.push(w); f.cy = (f.cy * (f.w.length - 1) + cy) / f.w.length; f.h = Math.max(f.h, h); } else filas.push({ cy: cy, h: h, w: [w] });
    });
    filas.sort(function (a, b) { return a.cy - b.cy; });
    filas.forEach(function (f) { f.w.sort(function (a, b) { return a.x0 - b.x0; }); });
    return filas;
  }

  // Corta en el primer hueco grande: lo que sigue es de otra columna.
  function hastaHueco(toks) {
    for (var i = 1; i < toks.length; i++) if (toks[i].x0 - toks[i - 1].x1 > 1.8 * Math.max(toks[i].y1 - toks[i].y0, toks[i - 1].y1 - toks[i - 1].y0)) return toks.slice(0, i);
    return toks;
  }

  function limpiar(id, toks) {
    toks = hastaHueco(toks);
    var txt = toks.map(function (w) { return w.t; }).join(" ").replace(/^[\s:.,;|_=\-—*'"]+|[\s:;|_=\-—*'",]+$/g, "").replace(/\s+/g, " ").toUpperCase();
    if (!txt) return null;
    var m;
    switch (id) {
      case "dominio":
        var cand = [txt].concat(toks.map(function (w) { return w.t; }));
        for (var i = 0; i < cand.length; i++) { m = patente(cand[i]); if (m) return { valor: m.valor, seguro: m.cambios === 0 }; }
        return null;
      case "chasis":
        var partes = toks.filter(function (w) { return w.n.length >= 5 && /\d/.test(w.n); });
        m = chasis(partes.length ? partes.map(function (w) { return w.t; }).join("") : txt);
        if (toks.length > 1 && !esVin(m)) toks.forEach(function (w) { var c = chasis(w.t); if (esVin(c)) m = c; });
        return m.length >= 6 && /\d/.test(m) ? { valor: m, seguro: esVin(m) } : null;
      case "motor":
        m = txt.replace(/[^A-Z0-9*\-\/ ]/g, "").trim();
        return m.replace(/[^A-Z0-9]/g, "").length >= 5 && /\d/.test(m) ? { valor: m, seguro: null } : null;
      case "anio":
        m = txt.match(/\b(19[5-9]\d|20[0-4]\d)\b/);
        return m ? { valor: m[1], seguro: true } : null;
      case "documento":
        m = txt.replace(/\D/g, "");
        return m.length === 7 || m.length === 8 || m.length === 11 ? { valor: m, seguro: null } : null;
      case "marca":
        m = marcaConocida(txt);
        if (m) return { valor: m, seguro: true };
        return /[A-Z]{2,}/.test(norm(txt)) ? { valor: txt.slice(0, 40), seguro: false } : null;
      case "titular":
        return /[A-ZÑ]{2,}[ ,]+[A-ZÑ]{2,}/.test(norm(txt)) ? { valor: txt.slice(0, 90), seguro: null } : null;
      default:
        return txt.replace(/[^A-Z0-9ÁÉÍÓÚÜÑ]/g, "").length >= 2 ? { valor: txt.slice(0, 90), seguro: null } : null;
    }
  }

  // palabras: [{ text, conf, x0, y0, x1, y1 }] → { campo: { valor, conf, seguro } }
  function interpretar(palabras) {
    var filas = renglones(palabras), out = {}, etiquetas = 0;
    function poner(id, r, toks) {
      if (!r || id === "_otro") return;
      var conf = toks.length ? toks.reduce(function (a, w) { return a + w.c; }, 0) / toks.length : 0;
      if (!out[id] || (r.seguro && !out[id].seguro)) out[id] = { valor: r.valor, conf: Math.round(conf), seguro: r.seguro };
    }
    filas.forEach(function (f) {
      f.et = [];
      for (var i = 0; i < f.w.length;) { var e = etiqueta(f.w, i); if (e) { f.et.push({ id: e.id, ini: i, fin: e.fin }); i = Math.max(e.fin, i + 1); } else i++; }
      etiquetas += f.et.filter(function (e) { return e.id !== "_otro"; }).length;
    });
    filas.forEach(function (f, fi) {
      f.et.forEach(function (e, k) {
        var prox = f.et[k + 1];
        var der = f.w.slice(e.fin, prox ? prox.ini : f.w.length).filter(function (w) { return w.n; });
        var r = der.length ? limpiar(e.id, der) : null;
        if (r) { poner(e.id, r, der); return; }
        // Sin dato al lado: se busca en los renglones de abajo, en la misma columna.
        var x0 = f.w[e.ini].x0 - f.h * 1.5, x1 = prox ? f.w[prox.ini].x0 - f.h * 0.5 : Infinity;
        for (var g = fi + 1; g < Math.min(filas.length, fi + 3); g++) {
          var q = filas[g];
          if (q.cy - f.cy > 5 * Math.max(f.h, q.h)) break;
          if (q.et.some(function (z) { var x = q.w[z.ini].x0; return x >= x0 && x < x1; })) break;
          var ab = q.w.filter(function (w) { var c = w.x0; return c >= x0 && c < x1; });
          r = ab.length ? limpiar(e.id, ab) : null;
          if (r) { poner(e.id, r, ab); return; }
        }
      });
    });
    // Respaldo por formato, aunque la etiqueta no se haya leído.
    filas.forEach(function (f) {
      f.w.forEach(function (w, i) {
        if (!out.chasis || !out.chasis.seguro) { var c = chasis(w.t); if (esVin(c)) out.chasis = { valor: c, conf: Math.round(w.c), seguro: true }; }
        if (!out.dominio) {
          for (var n = 1; n <= 3; n++) {
            var g = f.w.slice(i, i + n); if (g.length < n) break;
            var t = g.map(function (z) { return z.n; }).join(""), p = patente(t);
            if (p && p.cambios === 0) { out.dominio = { valor: p.valor, conf: Math.round(w.c), seguro: n === 1 ? null : false }; break; }
          }
        }
      });
      if (!out.marca) { var m = marcaConocida(f.w.map(function (w) { return w.t; }).join(" ")); if (m) out.marca = { valor: m, conf: 60, seguro: null }; }
    });
    return { datos: out, etiquetas: etiquetas };
  }

  function puntos(r) {
    return Object.keys(r.datos).reduce(function (a, k) { var d = r.datos[k]; return a + (d.seguro === true ? 3 : d.seguro === false ? 0.5 : 1); }, 0) + r.etiquetas * 0.5;
  }

  // Junta varias lecturas: gana el valor más repetido y, si empatan, el más confiable.
  function juntar(lecturas) {
    var out = {};
    CAMPOS.forEach(function (c) {
      var v = {};
      lecturas.forEach(function (l) {
        var d = l.datos[c.id]; if (!d) return;
        var k = v[d.valor] = v[d.valor] || { valor: d.valor, n: 0, peso: 0, seguro: null };
        k.n++; k.peso += (d.seguro === true ? 100 : d.seguro === false ? 0 : 40) + d.conf;
        if (d.seguro === true) k.seguro = true; else if (d.seguro === false && k.seguro === null) k.seguro = false;
      });
      var vs = Object.keys(v).map(function (k) { return v[k]; }).sort(function (a, b) { return b.peso - a.peso; });
      if (!vs.length) return;
      // El número de motor no tiene un formato fijo que permita comprobarlo: siempre se revisa.
      var g = vs[0], coinciden = c.id !== "motor" && vs.length === 1 && g.n >= (g.seguro === true ? 2 : lecturas.length);
      out[c.id] = { valor: g.valor, revisar: !(coinciden && g.seguro !== false && g.peso / g.n >= 100) };
    });
    return out;
  }

  // ---------- Imagen ----------
  // Deja el texto negro y borra el fondo de color de la cédula.
  function preparar(img, giro, lado) {
    var k = lado / Math.max(img.width, img.height), w = Math.round(img.width * k), h = Math.round(img.height * k);
    var de = Math.round(giro / 90) % 2 !== 0, c = document.createElement("canvas");
    c.width = de ? h : w; c.height = de ? w : h;
    var x = c.getContext("2d", { willReadFrequently: true });
    x.imageSmoothingQuality = "high"; x.fillStyle = "#777"; x.fillRect(0, 0, c.width, c.height);
    x.translate(c.width / 2, c.height / 2); x.rotate(giro * Math.PI / 180);
    x.drawImage(img, -w / 2, -h / 2, w, h);
    x.setTransform(1, 0, 0, 1, 0, 0);
    var W = c.width, H = c.height, im = x.getImageData(0, 0, W, H), d = im.data, n = W * H, g = new Uint8Array(n), i, y, z;
    for (i = 0; i < n; i++) g[i] = Math.max(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
    // Promedio local (imagen integral) para compensar sombras y reflejos.
    var S = new Float64Array((W + 1) * (H + 1)), R = Math.round(Math.max(W, H) / 45);
    for (y = 0; y < H; y++) { var s = 0; for (z = 0; z < W; z++) { s += g[y * W + z]; S[(y + 1) * (W + 1) + z + 1] = S[y * (W + 1) + z + 1] + s; } }
    for (y = 0; y < H; y++) for (z = 0; z < W; z++) {
      var a = Math.max(0, z - R), b = Math.min(W, z + R + 1), e = Math.max(0, y - R), f = Math.min(H, y + R + 1);
      var m = (S[f * (W + 1) + b] - S[e * (W + 1) + b] - S[f * (W + 1) + a] + S[e * (W + 1) + a]) / ((b - a) * (f - e));
      var v = (g[y * W + z] / (m || 1) - 0.45) * 460;
      i = (y * W + z) * 4; d[i] = d[i + 1] = d[i + 2] = v < 0 ? 0 : v > 255 ? 255 : v; d[i + 3] = 255;
    }
    x.putImageData(im, 0, 0);
    return c;
  }

  var BASE = "/js/vendor/tesseract/", motor = null;
  function script() {
    if (root.Tesseract) return Promise.resolve();
    return new Promise(function (ok, no) {
      var s = document.createElement("script"); s.src = BASE + "tesseract.min.js";
      s.onload = ok; s.onerror = function () { s.remove(); no(new Error("motor")); };
      document.head.appendChild(s);
    });
  }
  function iniciar() {
    if (!motor) {
      motor = script().then(function () {
        return root.Tesseract.createWorker("spa", 1, { workerPath: BASE + "worker.min.js", workerBlobURL: false, corePath: BASE + "tesseract-core-simd-lstm.wasm.js", langPath: BASE.slice(0, -1), gzip: true });
      });
      motor.catch(function () { motor = null; });
    }
    return motor;
  }

  // Una foto muy borrosa puede trabar el lector: se corta y se avisa.
  function conLimite(w, tarea) {
    var t;
    return Promise.race([tarea, new Promise(function (ok, no) {
      t = setTimeout(function () { motor = null; w.terminate(); no(new Error("tiempo")); }, 25000);
    })]).then(function (r) { clearTimeout(t); return r; }, function (e) { clearTimeout(t); throw e; });
  }

  function leerUna(w, lienzo, psm) {
    return w.setParameters({ tessedit_pageseg_mode: psm, user_defined_dpi: "200" }).then(function () { return conLimite(w, w.recognize(lienzo)); }).then(function (r) {
      // Inclinación de la foto, según los renglones más largos.
      var ang = (r.data.lines || []).map(function (l) { var b = l.baseline; return { a: Math.atan2(b.y1 - b.y0, b.x1 - b.x0), p: b.x1 - b.x0, c: l.confidence }; })
        .filter(function (l) { return l.c > 50 && l.p > lienzo.width / 12 && Math.abs(l.a) < 0.3; }).sort(function (a, b) { return a.a - b.a; });
      var t = ang.length ? ang[ang.length >> 1].a : 0, co = Math.cos(-t), se = Math.sin(-t);
      var ps = (r.data.words || []).map(function (p) {
        var b = p.bbox, cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, X = cx * co - cy * se, Y = cx * se + cy * co;
        var w = (b.x1 - b.x0) / 2, h = Math.max(4, (b.y1 - b.y0) / 2 - w * Math.abs(Math.tan(t)));
        return { text: p.text, conf: p.confidence, x0: X - w, x1: X + w, y0: Y - h, y1: Y + h };
      });
      var out = interpretar(ps);
      out.grados = t * 180 / Math.PI;
      return out;
    });
  }

  // blob de la foto → { campo: { valor, revisar } }
  function leer(blob, avisar) {
    var img, w, lect = [], giro = 0;
    avisar = avisar || function () {};
    avisar("Preparando el lector…");
    return Promise.all([createImageBitmap(blob, { imageOrientation: "from-image" }), iniciar()]).then(function (r) {
      img = r[0]; w = r[1];
      avisar("Leyendo la cédula…");
      // Prueba la foto derecha y, si no se entiende, girada.
      return [0, 90, 270, 180].reduce(function (prev, g) {
        return prev.then(function (mejor) {
          if (mejor && mejor.p >= 8) return mejor;
          if (g) avisar("Leyendo la cédula (probando otra posición)…");
          return leerUna(w, preparar(img, g, 1800), "11").then(function (l) { var p = puntos(l); return !mejor || p > mejor.p ? { p: p, g: g, l: l } : mejor; });
        });
      }, Promise.resolve(null));
    }).then(function (m) {
      giro = m.g - m.l.grados; lect.push(m.l);
      if (m.p < 1) return {};
      avisar("Verificando los datos…");
      return leerUna(w, preparar(img, giro, 2400), "11")
        .then(function (l) { lect.push(l); return leerUna(w, preparar(img, giro, 1800), "6"); })
        .then(function (l) { lect.push(l); return juntar(lect); });
    });
  }

  var api = { CAMPOS: CAMPOS, interpretar: interpretar, juntar: juntar, patente: patente, chasis: chasis, leer: leer };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.LectorCedula = api;
})(typeof window !== "undefined" ? window : globalThis);
