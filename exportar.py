#!/usr/bin/env python3
"""Convierte el catálogo de mama y ginecológico en novedades.json, el archivo que lee la app.

Uso: python3 -I exportar.py ARTICULOS REVISIONES RESUMENES SALIDA [--fecha AAAA-MM-DDTHH:MM:SSZ]
ARTICULOS, REVISIONES y RESUMENES son los listados de db_list (un documento JSON por línea).
Copia los textos tal cual. Si algo no cuadra, termina con error y no toca SALIDA.
Si no hay novedades respecto a SALIDA, tampoco la toca.
"""
import argparse, collections, datetime, json, os, re, sys

VERSION = 1
ORGANOS = {"mama": "Mama", "endometrio": "Endometrio", "cervix": "Cérvix", "ovario": "Ovario", "otros": "Vulva, vagina y otros"}
TEMAS = {"diagnostico": "Diagnóstico y cribado", "cirugia": "Cirugía", "axila": "Axila y ganglios",
         "adyuvancia": "Adyuvancia y radioterapia", "prevencion": "Prevención y riesgo",
         "seguimiento": "Seguimiento", "guia": "Guías y consensos"}
RELEVANCIA = {"alta": "Alta", "media": "Media", "baja": "Baja"}
PRACTICA = {"cambia": "La cambia", "refuerza": "La refuerza", "todavia-no": "Todavía no"}
DETALLE = ["contexto", "poblacion", "intervencion", "resultados", "seguridad", "limitaciones", "implicacion"]
OBLIGATORIO = {"poblacion", "intervencion", "resultados", "limitaciones", "implicacion"}
BASE = {"texto", "abstract", "congreso", "secundaria"}
FUENTE = {"abstract", "congreso", "secundaria", "sin-abstract"}
TEXTOS = ["titular", "cita", "diseno", "n", "dato", "mensaje", "ojo", "nota", "doi", "url"]
FECHA = re.compile(r"\d{4}-\d{2}-\d{2}$")


def leer(ruta):
    with open(ruta, encoding="utf-8") as f:
        docs = [json.loads(l) for l in f if l.lstrip().startswith("{")]
    return [d for d in docs if "id" in d and "data" in d]


def texto(v):
    return isinstance(v, str) and bool(v.strip())


def https(v):
    return isinstance(v, str) and re.match(r"https://\S+$", v)


def ampliada(d, error):
    """Etiqueta de práctica y descripción ampliada. Solo pueden faltar si no hay resumen del artículo."""
    campos = ("practica", "practicaPor", "detalle", "detalleFuentes")
    if not any(d.get(c) for c in campos):
        if d.get("fuente") != "sin-abstract": error("faltan practica, practicaPor, detalle y detalleFuentes")
        return {"practica": "", "practicaPor": "", "detalle": {}, "detalleFuentes": []}
    if d.get("practica") not in PRACTICA: error(f"practica desconocida: {d.get('practica')}")
    if not texto(d.get("practicaPor")): error("falta practicaPor")
    det, fu = d.get("detalle"), d.get("detalleFuentes")
    if not isinstance(det, dict) or set(det) - set(DETALLE) or OBLIGATORIO - set(det) or not all(map(texto, det.values())):
        error(f"detalle no válido: necesita {sorted(OBLIGATORIO)} y admite {DETALLE}"); det = {}
    if not isinstance(fu, list) or not fu or not all(isinstance(x, dict) and set(x) == {"titulo", "url"} and texto(x["titulo"]) and (x["url"] == "" or https(x["url"])) for x in fu):
        error("detalleFuentes no válido: lista de {titulo, url}"); fu = []
    return {"practica": d.get("practica"), "practicaPor": d.get("practicaPor"),
            "detalle": {c: det[c] for c in DETALLE if c in det}, "detalleFuentes": fu}


def resumen(doc, articulos, errores):
    i, d = doc["id"], doc["data"]
    def error(m): errores.append(f"resumen {i}: {m}")
    campos = ["titulo", "organo", "orden", "actualizado", "cambio", "enBreve", "puntos", "incertidumbre", "referencias", "articulos"]
    if set(d) != set(campos): error(f"campos que faltan o sobran: {sorted(set(d) ^ set(campos))}"); return None
    if not re.match(r"[a-z0-9-]+$", i): error("id no válido")
    for c in ("titulo", "cambio", "enBreve"):
        if not texto(d[c]): error(f"falta {c}")
    if d["organo"] not in ORGANOS: error("organo desconocido")
    if type(d["orden"]) is not int: error("orden no es un número entero")
    if not FECHA.match(d["actualizado"] or ""): error("fecha no válida")
    refs = d["referencias"]
    for n, x in enumerate(refs, 1):
        if set(x) != {"cita", "pmid", "doi", "url", "base", "nota"} or not texto(x["cita"]) or x["base"] not in BASE: error(f"referencia {n} no válida"); continue
        if x["pmid"] and not x["pmid"].isdigit(): error(f"referencia {n}: PMID no válido")
        if x["doi"] and not re.match(r"10\.\d{4,}/\S+$", x["doi"]): error(f"referencia {n}: DOI no válido")
        if x["url"] and not https(x["url"]): error(f"referencia {n}: url no válida")
        if not (x["pmid"] or x["doi"] or x["url"]): error(f"referencia {n} sin enlace")
    usadas = set()
    for p in d["puntos"]:
        if set(p) != {"titulo", "texto", "refs"} or not texto(p["titulo"]) or not texto(p["texto"]) or not p["refs"]: error("punto incompleto o sin referencia"); continue
        usadas |= set(p["refs"])
    if usadas != set(range(1, len(refs) + 1)): error("los números de referencia no coinciden con la lista")
    if not d["puntos"] or not all(map(texto, d["incertidumbre"])): error("faltan puntos o hay incertidumbres vacías")
    if set(d["articulos"]) - articulos: error(f"artículos que no existen: {sorted(set(d['articulos']) - articulos)}")
    return {"id": i, **{c: d[c] for c in campos}}


