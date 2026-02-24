import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import fs from 'fs';
import path from 'path';

async function createSample() {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([600, 400]);
  const font = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  page.drawText('FORMULARIO DE REGISTRO MAESTRO', {
    x: 50,
    y: 350,
    size: 20,
    font,
    color: rgb(0, 0, 0.5),
  });

  page.drawText('Nombre:', { x: 50, y: 300, size: 12 });
  page.drawText('____________________', { x: 120, y: 300, size: 12 });

  page.drawText('Email:', { x: 50, y: 250, size: 12 });
  page.drawText('____________________', { x: 120, y: 250, size: 12 });

  page.drawText('Empresa:', { x: 50, y: 200, size: 12 });
  page.drawText('____________________', { x: 120, y: 200, size: 12 });

  const pdfBytes = await pdfDoc.save();
  const dir = path.join(process.cwd(), 'storage', 'templates');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  
  fs.writeFileSync(path.join(dir, 'registro_base.pdf'), pdfBytes);
  console.log('Sample template created: registro_base.pdf');
}

createSample();
