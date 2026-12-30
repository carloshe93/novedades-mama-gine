#!/usr/bin/env python3
"""Convierte el catálogo de mama y ginecológico en novedades.json, el archivo que lee la app.

Uso: python3 -I exportar.py ARTICULOS REVISIONES SALIDA [--fecha AAAA-MM-DDTHH:MM:SSZ]
ARTICULOS y REVISIONES son los listados de db_list (un documento JSON por línea).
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
FUENTE = {"abstract", "congreso", "secundaria", "sin-abstract"}
TEXTOS = ["titular", "cita", "diseno", "n", "dato", "mensaje", "ojo", "nota", "doi", "url"]
FECHA = re.compile(r"\d{4}-\d{2}-\d{2}$")


def leer(ruta):
    with open(ruta, encoding="utf-8") as f:
        docs = [json.loads(l) for l in f if l.lstrip().startswith("{")]
    return [d for d in docs if "id" in d and "data" in d]


def articulo(doc, errores):
    i, d = doc["id"], doc["data"]
    def error(m): errores.append(f"artículo {i}: {m}")
    nuevos = set(d) - set(TEXTOS) - {"pmid", "revision", "imprescindible", "orden", "relevancia", "fuente", "temas", "organos"}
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
    return sale


def main():
    p = argparse.ArgumentParser()
    p.add_argument("articulos"); p.add_argument("revisiones"); p.add_argument("salida"); p.add_argument("--fecha")
    a = p.parse_args()
    errores = []
    arts = [articulo(x, errores) for x in leer(a.articulos)]
    # No se copian la nota ni el enlace de la revisión: el documento es privado.
    revs = [{"fecha": r["id"], "ventana": r["data"].get("ventana") or ""} for r in leer(a.revisiones)]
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
    if errores:
        print("NO se ha generado el archivo:", *errores, sep="\n- ", file=sys.stderr); return 1
    revs.sort(key=lambda r: r["fecha"], reverse=True)
    arts.sort(key=lambda x: (x["orden"] is None, x["orden"] or 0, x["id"]))
    arts.sort(key=lambda x: x["revision"], reverse=True)
    ahora = a.fecha or datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    datos = {"version": VERSION, "generado": ahora, "organos": ORGANOS, "temas": TEMAS, "relevancia": RELEVANCIA,
             "revisiones": revs, "articulos": arts}
    if previo and {**previo, "generado": ahora} == datos:
        print("SIN CAMBIOS: el archivo se deja como estaba"); return 0
    tmp = a.salida + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(datos, f, ensure_ascii=False, indent=1); f.write("\n")
    os.replace(tmp, a.salida)
    print(f"{len(arts)} artículos, {len(revs)} revisiones, última {revs[0]['fecha']}, {os.path.getsize(a.salida)} bytes")
    return 0


if __name__ == "__main__":
    sys.exit(main())