def articulo(doc, errores):
    i, d = doc["id"], doc["data"]
    def error(m): errores.append(f"artículo {i}: {m}")
    nuevos = set(d) - set(TEXTOS) - {"pmid", "revision", "imprescindible", "orden", "relevancia", "fuente", "temas", "organos",
                                  "practica", "practicaPor", "detalle", "detalleFuentes"}
    if nuevos: error(f"campos nuevos sin describir: {sorted(nuevos)}")
    pmid = str(d.get("pmid") or "")
    if pmid and (not pmid.isdigit() or pmid != i): error("PMID no válido o distinto del id")
    if d.get("doi") and not re.match(r"10\.\d{4,}/\S+$", d["doi"]): error("DOI con formato no válido")
    if d.get("url") and not re.match(r"https://\S+$", d["url"]): error("url no válida")
    if not d.get("titular") or not d.get("cita"): error("falta titular o cita")
    if not FECHA.match(d.get("revision") or ""): error("fecha de revisión no válida")
    if type(d.get("imprescindible")) is not bool: error("imprescindible no es verdadero/falso")
    if d.get("orden") is not None and type(d["orden"]) is not int: error("orden no es un número entero")
    if d.get("relevancia") not in RELEVANCIA: error(f"relevancia desconocida: {d.get('relevancia')}")
    if d.get("fuente") not in FUENTE: error(f"fuente desconocida: {d.get('fuente')}")
    sale = {"id": i, "pmid": pmid}
    for c, validos in (("organos", ORGANOS), ("temas", TEMAS)):
        v = d.get(c)
        if not isinstance(v, list) or not v or set(v) - set(validos): error(f"{c} no válidos: {v}")
        sale[c] = v
    for c in ("revision", "imprescindible", "orden", "relevancia", "fuente"): sale[c] = d.get(c)
    for c in TEXTOS:
        v = d.get(c)
        if v is not None and not isinstance(v, str): error(f"{c} no es texto")
        sale[c] = v or ""
    sale.update(ampliada(d, error))
    return sale


def main():
    p = argparse.ArgumentParser()
    p.add_argument("articulos"); p.add_argument("revisiones"); p.add_argument("resumenes"); p.add_argument("salida"); p.add_argument("--fecha")
    a = p.parse_args()
    errores = []
    arts = [articulo(x, errores) for x in leer(a.articulos)]
    # No se copian la nota ni el enlace de la revisión: el documento es privado.
    revs = [{"fecha": r["id"], "ventana": r["data"].get("ventana") or ""} for r in leer(a.revisiones)]
    ids = {x["id"] for x in arts}
    ress = [r for r in (resumen(x, ids, errores) for x in leer(a.resumenes)) if r]
    if not arts or not revs: errores.append("no hay artículos o no hay revisiones")
    for nombre, ids in (("artículo", [x["id"] for x in arts]), ("revisión", [r["fecha"] for r in revs])):
        rep = [k for k, n in collections.Counter(ids).items() if n > 1]
        if rep: errores.append(f"{nombre} repetido: {rep}")
    huerfanos = {x["revision"] for x in arts} - {r["fecha"] for r in revs}
    if huerfanos: errores.append(f"artículos de revisiones que no existen: {sorted(map(str, huerfanos))}")
    previo = None
    if os.path.exists(a.salida):
        with open(a.salida, encoding="utf-8") as f: previo = json.load(f)
        perdidos = {x["id"] for x in previo["articulos"]} - {x["id"] for x in arts}
        if perdidos: errores.append(f"faltan artículos ya publicados (¿lectura incompleta?): {sorted(perdidos)}")
        perdidos = {x["id"] for x in previo.get("resumenes", [])} - {x["id"] for x in ress}
        if perdidos: errores.append(f"faltan resúmenes ya publicados (¿lectura incompleta?): {sorted(perdidos)}")
    if errores:
        print("NO se ha generado el archivo:", *errores, sep="\n- ", file=sys.stderr); return 1
    ress.sort(key=lambda r: (r["orden"], r["id"]))
    revs.sort(key=lambda r: r["fecha"], reverse=True)
    arts.sort(key=lambda x: (x["orden"] is None, x["orden"] or 0, x["id"]))
    arts.sort(key=lambda x: x["revision"], reverse=True)
    ahora = a.fecha or datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    datos = {"version": VERSION, "generado": ahora, "organos": ORGANOS, "temas": TEMAS, "relevancia": RELEVANCIA, "practica": PRACTICA,
             "revisiones": revs, "resumenes": ress, "articulos": arts}
    if previo and {**previo, "generado": ahora} == datos:
        print("SIN CAMBIOS: el archivo se deja como estaba"); return 0
    tmp = a.salida + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(datos, f, ensure_ascii=False, indent=1); f.write("\n")
    os.replace(tmp, a.salida)
    print(f"{len(arts)} artículos, {len(revs)} revisiones, {len(ress)} resúmenes, última {revs[0]['fecha']}, {os.path.getsize(a.salida)} bytes")
    return 0


if __name__ == "__main__":
    sys.exit(main())
