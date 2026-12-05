#!/usr/bin/env python3
"""Convierte el Excel de Doggy Day Care en archivos SQL para Supabase.

Uso:  python importar_excel.py "Doggy_Day_Care_-_PRODUCCION.xlsx"
Genera: seed_1_base.sql, seed_2_caja.sql, seed_3_cargos_periodos.sql y seed_4_asistencia_1.sql ... _N.sql
Ejecútalos por ese orden en Supabase > SQL Editor (después de schema.sql).
"""
import re
import sys
from collections import Counter
from datetime import date, datetime

from openpyxl import load_workbook

RUTA = sys.argv[1] if len(sys.argv) > 1 else "Doggy_Day_Care_-_PRODUCCION.xlsx"
wb = load_workbook(RUTA, read_only=True, data_only=True)
avisos = []


# ---------- utilidades ----------
def q(v):
    """Valor Python -> literal SQL."""
    if v is None or v == "":
        return "null"
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, (int, float)):
        return repr(v)
    if isinstance(v, datetime):
        return "'" + v.isoformat(sep=" ") + "'"
    if isinstance(v, date):
        return "'" + v.isoformat() + "'"
    return "'" + str(v).replace("'", "''") + "'"


def arr(txt):
    if not txt:
        return "null"
    partes = [p.strip() for p in str(txt).split(",") if p.strip()]
    return "array[" + ",".join(q(p) for p in partes) + "]"


def solo_fecha(v):
    return v.date() if isinstance(v, datetime) else v


def uid(v, prefijo):
    return str(v).replace(prefijo, "", 1) if v else None


def norm(n):
    return re.sub(r"\s+", " ", str(n or "")).strip()


def metodo(m):
    m = norm(re.sub(r"[^\w\s/]", "", str(m or ""), flags=re.UNICODE))
    return m or None


def insertar(tabla, cols, filas, lote=200):
    out = []
    for i in range(0, len(filas), lote):
        tro = filas[i:i + lote]
        vals = ",\n".join("  (" + ", ".join(f) + ")" for f in tro)
        out.append(f"insert into {tabla} ({', '.join(cols)}) values\n{vals};\n")
    return "".join(out)


def filas_hoja(nombre, desde=2, ancho=12):
    """Filas de una hoja, rellenadas con None hasta `ancho` columnas."""
    for r in wb[nombre].iter_rows(min_row=desde, values_only=True):
        r = list(r)
        yield tuple(r + [None] * (ancho - len(r)))


def tabla_con_cabecera(nombre):
    it = wb[nombre].iter_rows(values_only=True)
    cab = [c for c in next(it)]
    n = 0
    while n < len(cab) and cab[n] is not None:
        n += 1
    cab = cab[:n]
    for r in it:
        if r and r[0] is not None:
            yield dict(zip(cab, r[:n]))


# ---------- 1. BASE ----------
sql1 = ["-- Servicios, clientes, perros, hotel y eventos\nbegin;\n"]

servicios = {}
for r in wb["CONFIG"].iter_rows(min_row=2, max_row=80, values_only=True):
    if len(r) > 7 and r[6] and r[7] is not None:
        nombre = norm(r[6])
        if nombre == "Guareria":  # errata en el Excel
            nombre = "Guarderia"
        servicios[nombre] = float(r[7])
sql1.append(insertar("servicios", ["nombre", "precio"],
                     [[q(k), q(v)] for k, v in servicios.items()]))

clientes_ids = set()
filas = []
for d in tabla_con_cabecera("DB_CLIENTES"):
    cid = uid(d["CLIENTE_ID"], "CLI-")
    clientes_ids.add(cid)
    filas.append([q(cid), q(d["ESTADO"] or "ACTIVO"), q(d["ORIGEN"]), q(d["FECHA_ALTA"]),
                  q(d["NOMBRE_COMPLETO"] or "Sin nombre"), q(d["TIPO_DOCUMENTO"]),
                  q(d["NUMERO_DOCUMENTO"]), q(d["TELEFONO_WHATSAPP"]),
                  q(d["TELEFONO_ALTERNATIVO"]), q(d["EMAIL"]), q(d["DIRECCION"]),
                  q(d["CODIGO_POSTAL"]), q(d["LOCALIDAD"]), q(d["IDIOMA"]),
                  q(d["CONTACTO_EMERGENCIA_NOMBRE"]), q(d["CONTACTO_EMERGENCIA_TELEFONO"]),
                  q(d["CONTACTO_EMERGENCIA_RELACION"]), q(d["METODO_RECOGIDA"]),
                  q(d["INSTRUCCIONES_RECOGIDA"]), q(norm(d["NOMBRE_CONFIG"]) or None)])
