"""Rebuild the local IMSS Bienestar map catalog from the public CLUES workbook.

Source: https://www.dgis.salud.gob.mx/contenidos/intercambio/clues_gobmx.html
Snapshot: https://gobi.salud.gob.mx/gobi/catalogos/catalogosmaestros/ESTABLECIMIENTO_SALUD_202609.xlsx?V=2026.10.27
Usage: python scripts/import-imss-bienestar.py tmp/ESTABLECIMIENTO_SALUD_202609.xlsx
Requires only the Python standard library. Check the column names, update
PUBLIC_FACILITIES_DATE and review the tests when changing snapshots.
"""
import argparse
from collections import Counter
import json
from pathlib import Path
import re
from unicodedata import normalize
from xml.etree import ElementTree
from zipfile import ZipFile

OUTPUT = Path(__file__).resolve().parents[1] / "src/data/imssBienestar.json"
COLUMNS = {
    "A": "CLUES", "B": "CLAVE DE LA INSTITUCION", "E": "ENTIDAD", "G": "MUNICIPIO",
    "I": "LOCALIDAD", "L": "CLAVE DEL TIPO ESTABLECIMIENTO", "O": "NOMBRE DE TIPOLOGIA",
    "R": "NOMBRE DE LA UNIDAD", "U": "TIPO DE VIALIDAD", "V": "VIALIDAD",
    "W": "NUMERO EXTERIOR", "AA": "ASENTAMIENTO", "AB": "CODIGO POSTAL",
    "AE": "ESTATUS DE OPERACION", "BH": "LATITUD", "BI": "LONGITUD",
}
KINDS = {"1": "clinic", "2": "hospital"}
# In the September snapshot these locations lie over 100 km from all other
# operating non-IMB units in the same municipality (at least three). Omit
# those exact coordinates rather than substituting an unverified position.
OUTLIERS = {
    ("TCIMB002652", 21.144522, -98.4196),
    ("MNIMB002540", 19.972332, -100.058762),
    ("MNIMB003136", 19.976823, -101.304894),
    ("MNIMB003824", 19.876627, -101.072282),
    ("OCIMB005286", 16.585, -95.7687),
    ("OCIMB003816", 17.0490405, -96.7316562),
}
ACRONYMS = set("""
    IMSS ISSSTE IMB UNEME UNEMES CISAME CECOSAMA CAPASITS CAAPS CEAPS CESSA
    CSU CSR CS HC HG HM HE HRAE DEDICAM SORID SORYD VIH SIDA CAPA UMAPS
    DIF SSA INDECO INFONAVIT PEMEX SEP UNAM CDMX BC CAIRRS CESA II III IV VI VII VIII IX
    XII XIII XIV XV XVI XVII XVIII XIX XX XXI
""".split())
PARTICLES = set("DE DEL LA LAS EL LOS Y E EN CON PARA A".split())
# The source omits accents systematically on states and municipalities.
ACCENTS = {
    normalize("NFKD", name).encode("ascii", "ignore").decode().upper(): name
    for name in """
        México Michoacán Potosí Yucatán Coyoacán Cuauhtémoc Álvaro Obregón
        Tláhuac Juárez Culiacán Othón Cárdenas Cunduacán Álvarez Chilón
        José Rincón Alarcón Lázaro Benítez López María Díaz Martínez Nicolás
        Ángel Sánchez Pérez Ramírez León García González Andrés Cristóbal
        Martín Sebastián Simón Tomás Hernández Rodríguez Suárez Jesús
        Clínica Clínicas Pediátrico Médico Médicos Médicas Médica Atención
        Oncológica Cirugía Quirúrgica Río Mazatlán Quintín Gutiérrez
        Ávila Úrsulo Sección Número
    """.split()
}


def elements(book, path, tag):
    with book.open(path) as stream:
        for _, elem in ElementTree.iterparse(stream):
            if elem.tag.endswith("}" + tag):
                yield elem
                elem.clear()


def rows(book):
    words = [" ".join("".join(e.itertext()).split())
             for e in elements(book, "xl/sharedStrings.xml", "si")]
    for row in elements(book, "xl/worksheets/sheet1.xml", "row"):
        fields = {}
        for cell in row:
            column = cell.attrib["r"].rstrip("0123456789")
            if column not in COLUMNS:
                continue
            value = cell.findtext("{*}v", "")
            fields[column] = words[int(value)] if value and cell.get("t") == "s" else value
        yield fields


def display(text):
    text = text.strip().upper()

    def word(match):
        value = match[0]
        if value in ACRONYMS:
            return value
        if match.start() and text[match.start()-1].isdigit() and value in {"RA", "DA", "ER", "TA", "RO", "A", "O"}:
            return value.lower()
        if match.start() and value in PARTICLES and text[match.start()-1] == " " and text[match.end():match.end()+1] != ".":
            return value.lower()
        return ACCENTS.get(value, value.capitalize())

    return re.sub(r"[A-ZÁÉÍÓÚÜÑ]+", word, text)


def address(row):
    road = row.get("V", "")
    prefix = row.get("U", "")
    number = row.get("W", "")
    area = row.get("AA", "")
    if area in {"", "SIN NOMBRE", "SIN INFORMACIÓN", "SIN INFORMACION", "NO ESPECIFICADO"}:
        area = row.get("I", "")
    if not road or road in {"SIN NOMBRE", "NINGUNO", "NO ESPECIFICADO"}:
        return display(area)
    if prefix == "NINGUNO" or road.startswith(prefix + " "):
        prefix = ""
    street = display(f"{prefix} {road}")
    if number:
        street += " " + ("s/n" if number in {"SIN NÚMERO", "SIN NUMERO"} else display(number))
    return ", ".join(filter(None, [street, display(area)]))


def facility(row):
    # IMB identifies the public agency. IMO is the separate historical program.
    if row.get("B") != "IMB" or row.get("AE") != "EN OPERACION":
        return None
    kind = KINDS.get(row.get("L"))
    if not kind or "MÓVIL" in row.get("O", ""):
        return None
    if not row.get("BH") or not row.get("BI"):
        return None
    lat, lon = float(row["BH"]), float(row["BI"])
    if not (14.4 <= lat <= 32.8 and -118.5 <= lon <= -86.5):
        return None
    if (row["A"], lat, lon) in OUTLIERS:
        return None
    return [row["A"], kind, display(row["R"]), display(row["E"]), display(row["G"]),
            address(row), row.get("AB", ""), lat, lon]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("workbook", type=Path)
    args = parser.parse_args()
    with ZipFile(args.workbook) as book:
        source = rows(book)
        if next(source) != COLUMNS:
            raise ValueError("El formato del catálogo CLUES cambió. Revisar las columnas.")
        records = [unit for row in source if (unit := facility(row))]
    if not records or len({row[0] for row in records}) != len(records):
        raise ValueError("Catálogo vacío o CLUES duplicadas.")
    records.sort(key=lambda record: record[0])
    lines = [json.dumps(row, ensure_ascii=False, separators=(",", ":")) for row in records]
    OUTPUT.parent.mkdir(exist_ok=True)
    with OUTPUT.open("w", encoding="utf-8", newline="\n") as stream:
        stream.write("[\n" + ",\n".join(lines) + "\n]\n")
    print(len(records), dict(Counter(row[1] for row in records)), len({row[3] for row in records}), "entidades")


if __name__ == "__main__":
    main()
