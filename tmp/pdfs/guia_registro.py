"""Genera la guía de Klini con seis capturas. Usa --demo para probar las referencias."""

import argparse
import os
from pathlib import Path

from PIL import Image
from reportlab.lib.colors import HexColor
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas
from reportlab.platypus import Paragraph


ROOT = Path(__file__).resolve().parents[2]
TEMP = ROOT / "tmp" / "pdfs"
PAGE_W, PAGE_H = 1080, 900
MARGIN, GAP = 48, 54
COL = (PAGE_W - 2 * MARGIN - 2 * GAP) / 3
SIZE = (780, 1688)
BEZEL = 5
SCREEN_W = COL - 2 * BEZEL
SCREEN_H = SCREEN_W * SIZE[1] / SIZE[0]
PHONE_BOTTOM = PAGE_H - 108 - SCREEN_H - 2 * BEZEL
BG = HexColor("#F6F9FB")
INK = HexColor("#0A2942")
TEAL = HexColor("#007F7B")
BODY = HexColor("#405E76")

HEADLINES = ("Pasos 1 a 3 · Agregar un registro", "Pasos 4 a 6 · Adjuntar y guardar")
STEPS = (
    (
        "Abre el expediente",
        "En <b>Archivo</b>, abre <b>Expediente clínico</b>.<br/>"
        "En la parte inferior de la pantalla, toca <b>Agregar registro</b>.",
    ),
    (
        "Elige el tipo de registro",
        "Para guardar un estudio, selecciona <b>Laboratorio</b>. "
        "Toca <b>Más tipos</b> para ver las demás opciones.",
    ),
    (
        "Completa los datos",
        "Escribe un nombre como «Perfil de lípidos». Indica el padecimiento, "
        "el tipo, la fecha, la especialidad y la institución.<br/><b>Orden</b> solo organiza la lista.",
    ),
    (
        "Adjunta el estudio",
        "Toca <b>Adjuntar foto o PDF</b>. Usa la cámara para tomar una foto, "
        "elige una imagen de la galería o selecciona un PDF.",
    ),
    (
        "Revisa y guarda",
        "Revisa los datos y el archivo en la misma ficha. Puedes tocar <b>Anclar</b> "
        "o añadir información en <b>Más detalles</b>. Al terminar, toca <b>Guardar registro</b>.",
    ),
    (
        "Encuentra tu registro",
        "Vuelves automáticamente al expediente.<br/>El registro se resalta unos segundos. "
        "Si lo anclaste, también lo verás en <b>Anclados</b>.",
    ),
)


def register_fonts():
    fonts = Path(os.environ.get("WINDIR", "C:/Windows")) / "Fonts"
    for name, filename in (
        ("UI", "segoeui.ttf"),
        ("UI-Semibold", "seguisb.ttf"),
        ("UI-Bold", "segoeuib.ttf"),
    ):
        pdfmetrics.registerFont(TTFont(name, str(fonts / filename)))
    pdfmetrics.registerFontFamily("UI", normal="UI", bold="UI-Semibold")


def wordmark(c, x, y):
    """Dibuja el logotipo de trazo redondo en vectores."""
    c.saveState()
    c.translate(x, y)
    c.scale(0.503, 0.503)
    c.setStrokeColor(INK)
    c.setLineCap(1)
    c.setLineJoin(1)
    c.setLineWidth(7.5)
    c.lines([
        (4, 4, 4, 38), (4, 19, 20, 30), (4, 19, 20, 4),
        (32, 4, 32, 38), (48, 4, 48, 26), (104, 4, 104, 26),
    ])
    arch = c.beginPath()
    arch.moveTo(63, 4)
    arch.lineTo(63, 15)
    arch.curveTo(63, 32, 86, 32, 86, 15)
    arch.lineTo(86, 4)
    c.drawPath(arch)
    c.setFillColor(HexColor("#00A8A5"))
    for center in (48, 104):
        c.circle(center, 37, 4.1, stroke=0, fill=1)
    c.restoreState()