sql1.append(insertar("clientes",
    ["id", "estado", "origen", "fecha_alta", "nombre_completo", "tipo_documento",
     "numero_documento", "telefono_whatsapp", "telefono_alternativo", "email", "direccion",
     "codigo_postal", "localidad", "idioma", "contacto_emergencia_nombre",
     "contacto_emergencia_telefono", "contacto_emergencia_relacion", "metodo_recogida",
     "instrucciones_recogida", "nombre_config"], filas))

mapa_perros = {}  # nombre operativo -> perro_id
catalogo_perros = []  # (perro_id, nombre, nombre operativo)
filas = []
for d in tabla_con_cabecera("DB_PERROS"):
    pid = uid(d["PERRO_ID"], "PER-")
    cid = uid(d["CLIENTE_ID"], "CLI-")
    if cid not in clientes_ids:
        avisos.append(f"Perro {d['NOMBRE']}: su cliente {cid} no existe; se omite.")
        continue
    op = norm(d.get("NOMBRE_CONFIG") or d["NOMBRE"])
    mapa_perros[op] = pid
    catalogo_perros.append((pid, norm(d["NOMBRE"]), op))
    ruta = d.get("RUTA")
    ruta = int(ruta) if isinstance(ruta, (int, float)) else None
    orden = d.get("ORDEN_RUTA")
    orden = int(orden) if isinstance(orden, (int, float)) else None
    filas.append([q(pid), q(cid), q(d["ESTADO"] or "ACTIVO"), q(d["FECHA_ALTA"]),
                  q(norm(d["NOMBRE"])), q(op), q(d["IDENTIFICADOR"]), q(d["SEXO"]),
                  q(d["RAZA"]), q(solo_fecha(d["FECHA_NACIMIENTO"])), q(d["MICROCHIP"]),
                  q(d["ESTERILIZADO"]),
                  q(d["PESO_KG"] if isinstance(d["PESO_KG"], (int, float)) else None),
                  q(d["VETERINARIO"]), q(d["TELEFONO_VETERINARIO"]),
                  q(d["ALERGIAS_INTOLERANCIAS"]), q(d["ENFERMEDADES_LESIONES"]),
                  q(d["MEDICACION"]), q(d["MIEDOS_REACCIONES"]), q(d["TENDENCIA_ESCAPE"]),
                  q(d["COMPORTAMIENTO"]), q(d["CELO_ESTADO"]),
                  q(solo_fecha(d["CELO_FECHA_INICIO"])), q(d["FOTO_URL"]),
                  q(d["PRECIO_INTERNO"] if isinstance(d["PRECIO_INTERNO"], (int, float)) else None),
                  arr(d["DIAS_CONTRATADOS"]), q(d["TIPO_PLANIFICACION"]), q(ruta), q(orden),
                  q(solo_fecha(d["FECHA_INICIO_SERVICIO"])), q(solo_fecha(d["FECHA_BAJA_SERVICIO"])),
                  q(d["OBSERVACIONES"])])
sql1.append(insertar("perros",
    ["id", "cliente_id", "estado", "fecha_alta", "nombre", "nombre_config", "identificador",
     "sexo", "raza", "fecha_nacimiento", "microchip", "esterilizado", "peso_kg", "veterinario",
     "telefono_veterinario", "alergias_intolerancias", "enfermedades_lesiones", "medicacion",
     "miedos_reacciones", "tendencia_escape", "comportamiento", "celo_estado",
     "celo_fecha_inicio", "foto_url", "precio_interno", "dias_contratados",
     "tipo_planificacion", "ruta", "orden_ruta", "fecha_inicio_servicio",
     "fecha_baja_servicio", "observaciones"], filas))

