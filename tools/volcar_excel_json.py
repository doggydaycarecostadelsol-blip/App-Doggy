#!/usr/bin/env python3
"""Solo para pruebas: vuelca el Excel original a JSON con la misma forma que lee ExcelJS
(valores de celda y color de relleno), para probar excel-original.js sin navegador.
Uso: python volcar_excel_json.py Excel.xlsx salida.json"""
import json, sys, datetime
from openpyxl import load_workbook
import warnings; warnings.filterwarnings("ignore")

ruta, salida = sys.argv[1], sys.argv[2]
wb = load_workbook(ruta, read_only=False, data_only=True)
HOJAS = ["JULIO","AGOSTO","SEPTIEMBRE","OCTUBRE","NOVIEMBRE","DICIEMBRE","CONFIG","DB_CLIENTES","DB_PERROS",
         "RUTAS_APP","HOTEL_CLIENTES","EVENTOS_APP","PAGOS","CIERRES_PAGOS","GASTOS","CAJA_PERSONAS_APP","BALANCE"]
MESES = HOJAS[:6]

def valor(v):
    if isinstance(v, datetime.datetime): return {"$d": v.strftime("%Y-%m-%dT%H:%M:%S.000Z")}
    if isinstance(v, datetime.date): return {"$d": v.strftime("%Y-%m-%dT00:00:00.000Z")}
    return v

def relleno(c):
    f = c.fill
    if not f or not f.fill_type: return None
    x = f.fgColor
    return x.rgb if x.type == "rgb" and isinstance(x.rgb, str) else None

salida_json = {}
for n in HOJAS:
    ws = wb[n]
    limite = 120 if n in MESES else ws.max_row          # los meses: hasta 120 para comprobar que se ignora >100
    celdas = {}
    for fila in ws.iter_rows(min_row=1, max_row=limite):
        for c in fila:
            if c.value is None and not (n in MESES and relleno(c)): continue
            celdas[f"{c.row},{c.column}"] = [valor(c.value), relleno(c) if n in MESES else None]
    salida_json[n] = {"rowCount": min(ws.max_row, limite), "columnCount": ws.max_column, "celdas": celdas}
json.dump(salida_json, open(salida, "w"), ensure_ascii=False)
print("volcado:", {k: len(v["celdas"]) for k, v in salida_json.items() if k in ("NOVIEMBRE", "PAGOS")})