def header(c, page):
    y = PAGE_H - 41
    wordmark(c, MARGIN, y - 4)
    c.setLineWidth(1)
    c.setStrokeColor(HexColor("#C3D5E3"))
    c.line(MARGIN + 70, y - 4, MARGIN + 70, y + 15)
    c.setFillColor(BODY)
    c.setFont("UI", 14.5)
    c.drawString(MARGIN + 85, y, "Expediente clínico")
    suffix = " / 02"
    c.setFillColor(TEAL)
    c.setFont("UI-Bold", 14.5)
    c.drawRightString(PAGE_W - MARGIN - pdfmetrics.stringWidth(suffix, "UI", 14.5), y,
                      f"{page + 1:02d}")
    c.setFillColor(BODY)
    c.setFont("UI", 14.5)
    c.drawRightString(PAGE_W - MARGIN, y, suffix)
    c.setFillColor(INK)
    c.setFont("UI-Bold", 30)
    c.drawString(MARGIN - 1, PAGE_H - 81, HEADLINES[page])


def phone(c, x, image):
    y = PHONE_BOTTOM
    h = SCREEN_H + 2 * BEZEL
    r = 32
    c.saveState()
    for pad in range(12, 0, -1):
        c.setFillColor(HexColor("#102B43"), alpha=0.017 * (1 - pad / 13))
        c.roundRect(x - pad, y - 5 - pad, COL + 2 * pad, h + 2 * pad, r + pad,
                    stroke=0, fill=1)
    c.setFillColor(HexColor("#10181F"), alpha=1)
    c.setStrokeColor(HexColor("#576169"))
    c.setLineWidth(1.2)
    c.roundRect(x, y, COL, h, r, stroke=1, fill=1)
    path = c.beginPath()
    path.roundRect(x + BEZEL, y + BEZEL, SCREEN_W, SCREEN_H, r - BEZEL)
    c.clipPath(path, stroke=0, fill=0)
    c.drawImage(str(image), x + BEZEL, y + BEZEL, SCREEN_W, SCREEN_H, mask="auto")
    c.restoreState()


def caption(c, x, step, style):
    title, description = STEPS[step]
    y = PHONE_BOTTOM - 36
    c.setFillColor(TEAL)
    c.setFont("UI-Bold", 15.5)
    c.drawString(x, y, f"{step + 1:02d}")
    c.setFillColor(INK)
    c.setFont("UI-Bold", 18)
    c.drawString(x + 29, y, title)
    paragraph = Paragraph(description, style)
    _, height = paragraph.wrap(COL, y)
    bottom = y - 9 - height
    if bottom < 24:
        raise ValueError(f"El texto del paso {step + 1} supera el margen inferior.")
    paragraph.drawOn(c, x, bottom)


def generate(demo):
    source = TEMP / "registro-ref" if demo else ROOT / "output" / "registro" / "pantallas"
    dest = (TEMP / "guia_registro_demo.pdf" if demo
            else ROOT / "output" / "pdf" / "Klini_Agregar_registro.pdf")
    images = [source / f"{step:02d}.png" for step in range(1, 7)]
    for filename in images:
        with Image.open(filename) as im:
            if im.size != SIZE:
                raise ValueError(f"Se esperaba una captura de 780 x 1688 en {filename}")
            im.verify()
    register_fonts()
    style = ParagraphStyle("Guía", fontName="UI", fontSize=14.5,
                           leading=19, textColor=BODY, splitLongWords=False)
    dest.parent.mkdir(parents=True, exist_ok=True)
    c = Canvas(str(dest), pagesize=(PAGE_W, PAGE_H), pageCompression=1, lang="es-MX")
    c.setTitle("Klini · Cómo agregar un registro al expediente clínico")
    c.setAuthor("Klini")
    c.setSubject("Guía en seis pasos para guardar un estudio de laboratorio")
    for page, title in enumerate(HEADLINES):
        key = f"pasos-{page + 1}"
        c.bookmarkPage(key)
        c.addOutlineEntry(title, key)
        c.setFillColor(BG)
        c.rect(0, 0, PAGE_W, PAGE_H, stroke=0, fill=1)
        header(c, page)
        for col in range(3):
            x = MARGIN + col * (COL + GAP)
            step = page * 3 + col
            phone(c, x, images[step])
            caption(c, x, step, style)
        c.showPage()
    c.save()
    return dest


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--demo", action="store_true", help="Usa las capturas de referencia")
    print(generate(parser.parse_args().demo))