# Rutas: RUTAS_APP manda sobre DB_PERROS (recorrido, orden y temporal)
upd = []
for r in filas_hoja("RUTAS_APP"):
    if r[0] is None:
        continue
    pid = mapa_perros.get(norm(r[0]))
    if not pid:
        continue
    rec = int(r[1]) if isinstance(r[1], (int, float)) else None
    ordn = int(r[2]) if isinstance(r[2], (int, float)) else None
    upd.append(f"update perros set ruta = {q(rec)}, orden_ruta = {q(ordn)}, "
               f"temporal = {q(bool(r[3]))} where id = {q(pid)};")
sql1.append("\n".join(upd) + "\n")

sql1.append(insertar("hotel_clientes", ["perro", "cliente", "telefono", "actualizado_en"],
    [[q(norm(r[0])), q(r[1]), q(r[2]), q(r[3])]
     for r in filas_hoja("HOTEL_CLIENTES") if r[0]]))

sql1.append(insertar("eventos",
    ["id", "tipo", "fecha", "titulo", "perro_o_persona", "notas", "repeticion",
     "creado_en", "actualizado_en"],
    [[q(uid(r[0], "EV-")), q(r[1]), q(r[2]), q(r[3]), q(r[4]), q(r[5]), q(r[6]),
      q(r[7]), q(r[8])] for r in filas_hoja("EVENTOS_APP") if r[0]]))
sql1.append("commit;\n")


# ---------- 2. CAJA: cierres, pagos, gastos, cajas personales ----------
def _sin_sufijo(n):
    return re.sub(r"(?:\s*\([IV]\))+\s*$", "", norm(n), flags=re.I).strip()


def _k(n):
    import unicodedata
    t = unicodedata.normalize("NFD", _sin_sufijo(n))
    return "".join(c for c in t if not unicodedata.combining(c)).lower().strip()


_alias, _operativos = {}, {}
for _pid, _nom, _op in catalogo_perros:
    _alias.setdefault(_k(_nom), {})[_pid] = 1
    _alias.setdefault(_k(_op), {})[_pid] = 1
    _operativos.setdefault(_k(_op), {})[_pid] = 1
IDENT, AMBIGUOS = {}, set()
for _n in _alias:
    _opc = list(_operativos.get(_n) or _alias[_n])
    if len(_opc) == 1:
        IDENT[_n] = _opc[0]
    else:
        AMBIGUOS.add(_n)


def id_perro(nombre):
    """perro_id si el nombre identifica a un único perro; None si es desconocido o ambiguo."""
    return IDENT.get(_k(nombre))


def es_ambiguo(nombre):
    return _k(nombre) in AMBIGUOS


pagos = []
for r in filas_hoja("PAGOS", 7):
    if r[1] is not None and r[2] is not None and isinstance(r[3], (int, float)):
        pagos.append((solo_fecha(r[1]), norm(r[2]), float(r[3]), metodo(r[4]), r[5]))
clave = {(p[0], p[1], p[2]) for p in pagos}

cierres_pag = list(filas_hoja("CIERRES_PAGOS", 2))
extra = 0
for r in cierres_pag:
    if r[1] is None or not isinstance(r[3], (int, float)):
        continue
    k = (solo_fecha(r[1]), norm(r[2]), float(r[3]))
    if k not in clave:
        pagos.append((k[0], k[1], k[2], metodo(r[4]), r[5]))
        extra += 1
if extra:
    avisos.append(f"{extra} pagos cerrados solo estaban en CIERRES_PAGOS; se incluyen.")

gastos = []
for r in filas_hoja("GASTOS", 14):
    if r[1] is not None and r[2] is not None and isinstance(r[4], (int, float)):
        gastos.append((solo_fecha(r[1]), norm(r[2]), r[3], float(r[4]), bool(r[5]),
                       metodo(r[6]), r[7], r[9]))

cierres = {}
for p in pagos:
    if p[4]:
        c = cierres.setdefault(p[4], {"persona": p[3], "fecha": p[0], "total": 0.0})
        c["total"] += p[2]
        c["fecha"] = max(c["fecha"], p[0])
for g in gastos:
    if g[7] and g[7] not in cierres:
        cierres[g[7]] = {"persona": g[5], "fecha": g[0], "total": None}

