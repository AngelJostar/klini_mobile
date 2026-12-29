from pathlib import Path
from base64 import b64encode
from io import BytesIO
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor
root=Path(__file__).resolve().parents[2]
files=Path(__file__).parent
out=root/'output/registro'
(out/'pantallas').mkdir(exist_ok=True,parents=True)
assets=root/'reference/android-zip-review-2026-10-27/klini-mobile/assets'
html=(files/'registro.html').read_text('utf-8')
js=(files/'registro.js').read_text('utf-8')
sample=BytesIO()
c=canvas.Canvas(sample,pagesize=(360,440))
c.setTitle('Perfil de lípidos · Ejemplo de Klini')
c.setFillColor(HexColor('#082441'))
c.setFont('Helvetica-Bold',22)
c.drawString(26,394,'klini')
c.setFillColor(HexColor('#007976'))
c.setFont('Helvetica-Bold',10)
c.drawRightString(334,396,'DEMOSTRACIÓN')
c.setFillColor(HexColor('#082441'))
c.setFont('Helvetica-Bold',24)
c.drawString(26,330,'Perfil de lípidos')
for i,(key,value) in enumerate([('Tipo de registro','Laboratorio'),('Fecha','27 de diciembre de 2026'),('Institución','Hospital del Valle'),('Especialidad','Cardiología')]):
    y=278-i*41
    c.setStrokeColor(HexColor('#DDE7EC'))
    c.line(26,y-14,334,y-14)
    c.setFont('Helvetica-Bold',11)
    c.drawString(26,y,key)
    c.setFont('Helvetica',11)
    c.drawRightString(334,y,value)
c.setFont('Helvetica',11)
c.drawString(26,60,'Archivo de ejemplo para probar el flujo de Klini.')
c.drawString(26,44,'No contiene resultados clínicos.')
c.showPage()
c.save()
html=html.replace('/*APP*/',js).replace('__PDF__',b64encode(sample.getvalue()).decode())
for key,img in [('__LOGO__','klini-logo.png'),('__AVATAR__','account-sofia.png')]:
    html=html.replace(key,b64encode((assets/img).read_bytes()).decode())
(out/'Klini_Agregar_registro.html').write_text(html,'utf-8')

