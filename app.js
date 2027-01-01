"use strict";
const $ = id => document.getElementById(id);
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
const norm = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").toLowerCase();
const MES = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
const fecha = s => { const [a, m, d] = s.slice(0, 10).split("-").map(Number); return `${d} de ${MES[m - 1]} de ${a}`; };
const FUENTE = { abstract: "Resumen del artículo en PubMed", congreso: "Congreso o noticia; aún sin artículo completo", secundaria: "Fuente secundaria", "sin-abstract": "Sin resumen disponible" };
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
  const texto = norm([a.titular, a.mensaje, a.dato, a.ojo, a.cita, a.diseno, a.pmid, a.doi].join(" "));
  return (!$("organo").value || a.organos.includes($("organo").value)) && (!$("tema").value || a.temas.includes($("tema").value)) &&
    (!pulsado($("imp")) || a.imprescindible) && (!pulsado($("nol")) || !(marcas[a.id] || {}).leido) &&
    norm($("q").value).split(/\s+/).every(p => texto.includes(p));
}
function item(a, organo) {
  const m = marcas[a.id] || {}, x = el("a", "item" + (m.leido ? " leido" : "")), t = el("div");
  x.href = "#/a/" + encodeURIComponent(a.id); x.dataset.o = organo || a.organos[0];
  t.append(el("h3", "", a.titular));
  if (a.dato) t.append(el("p", "", principal(a.dato)));
  const pie = [nuevos.has(a.id) && !m.leido && "Nuevo", a.organos.map(o => datos.organos[o]).join(", "), a.temas.includes("guia") && "Guía", a.fuente === "congreso" && "Congreso", m.leido ? "Leído" : !nuevos.has(a.id) && "Sin leer", m.guardado && "Guardado"];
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
  $("titulo").textContent = { buscar: "Buscar", guardados: "Guardados", nuevos: "Lo nuevo" }[r] || "Novedades";
  out.textContent = "";
  if (!datos) return;
  const pon = (l, nodos, vacio) => {
    $("estado").textContent = cuenta(l.length, "artículo", "artículos");
    out.append(...(l.length ? nodos : [el("p", "vacio", vacio)]));
  };
  if (tipo === "o" && datos.organos[clave]) {
    const l = datos.articulos.filter(a => a.organos.includes(clave));
    $("titulo").textContent = datos.organos[clave]; pon(l, porRevision(l, clave), "Todavía no hay artículos.");
  } else if (tipo === "r" && datos.revisiones.some(x => x.fecha === clave)) {
    const l = datos.articulos.filter(a => a.revision === clave);
    $("titulo").textContent = fecha(clave); pon(l, bloques(l), "Esta revisión no tiene artículos.");
  } else if (r === "buscar") {
    const l = datos.articulos.filter(coincide); pon(l, porRevision(l, $("organo").value), "Ningún artículo coincide. Prueba con menos filtros.");
  } else if (r === "guardados") {
    const l = datos.articulos.filter(a => (marcas[a.id] || {}).guardado); pon(l, porRevision(l), "Todavía no has guardado nada. Abre un artículo y toca Guardar.");
  } else if (r === "nuevos") {
    const l = datos.articulos.filter(a => nuevos.has(a.id)); pon(l, porRevision(l), "No hay artículos nuevos desde tu última visita.");
  } else { $("atras").hidden = true; portada(out); }
}
function pintarFicha(id) {
  const f = $("ficha"), a = datos.articulos.find(x => x.id === id);
  f.textContent = "";
  const v = el("button", "volver", "‹ Volver"); v.type = "button";
  v.onclick = () => { location.hash = "#/" + vistaPrevia; };
  if (!a) { f.append(v, el("p", "vacio", "Este artículo no está en la versión descargada. Conéctate a internet y vuelve a abrirlo.")); return; }
  const [t, o] = vistaPrevia.split("/"), cab = el("header", "cab");
  cab.dataset.o = t === "o" && a.organos.includes(o) ? o : a.organos[0];
  cab.append(v, el("p", "", [...a.organos.map(x => datos.organos[x]), ...a.temas.map(x => datos.temas[x])].join(" · ")), el("h1", "", a.titular));
  f.append(cab);
  const bloque = (c, t, ...x) => { const d = el("section", "bloque " + c); d.append(el("h2", "", t), ...x); f.append(d); };
  if (a.dato) {
    const m = /^(.*?\d.*?)(; | (?=\())(.*)$/.exec(a.dato), resto = m && m[3];
    bloque("clave", "Dato clave", el("p", "cifra", m ? m[1] : a.dato), ...(resto ? [el("p", "", resto[0].toUpperCase() + resto.slice(1))] : []));
  }
  if (a.mensaje) bloque("", "Mensaje", el("p", "", a.mensaje));
  if (a.ojo) bloque("ojo", "Ojo", el("p", "", a.ojo));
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
  const r = ruta(), ficha = r.startsWith("a/"), acerca = r === "acerca";
  if (actual !== null) scrolls[actual] = window.scrollY;
  const volviendo = actual !== null && (actual.startsWith("a/") || actual === r);
  actual = r;
  $("lista").hidden = ficha || acerca; $("ficha").hidden = !ficha; $("acerca").hidden = !acerca;
  if (ficha) { if (datos) pintarFicha(decodeURIComponent(r.slice(2))); $("ficha").focus({ preventScroll: true }); }
  else if (!acerca) { vistaPrevia = r; pintarLista(); }
  // Al volver a una lista, recupera la posición; en el resto, empieza arriba.
  const portadaDesdeSeccion = r === "" && !ficha;
  window.scrollTo(0, !ficha && !acerca && (volviendo || portadaDesdeSeccion) ? scrolls[r] || 0 : 0);
  const base = ficha ? vistaPrevia : r, activa = "#/" + (["buscar", "guardados", "acerca"].includes(base) ? base : "");
  document.querySelectorAll("#tabs a").forEach(a => a.getAttribute("href") === activa ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
}
function recibir(d) {
  if (d.version !== 1 || !Array.isArray(d.articulos)) throw new Error("formato");
  // Evita que el signo % quede solo al principio de una línea.
  for (const a of d.articulos) for (const k of ["titular", "dato", "mensaje", "ojo"]) a[k] = a[k].replace(/ %/g, "\u00a0%");
  datos = d;
  for (const [id, op] of [["tema", d.temas], ["organo", d.organos]]) {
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
$("q").oninput = pintarLista; $("tema").onchange = $("organo").onchange = pintarLista;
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