sql2 = ["-- Cierres de caja, pagos, gastos y cajas personales\nbegin;\n"]
sql2.append(insertar("cierres_caja", ["id", "persona", "fecha", "total"],
    [[q(k), q(v["persona"] or "Sin asignar"), q(v["fecha"]),
      q(round(v["total"], 2) if v["total"] is not None else None)]
     for k, v in sorted(cierres.items())]))

sin_perro = Counter()
filas = []
for f, nom, imp, caja, cierre in pagos:
    pid = id_perro(nom)
    if not pid:
        sin_perro[nom] += 1
    filas.append([q(f), q(pid), q(nom), q(imp), q(caja), q(cierre)])
sql2.append(insertar("pagos", ["fecha", "perro_id", "nombre_perro", "importe", "caja", "cierre_id"], filas))
if sin_perro:
    avisos.append("Pagos con nombre que no coincide con ningún perro (se guardan solo con el nombre): "
                  + ", ".join(f"{k} ({v})" for k, v in sin_perro.most_common()))

sql2.append(insertar("gastos",
    ["fecha", "concepto", "categoria", "importe", "iva", "metodo", "notas", "cierre_id"],
    [[q(g[0]), q(g[1]), q(g[2]), q(g[3]), q(g[4]), q(g[5]), q(g[6]), q(g[7])] for g in gastos]))

sql2.append(insertar("cajas_personas_movimientos",
    ["fecha_hora", "persona", "tipo", "importe", "notas", "id_solicitud"],
    [[q(r[0]), q(r[1]), q(r[2]), q(r[3] or 0), q(r[4]), q(r[5])]
     for r in filas_hoja("CAJA_PERSONAS_APP") if r[0] and r[1]]))
sql2.append("commit;\n")

# ---------- 3. ASISTENCIA (hojas mensuales) ----------
# Se abre el libro completo para leer el color de fondo de la celda del perro:
# verde = perro previsto ese día (misma regla que usaba la app de Apps Script).
import warnings
warnings.filterwarnings("ignore")
wbc = load_workbook(RUTA, read_only=False, data_only=True)


def es_verde(celda):
    c = celda.fill.fgColor if celda.fill and celda.fill.fill_type else None
    if c is None or c.type != "rgb" or not isinstance(c.rgb, str) or len(c.rgb) < 6:
        return False
    n = int(c.rgb[-6:], 16)
    rojo, verde, azul = (n >> 16) & 255, (n >> 8) & 255, n & 255
    return verde >= rojo + 18 and verde >= azul + 12


