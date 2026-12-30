"use strict";
const $ = id => document.getElementById(id);
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
const norm = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").toLowerCase();
const MES = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
const fecha = s => { const [a, m, d] = s.slice(0, 10).split("-").map(Number); return `${d} de ${MES[m - 1]} de ${a}`; };
const FUENTE = { abstract: "Resumen del artículo en PubMed", congreso: "Congreso o noticia; aún sin artículo completo", secundaria: "Fuente secundaria", "sin-abstract": "Sin resumen disponible" };
const CLAVE = "mamaygine.marcas";

let datos = null, marcas = {}, organo = "", scroll = 0, vistaPrevia = "";
try { marcas = JSON.parse(localStorage.getItem(CLAVE)) || {}; } catch { /* sin marcas */ }
const marcar = (id, k, v) => {
  marcas[id] = { ...marcas[id], [k]: v };
  try { localStorage.setItem(CLAVE, JSON.stringify(marcas)); return true; } catch { return false; }
};
const ruta = () => location.hash.replace(/^#\/?/, "");
const pulsado = b => b.getAttribute("aria-pressed") === "true";

function coincide(a, soloGuardados) {
  const m = marcas[a.id] || {};
  const texto = norm([a.titular, a.mensaje, a.dato, a.ojo, a.cita, a.diseno, a.pmid, a.doi].join(" "));
  return (!soloGuardados || m.guardado) && (!organo || a.organos.includes(organo)) &&
    (!$("tema").value || a.temas.includes($("tema").value)) &&
    (!pulsado($("imp")) || a.imprescindible) && (!pulsado($("nol")) || !m.leido) &&
    norm($("q").value).split(/\s+/).every(p => texto.includes(p));
}
function item(a) {
  const m = marcas[a.id] || {}, x = el("a", "item" + (m.leido ? " leido" : ""));
  x.href = "#/a/" + encodeURIComponent(a.id);
  const s = el("div", "sup");
  if (!m.leido) { const p = el("span", "punto"); p.setAttribute("role", "img"); p.setAttribute("aria-label", "Sin leer"); s.append(p); }
  s.append(el("span", "", a.organos.map(o => datos.organos[o]).join(", ") + (a.fuente === "congreso" ? " · Congreso" : "") + (m.guardado ? " · Guardado" : "")));
  x.append(s, el("h3", "", a.titular));
  if (a.dato) x.append(el("p", "dato", a.dato));
  return x;
}
function pintarLista() {
  const guardados = ruta() === "guardados", out = $("out");
  $("titulo").textContent = guardados ? "Guardados" : "Novedades";
  out.textContent = "";
  if (!datos) return;
  const li = datos.articulos.filter(a => coincide(a, guardados));
  $("estado").textContent = `Mama y ginecológico · ${li.length} ${li.length === 1 ? "artículo" : "artículos"}`;
  if (!li.length) {
    const nada = guardados && !Object.values(marcas).some(m => m.guardado);
    out.append(el("p", "sec", nada ? "Todavía no has guardado nada. Abre un artículo y toca Guardar." : "Ningún artículo coincide con la búsqueda y los filtros."));
  }
  for (const r of datos.revisiones) {
    const g = li.filter(a => a.revision === r.fecha);
    if (!g.length) continue;
    out.append(el("h2", "", fecha(r.fecha)));
    if (r.ventana) out.append(el("p", "sec", "Artículos del " + r.ventana));
    for (const [t, l] of [["Lo imprescindible", g.filter(a => a.imprescindible)], ["Otros de interés y guías", g.filter(a => !a.imprescindible)]])
      if (l.length) out.append(el("p", "grupo", t), ...l.map(item));
  }
}
function pintarFicha(id) {
  const f = $("ficha"), a = datos.articulos.find(x => x.id === id);
  f.textContent = "";
  const v = el("button", "volver", "‹ Volver"); v.type = "button";
  v.onclick = () => { location.hash = vistaPrevia ? "#/" + vistaPrevia : "#/"; };
  f.append(v);
  if (!a) { f.append(el("p", "", "Este artículo no está en la versión descargada. Conéctate a internet y vuelve a abrirlo.")); return; }
  f.append(el("p", "sec", [...a.organos.map(o => datos.organos[o]), ...a.temas.map(t => datos.temas[t])].join(" · ")), el("h1", "", a.titular));
  if (a.mensaje) f.append(el("p", "", a.mensaje));
  const caja = (c, t, x) => { if (x) { const d = el("div", c); d.append(el("b", "", t), x); f.append(d); } };
  caja("clave", "Dato clave", a.dato); caja("ojo", "Ojo", a.ojo);
  const dl = el("dl");
  for (const [k, x] of [["Diseño", a.diseno], ["Muestra", a.n], ["Nota", a.nota], ["Relevancia", datos.relevancia[a.relevancia]], ["Referencia", a.cita], ["PMID", a.pmid], ["DOI", a.doi], ["Fuente del resumen", FUENTE[a.fuente]]])
    if (x) dl.append(el("dt", "", k), el("dd", "", x));
  f.append(dl);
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
  if (!$("lista").hidden) scroll = window.scrollY;
  const mismaLista = !ficha && !acerca && r === vistaPrevia;
  $("lista").hidden = ficha || acerca; $("ficha").hidden = !ficha; $("acerca").hidden = !acerca;
  if (ficha) {
    if (datos) pintarFicha(decodeURIComponent(r.slice(2)));
    window.scrollTo(0, 0); $("ficha").focus({ preventScroll: true });
  } else if (acerca) window.scrollTo(0, 0);
  else { vistaPrevia = r; pintarLista(); window.scrollTo(0, mismaLista ? scroll : 0); }
  const activa = acerca ? "#/acerca" : (ficha ? vistaPrevia : r) === "guardados" ? "#/guardados" : "#/";
  document.querySelectorAll("#tabs a").forEach(a => a.getAttribute("href") === activa ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
}
function recibir(d) {
  if (d.version !== 1 || !Array.isArray(d.articulos)) throw new Error("formato");
  // Evita que el signo % quede solo al principio de una línea.
  for (const a of d.articulos) for (const k of ["titular", "dato", "mensaje", "ojo"]) a[k] = a[k].replace(/ %/g, "\u00a0%");
  datos = d;
  const t = $("tema"), elegido = t.value; t.length = 1;
  Object.entries(d.temas).forEach(([k, v]) => t.append(new Option(v, k))); t.value = elegido;
  $("organos").textContent = "";
  [["", "Todo"], ...Object.entries(d.organos)].forEach(([k, v]) => {
    const b = el("button", "", v); b.type = "button"; b.setAttribute("aria-pressed", k === organo);
    b.onclick = () => { organo = k; [...$("organos").children].forEach(o => o.setAttribute("aria-pressed", o === b)); pintarLista(); };
    $("organos").append(b);
  });
  $("version").textContent = "Datos del " + fecha(d.generado) + ". " + d.articulos.length + " artículos.";
}
// El service worker sirve la copia guardada si no hay red (cabecera X-Copia).
async function cargar() {
  const r = await fetch("novedades.json", { cache: "no-cache" });
  if (!r.ok) throw new Error(r.status);
  const d = await r.json();
  if (!datos || d.generado !== datos.generado) { recibir(d); navegar(); }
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
$("q").oninput = pintarLista; $("tema").onchange = pintarLista;
for (const i of ["imp", "nol"]) $(i).onclick = () => { $(i).setAttribute("aria-pressed", !pulsado($(i))); pintarLista(); };
addEventListener("hashchange", navegar);
// Al volver a la app tras más de una hora, busca novedades.
document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - ultima > 36e5) refrescar(); });
const instalada = navigator.standalone || matchMedia("(display-mode: standalone)").matches;
let oculto = false; try { oculto = !!localStorage.getItem("mamaygine.aviso"); } catch { /* nada */ }
$("instalar").hidden = instalada || oculto || !/iPhone|iPad|Macintosh/.test(navigator.userAgent);
$("cerrar").onclick = () => { $("instalar").hidden = true; try { localStorage.setItem("mamaygine.aviso", "1"); } catch { /* nada */ } };
history.scrollRestoration = "manual";
navegar();
(async () => {
  if ("serviceWorker" in navigator) try { await navigator.serviceWorker.register("sw.js"); } catch { /* funciona sin copia local */ }
  await refrescar();
})();
