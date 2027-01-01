"use strict";
const $ = id => document.getElementById(id);
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
const norm = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").toLowerCase();
const MES = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
const fecha = s => { const [a, m, d] = s.slice(0, 10).split("-").map(Number); return `${d} de ${MES[m - 1]} de ${a}`; };
const FUENTE = { abstract: "Resumen del artículo en PubMed", congreso: "Congreso o noticia; aún sin artículo completo", secundaria: "Fuente secundaria", "sin-abstract": "Sin resumen disponible" };
const PARTES = { contexto: "Por qué importa", poblacion: "A quién se estudió", intervencion: "Qué se hizo", resultados: "Qué se encontró", seguridad: "Seguridad", limitaciones: "Limitaciones", implicacion: "Qué hacer con esto" };
const PIE = { cambia: "Cambia la práctica", refuerza: "Refuerza la práctica", "todavia-no": "Todavía no cambia la práctica" };
const BASE = { texto: "Leído en el texto de la publicación", abstract: "Leído solo el resumen", congreso: "Congreso o noticia", secundaria: "Leído en una fuente secundaria" };
const CLAVE = "mamaygine.marcas";

let datos = null, marcas = {}, actual = null, vistaPrevia = "";
const scrolls = {};
let avisar = false;
// Artículos que han entrado desde la última vez que se cerró el aviso.
const CONOCIDOS = "mamaygine.conocidos";
let nuevos = new Set(), pendiente = false;
function buscarNuevos() {
  let c; try { c = JSON.parse(localStorage.getItem(CONOCIDOS)); } catch { return; }
  if (!Array.isArray(c)) return enterado(); // primera vez: nada que anunciar
  nuevos = new Set(datos.articulos.map(a => a.id).filter(id => !c.includes(id)));
  pendiente = nuevos.size > 0;
}
function enterado() {
  pendiente = false;
  try { localStorage.setItem(CONOCIDOS, JSON.stringify(datos.articulos.map(a => a.id))); } catch { /* sin aviso */ }
}
try { marcas = JSON.parse(localStorage.getItem(CLAVE)) || {}; } catch { /* sin marcas */ }
const marcar = (id, k, v) => {
  marcas[id] = { ...marcas[id], [k]: v };
  try { localStorage.setItem(CLAVE, JSON.stringify(marcas)); return true; } catch { return false; }
};
const ruta = () => location.hash.replace(/^#\/?/, "");
const pulsado = b => b.getAttribute("aria-pressed") === "true";

const cuenta = (n, uno, varios) => n + " " + (n === 1 ? uno : varios);
const parrafos = t => t.split("\n").map(x => el("p", "", x));
const fuera = (u, t) => { const x = el("a", "", t); x.href = u; x.target = "_blank"; x.rel = "noopener"; return x; };
// Primera parte del dato, sin cortar dentro de un paréntesis.
function principal(dato) {
  let p = 0;
  for (let i = 0; i < dato.length; i++) {
    if (dato[i] === "(") p++; else if (dato[i] === ")") p--;
    else if (!p && dato.startsWith("; ", i)) return dato.slice(0, i);
  }
  return dato;
}
function coincide(a) {
  const texto = norm([a.titular, a.mensaje, a.dato, a.ojo, a.cita, a.diseno, a.pmid, a.doi, a.practicaPor, ...Object.values(a.detalle || {})].join(" "));
  return (!$("organo").value || a.organos.includes($("organo").value)) && (!$("tema").value || a.temas.includes($("tema").value)) &&
    (!$("practica").value || a.practica === $("practica").value) &&
    (!pulsado($("imp")) || a.imprescindible) && (!pulsado($("nol")) || !(marcas[a.id] || {}).leido) &&
    norm($("q").value).split(/\s+/).every(p => texto.includes(p));
}
function item(a, organo) {
  const m = marcas[a.id] || {}, x = el("a", "item" + (m.leido ? " leido" : "")), t = el("div");
  x.href = "#/a/" + encodeURIComponent(a.id); x.dataset.o = organo || a.organos[0];
  t.append(el("h3", "", a.titular));
  if (a.dato) t.append(el("p", "", principal(a.dato)));
  const pie = [nuevos.has(a.id) && !m.leido && "Nuevo", a.organos.map(o => datos.organos[o]).join(", "), a.temas.includes("guia") && "Guía", a.fuente === "congreso" && "Congreso", m.leido ? "Leído" : !nuevos.has(a.id) && "Sin leer", m.guardado && "Guardado", PIE[a.practica]];
  t.append(el("p", "pie", pie.filter(Boolean).join(" · ")));
  x.append(el("i"), t);
  return x;
}
const caja = (l, organo) => { const c = el("div", "caja"); c.append(...l.map(a => item(a, organo))); return c; };
const bloques = (l, organo) => [["Lo imprescindible", l.filter(a => a.imprescindible)], ["Otros de interés y guías", l.filter(a => !a.imprescindible)]]
  .flatMap(([t, g]) => g.length ? [el("h2", "", t), caja(g, organo)] : []);
function porRevision(l, organo) {
  return datos.revisiones.flatMap(r => { const g = l.filter(a => a.revision === r.fecha); return g.length ? [el("h2", "", fecha(r.fecha)), caja(g, organo)] : []; });
}
function portada(out) {
  const [r, ...antes] = datos.revisiones, g = el("div", "organos");
  $("estado").textContent = "Revisión del " + fecha(r.fecha);
  for (const [k, v] of Object.entries(datos.organos)) {
    const l = datos.articulos.filter(a => a.organos.includes(k)), n = l.filter(a => !(marcas[a.id] || {}).leido).length;
    if (!l.length) continue;
    const x = el("a"); x.href = "#/o/" + k; x.dataset.o = k;
    x.append(el("b", "", v), el("span", "", n ? n + " sin leer" : "Todo leído")); g.append(x);
  }
  out.append(g, ...bloques(datos.articulos.filter(a => a.revision === r.fecha)));
  if (!antes.length) return;
  const c = el("div", "caja");
  for (const p of antes) {
    const x = el("a", "enlace"); x.href = "#/r/" + p.fecha;
    x.append(el("span", "", fecha(p.fecha)), el("span", "sec", cuenta(datos.articulos.filter(a => a.revision === p.fecha).length, "artículo", "artículos"))); c.append(x);
  }
  out.append(el("h2", "", "Revisiones anteriores"), c);
}
// Lista de resúmenes por tema.
function temas(l) {
  const c = el("div", "caja");
  for (const t of l) {
    const x = el("a", "item"), d = el("div"); x.href = "#/t/" + t.id; x.dataset.o = t.organo;
    d.append(el("h3", "", t.titulo), el("p", "pie", datos.organos[t.organo] + " · Al día a " + fecha(t.actualizado))); x.append(el("i"), d); c.append(x);
  }
  return c;
}
function pintarLista() {
  const r = ruta(), out = $("out"), [tipo, clave] = r.split("/");
  $("filtros").hidden = r !== "buscar"; $("atras").hidden = !clave && r !== "nuevos";
  $("aviso").hidden = !pendiente || r !== "";
  if (pendiente) {
    const imp = datos.articulos.filter(a => nuevos.has(a.id) && a.imprescindible).length;
    $("avisoTitulo").textContent = cuenta(nuevos.size, "artículo nuevo", "artículos nuevos");
    $("avisoTexto").textContent = imp ? cuenta(imp, "es imprescindible.", "son imprescindibles.") : "Desde tu última visita.";
  }
  $("instalar").hidden = !avisar || r !== "";
  $("titulo").textContent = { buscar: "Buscar", guardados: "Guardados", nuevos: "Lo nuevo", temas: "Temas" }[r] || "Novedades";
  out.textContent = "";
  if (!datos) return;
  const pon = (l, nodos, vacio) => {
    $("estado").textContent = cuenta(l.length, "artículo", "artículos");
    out.append(...(l.length ? nodos : [el("p", "vacio", vacio)]));
  };
  if (tipo === "o" && datos.organos[clave]) {
    const l = datos.articulos.filter(a => a.organos.includes(clave));
    const ts = (datos.resumenes || []).filter(t => t.organo === clave);
    $("titulo").textContent = datos.organos[clave]; pon(l, [...(ts.length ? [el("h2", "", "Lo que se sabe hoy"), temas(ts)] : []), ...porRevision(l, clave)], "Todavía no hay artículos.");
  } else if (tipo === "r" && datos.revisiones.some(x => x.fecha === clave)) {
    const l = datos.articulos.filter(a => a.revision === clave);
    $("titulo").textContent = fecha(clave); pon(l, bloques(l), "Esta revisión no tiene artículos.");
  } else if (r === "buscar") {
    const l = datos.articulos.filter(coincide); pon(l, porRevision(l, $("organo").value), "Ningún artículo coincide. Prueba con menos filtros.");
  } else if (r === "temas") {
    const l = datos.resumenes || []; $("estado").textContent = "Lo que se sabe hoy, con referencias";
    out.append(l.length ? el("div", "hueco") : el("p", "vacio", "Todavía no hay resúmenes."), ...(l.length ? [temas(l)] : []));
  } else if (r === "guardados") {
    const l = datos.articulos.filter(a => (marcas[a.id] || {}).guardado); pon(l, porRevision(l), "Todavía no has guardado nada. Abre un artículo y toca Guardar.");
  } else if (r === "nuevos") {
    const l = datos.articulos.filter(a => nuevos.has(a.id)); pon(l, porRevision(l), "No hay artículos nuevos desde tu última visita.");
  } else { $("atras").hidden = true; portada(out); }
}
// Vuelve a la pantalla anterior; si la app se abrió en esta, a la lista.
let pasos = 0, regreso = false;
function volver() { if (pasos) { regreso = true; pasos -= 2; history.back(); } else location.hash = "#/" + vistaPrevia; }
function pintarTema(id) {
  const f = $("ficha"), t = (datos.resumenes || []).find(x => x.id === id);
  f.textContent = "";
  const v = el("button", "volver", "‹ Volver"); v.type = "button"; v.onclick = volver;
  if (!t) { f.append(v, el("p", "vacio", "Este tema no está en la versión descargada. Conéctate a internet y vuelve a abrirlo.")); return; }
  const cab = el("header", "cab"); cab.dataset.o = f.dataset.o = t.organo;
  cab.append(v, el("p", "", datos.organos[t.organo] + " · Al día a " + fecha(t.actualizado)), el("h1", "", t.titulo)); f.append(cab);
  const bloque = (c, h, ...x) => { const d = el("section", "bloque " + c); if (h) d.append(el("h2", "", h)); d.append(...x); f.append(d); };
  bloque("clave", "En breve", el("p", "", t.enBreve));
  bloque("", "Lo que se sabe", ...t.puntos.flatMap(p => { const x = el("p", "", p.texto + " "); x.append(el("span", "refs", "[" + p.refs.join(", ") + "]")); return [el("h3", "sub", p.titulo), x]; }));
  const ul = el("ul"); ul.append(...t.incertidumbre.map(x => el("li", "", x))); bloque("ojo", "Lo que no se sabe", ul);
  const arts = t.articulos.map(i => datos.articulos.find(a => a.id === i)).filter(Boolean);
  if (arts.length) f.append(el("h2", "", "Artículos comentados"), caja(arts, t.organo));
  const ol = el("ol");
  for (const r of t.referencias) {
    const li = el("li"), u = r.doi ? "https://doi.org/" + encodeURI(r.doi) : r.pmid ? "https://pubmed.ncbi.nlm.nih.gov/" + r.pmid + "/" : r.url;
    li.append(fuera(u, r.cita), el("p", "sec", BASE[r.base] + "." + (r.nota ? " " + r.nota : "")));
    if (r.url && u !== r.url) { const p = el("p", "sec"); p.append(fuera(r.url, "Fuente consultada")); li.append(p); }
    ol.append(li);
  }
  bloque("", "Referencias", ol);
  bloque("", "Último cambio", el("p", "", fecha(t.actualizado) + ". " + t.cambio));
}
function pintarFicha(id) {
  const f = $("ficha"), a = datos.articulos.find(x => x.id === id);
  f.textContent = "";
  const v = el("button", "volver", "‹ Volver"); v.type = "button";
  v.onclick = volver;
  if (!a) { f.append(v, el("p", "vacio", "Este artículo no está en la versión descargada. Conéctate a internet y vuelve a abrirlo.")); return; }
  const [t, o] = vistaPrevia.split("/"), cab = el("header", "cab");
  cab.dataset.o = f.dataset.o = t === "o" && a.organos.includes(o) ? o : a.organos[0];
  cab.append(v, el("p", "", [...a.organos.map(x => datos.organos[x]), ...a.temas.map(x => datos.temas[x])].join(" · ")), el("h1", "", a.titular));
  f.append(cab);
  const bloque = (c, t, ...x) => { const d = el("section", "bloque " + c); d.append(el("h2", "", t), ...x); f.append(d); };
  if (a.dato) {
    const m = /^(.*?\d.*?)(; | (?=\())(.*)$/.exec(a.dato), resto = m && m[3];
    bloque("clave", "Dato clave", el("p", "cifra", m ? m[1] : a.dato), ...(resto ? [el("p", "", resto[0].toUpperCase() + resto.slice(1))] : []));
  }
  if (a.practica) bloque("", "¿Cambia mi práctica?", el("p", "pr", datos.practica[a.practica]), el("p", "", a.practicaPor));
  if (a.mensaje) bloque("", "Mensaje", el("p", "", a.mensaje));
  if (a.ojo) bloque("ojo", "Ojo", el("p", "", a.ojo));
  const partes = Object.entries(PARTES).filter(([k]) => (a.detalle || {})[k]);
  if (partes.length) {
    const fu = a.detalleFuentes.map((x, i) => { const p = el("p", "sec"); p.append(i ? "" : "Fuentes: ", x.url ? fuera(x.url, x.titulo) : x.titulo); return p; });
    bloque("", "En profundidad", ...partes.flatMap(([k, h]) => [el("h3", "sub", h), ...parrafos(a.detalle[k])]), ...fu);
  }
  const ts = (datos.resumenes || []).filter(x => x.articulos.includes(id));
  if (ts.length) f.append(el("h2", "", "Lo que se sabe hoy"), temas(ts));
  const dl = el("dl");
  for (const [k, x] of [["Diseño", a.diseno], ["Muestra", a.n], ["Nota", a.nota], ["Relevancia", datos.relevancia[a.relevancia]], ["Referencia", a.cita], ["PMID", a.pmid], ["DOI", a.doi], ["Fuente del resumen", FUENTE[a.fuente]]])
    if (x) dl.append(el("dt", "", k), el("dd", "", x));
  bloque("", "El estudio", dl);
  const enlaces = el("div", "acc"), url = a.doi ? "https://doi.org/" + encodeURI(a.doi) : a.pmid ? "https://pubmed.ncbi.nlm.nih.gov/" + a.pmid + "/" : a.url;
  const enlace = (u, t, c) => { const x = el("a", "b " + c, t); x.href = u; x.target = "_blank"; x.rel = "noopener"; enlaces.append(x); };
  if (a.doi) enlace(url, "Abrir artículo", "p");
  if (a.pmid) enlace("https://pubmed.ncbi.nlm.nih.gov/" + a.pmid + "/", "PubMed", a.doi ? "" : "p");
  if (!a.doi && !a.pmid && a.url) enlace(a.url, "Abrir fuente", "p");
  const acc = el("div", "acc"), aviso = el("p", "sec"); aviso.setAttribute("role", "status");
  const alterna = (k, si, no) => {
    const b = el("button"); b.type = "button";
    const pon = () => { const on = !!(marcas[id] || {})[k]; b.textContent = on ? si : no; b.setAttribute("aria-pressed", on); };
    b.onclick = () => { if (!marcar(id, k, !(marcas[id] || {})[k])) aviso.textContent = "No se ha podido guardar la marca en este iPhone."; pon(); };
    pon(); acc.append(b);
  };
  marcar(id, "leido", true);
  alterna("guardado", "Guardado", "Guardar"); alterna("leido", "Leído", "Sin leer");
  if (navigator.share) {
    const b = el("button", "", "Compartir"); b.type = "button";
    b.onclick = () => navigator.share({ title: a.titular, text: a.titular + "\n" + a.cita, url }).catch(() => {});
    acc.append(b);
  }
  f.append(enlaces, acc, aviso);
}
function navegar() {
  const r = ruta(), tema = r.startsWith("t/"), ficha = tema || r.startsWith("a/"), acerca = r === "acerca";
  if (actual !== null && actual !== r) { scrolls[actual] = window.scrollY; pasos = Math.max(0, pasos + 1); }
  const recupera = regreso; regreso = false;
  const volviendo = actual !== null && (/^[at]\//.test(actual) || actual === r);
  actual = r;
  $("lista").hidden = ficha || acerca; $("ficha").hidden = !ficha; $("acerca").hidden = !acerca;
  if (ficha) { if (datos) (tema ? pintarTema : pintarFicha)(decodeURIComponent(r.slice(2))); $("ficha").focus({ preventScroll: true }); }
  else if (!acerca) { vistaPrevia = r; pintarLista(); }
  // Al volver a una lista, recupera la posición; en el resto, empieza arriba.
  const portadaDesdeSeccion = r === "" && !ficha;
  window.scrollTo(0, recupera || (!ficha && !acerca && (volviendo || portadaDesdeSeccion)) ? scrolls[r] || 0 : 0);
  const base = ficha ? vistaPrevia : r, activa = "#/" + (["buscar", "temas", "guardados", "acerca"].includes(base) ? base : "");
  document.querySelectorAll("#tabs a").forEach(a => a.getAttribute("href") === activa ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
}
function recibir(d) {
  if (d.version !== 1 || !Array.isArray(d.articulos)) throw new Error("formato");
  // Evita que el signo % quede solo al principio de una línea.
  const pega = o => { for (const k in o) if (typeof o[k] === "string") o[k] = o[k].replace(/ %/g, "\u00a0%"); else if (o[k] && typeof o[k] === "object") pega(o[k]); };
  pega(d.articulos); pega(d.resumenes || []);
  datos = d;
  for (const [id, op] of [["tema", d.temas], ["organo", d.organos], ["practica", d.practica || {}]]) {
    const s = $(id), v = s.value; s.length = 1;
    Object.entries(op).forEach(([k, t]) => s.append(new Option(t, k))); s.value = v;
  }
  $("version").textContent = "Datos del " + fecha(d.generado) + ". " + d.articulos.length + " artículos.";
}
// El service worker sirve la copia guardada si no hay red (cabecera X-Copia).
async function cargar() {
  const r = await fetch("novedades.json", { cache: "no-cache" });
  if (!r.ok) throw new Error(r.status);
  const d = await r.json();
  if (!datos || d.generado !== datos.generado) { recibir(d); buscarNuevos(); navegar(); }
  return !r.headers.get("X-Copia");
}
let ultima = 0;
const refrescar = async () => {
  const antes = datos && datos.generado; ultima = Date.now();
  try {
    const enRed = await cargar();
    return !enRed ? "Sin conexión. Ves la última versión descargada." : antes === datos.generado ? "Ya tienes la última versión." : "Novedades actualizadas.";
  } catch {
    if (!datos) $("estado").textContent = "No se han podido cargar los artículos. Comprueba la conexión y vuelve a abrir la app.";
    return "No se ha podido comprobar. Inténtalo con conexión.";
  }
};
$("refrescar").onclick = async () => { $("resultado").textContent = "Buscando…"; $("resultado").textContent = await refrescar(); };
$("q").oninput = pintarLista; $("tema").onchange = $("organo").onchange = $("practica").onchange = pintarLista;
$("verNuevos").onclick = () => { enterado(); location.hash = "#/nuevos"; };
$("enterado").onclick = () => { enterado(); pintarLista(); };
$("atras").onclick = () => { location.hash = "#/"; };
for (const i of ["imp", "nol"]) $(i).onclick = () => { $(i).setAttribute("aria-pressed", !pulsado($(i))); pintarLista(); };
addEventListener("hashchange", navegar);
// Al volver a la app tras más de una hora, busca novedades.
document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - ultima > 36e5) refrescar(); });
const instalada = navigator.standalone || matchMedia("(display-mode: standalone)").matches;
let oculto = false; try { oculto = !!localStorage.getItem("mamaygine.aviso"); } catch { /* nada */ }
avisar = !instalada && !oculto && /iPhone|iPad|Macintosh/.test(navigator.userAgent);
$("cerrar").onclick = () => { avisar = false; $("instalar").hidden = true; try { localStorage.setItem("mamaygine.aviso", "1"); } catch { /* nada */ } };
history.scrollRestoration = "manual";
navegar();
(async () => {
  // Cuando se instala una versión nueva de la app, recarga para mostrarla.
  if (navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), { once: true });
  if ("serviceWorker" in navigator) try { await navigator.serviceWorker.register("sw.js"); } catch { /* funciona sin copia local */ }
  await refrescar();
})();