vistos = {}
rango_mes = {}
libres = Counter()
omitidas_ambiguas = Counter()
for mes in ["JULIO", "AGOSTO", "SEPTIEMBRE", "OCTUBRE", "NOVIEMBRE", "DICIEMBRE"]:
    for celdas in wbc[mes].iter_rows(min_row=1, max_row=1000):
        r = [c.value for c in celdas]
        for g in range((len(r) - 1) // 10):  # semanas x días: bloques de 10 columnas desde la B
            o = 1 + 10 * g
            if len(r) <= o + 5:
                continue
            f, ok, nombre, serv, anad, canc = r[o:o + 6]
            if not isinstance(f, datetime) or not isinstance(nombre, str) or not nombre.strip():
                continue
            rango_mes.setdefault(mes, [f.date(), f.date()])
            rango_mes[mes][0] = min(rango_mes[mes][0], f.date())
            rango_mes[mes][1] = max(rango_mes[mes][1], f.date())
            nombre = norm(nombre)
            if es_ambiguo(nombre) and not (ok or anad):
                omitidas_ambiguas[_k(nombre)] += 1
                continue
            pid = id_perro(nombre)
            if not pid:
                libres[nombre] += 1
            serv = norm(serv) or "Guarderia"
            if serv == "Guareria":
                serv = "Guarderia"
            clave_a = (f.date(), pid or nombre)
            fila = [q(f.date()), q(pid), q(None if pid else nombre), q(serv),
                    q(bool(ok)), q(bool(anad)), q(bool(canc)), q(es_verde(celdas[o + 2]))]
            if clave_a in vistos:
                avisos.append(f"Asistencia duplicada {f.date()} {nombre}; se conserva la primera.")
                continue
            vistos[clave_a] = fila

if omitidas_ambiguas:
    avisos.append("Filas antiguas con nombre ambiguo y sin asistencia (se omiten, como en la app original): "
                  + ", ".join(f"{k} ({v})" for k, v in omitidas_ambiguas.most_common()))
faltan = {f[3].strip("'") for f in vistos.values()} - set(servicios)
filas_asist = list(vistos.values())
TAM = 1800  # filas por archivo, para que quepa cómodo en el editor SQL
trozos = [filas_asist[i:i + TAM] for i in range(0, len(filas_asist), TAM)]
archivos_asistencia = []
for n, trozo in enumerate(trozos, 1):
    partes = [f"-- Asistencia diaria, parte {n} de {len(trozos)}\nbegin;\n"]
    if n == 1:
        for sv in sorted(faltan):
            partes.append(f"insert into servicios (nombre, precio) values ({q(sv)}, 0) on conflict do nothing;\n")
    partes.append(insertar("asistencia",
        ["fecha", "perro_id", "nombre_libre", "servicio", "ok", "anadido", "cancelado", "previsto"],
        trozo, lote=300))
    partes.append("commit;\n")
    archivos_asistencia.append((f"seed_4_asistencia_{n}.sql", partes))
for sv in sorted(faltan):
    avisos.append(f"Servicio '{sv}' no estaba en CONFIG; se crea con precio 0.")
if libres:
    avisos.append("Asistencia con nombres sin perro asociado (hotel/transporte): "
                  + ", ".join(f"{k} ({v})" for k, v in libres.most_common(12)))


# ---------- 4. CARGOS (hoja BALANCE) Y PERIODOS MENSUALES ----------
from datetime import timedelta
cargos = []
for r in filas_hoja("BALANCE", 7):
    if r[1] is not None and r[2] and isinstance(r[4], (int, float)) and hasattr(r[1], "year"):
        nom = norm(r[2])
        cargos.append([q(solo_fecha(r[1])), q(id_perro(nom)), q(nom), q(norm(r[3]) or "Guarderia"), q(float(r[4]))])
orden_meses = ["JULIO", "AGOSTO", "SEPTIEMBRE", "OCTUBRE", "NOVIEMBRE", "DICIEMBRE"]
indices = {"JULIO": 6, "AGOSTO": 7, "SEPTIEMBRE": 8, "OCTUBRE": 9, "NOVIEMBRE": 10, "DICIEMBRE": 11}
periodos = []
for i, m in enumerate(orden_meses):
    ini, fin = rango_mes[m]
    if i + 1 < len(orden_meses):  # el mes acaba el día anterior al inicio del siguiente
        fin = rango_mes[orden_meses[i + 1]][0] - timedelta(days=1)
    periodos.append([q(m.capitalize()), q(indices[m]), q(ini), q(fin)])
sql4 = ["-- Cargos generados (BALANCE) y periodos mensuales\nbegin;\n"]
sql4.append(insertar("periodos", ["nombre", "indice", "inicio", "fin"], periodos))
sql4.append(insertar("cargos", ["fecha", "perro_id", "nombre_perro", "servicio", "cargo"], cargos, lote=300))
sql4.append("commit;\n")
n_ok = sum(1 for f in vistos.values() if f[4] == "true" or f[5] == "true")
if abs(n_ok - len(cargos)) > 0:
    avisos.append(f"Comprobación: {len(cargos)} cargos en BALANCE frente a {n_ok} asistencias confirmadas/añadidas.")

# ---------- salida ----------
for nombre, partes in [("seed_1_base.sql", sql1), ("seed_2_caja.sql", sql2), ("seed_3_cargos_periodos.sql", sql4)] + archivos_asistencia:
    with open(nombre, "w", encoding="utf-8") as f:
        f.write("".join(partes))

print(f"clientes {len(clientes_ids)} | perros {len(set(mapa_perros.values()))} | "
      f"pagos {len(pagos)} | cargos {len(cargos)} | gastos {len(gastos)} | cierres {len(cierres)} | asistencia {len(vistos)}")
for a in avisos:
    print("AVISO:", a)
