import { 
  Document, 
  Packer, 
  Paragraph, 
  TextRun, 
  HeadingLevel, 
  AlignmentType, 
  Table, 
  TableRow, 
  TableCell, 
  WidthType,
  BorderStyle
} from 'docx';
import { saveAs } from 'file-saver';
import { Shooting, CalendarContent, Client } from '../types';

export const exportShootingScriptsToDocx = async (
  shooting: Shooting, 
  contents: CalendarContent[], 
  client: Client | undefined
) => {
  const doc = new Document({
    sections: [{
      properties: {},
      children: [
        new Paragraph({
          text: `PLAN DE RODAJE: ${shooting.name || 'Jornada de Producción'}`,
          heading: HeadingLevel.HEADING_1,
          alignment: AlignmentType.CENTER,
          spacing: { after: 200 },
        }),
        new Paragraph({
          children: [
            new TextRun({ text: `Cliente: `, bold: true }),
            new TextRun({ text: client?.name || 'No especificado' }),
          ],
          spacing: { after: 100 },
        }),
        new Paragraph({
          children: [
            new TextRun({ text: `Fecha: `, bold: true }),
            new TextRun({ text: shooting.date || 'No definida' }),
          ],
          spacing: { after: 100 },
        }),
        new Paragraph({
          children: [
            new TextRun({ text: `Locación: `, bold: true }),
            new TextRun({ text: shooting.location || 'No especificada' }),
          ],
          spacing: { after: 100 },
        }),
        new Paragraph({
          children: [
            new TextRun({ text: `Horario: `, bold: true }),
            new TextRun({ text: `${shooting.startTime || '--:--'}hs a ${shooting.endTime || '--:--'}hs` }),
          ],
          spacing: { after: 400 },
        }),

        new Paragraph({
          text: "DETALLE DE PIEZAS A GRABAR",
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 400, after: 200 },
        }),

        ...contents.flatMap((content, index) => [
          new Paragraph({
             children: [
               new TextRun({ text: `${index + 1}. ${content.title || 'Sin título'}`, bold: true, size: 28 }),
             ],
             spacing: { before: 300, after: 100 },
             border: {
               bottom: { color: "auto", space: 1, style: BorderStyle.SINGLE, size: 6 }
             }
          }),
          new Paragraph({
            children: [
              new TextRun({ text: `Formato: `, bold: true }),
              new TextRun({ text: content.format || 'No especificado' }),
            ],
            spacing: { after: 100 },
          }),
          new Paragraph({
            children: [
              new TextRun({ text: "GUIÓN / INSTRUCCIONES:", bold: true }),
            ],
            spacing: { before: 100, after: 100 },
          }),
          ...(String(content.script || "Sin guión definido.")).split('\n').map(line => 
            new Paragraph({
              children: [new TextRun({ text: line || '' })],
              spacing: { after: 50 },
            })
          ),
          new Paragraph({
            children: [
              new TextRun({ text: "OBSERVACIONES:", bold: true }),
            ],
            spacing: { before: 200, after: 100 },
          }),
          ...(String(content.shootingObservations || "Sin observaciones previas.")).split('\n').map(line => 
            new Paragraph({
              children: [new TextRun({ text: line || '' })],
              spacing: { after: 50 },
            })
          ),
        ])
      ],
    }],
  });

  try {
    const blob = await Packer.toBlob(doc);
    const fileName = `Comanda_Grabacion_${(client?.fantasyName || client?.name || 'Cliente').replace(/[^a-z0-9]/gi, '_')}_${(shooting.date || 'Sin_Fecha').replace(/[^a-z0-9]/gi, '_')}.docx`;
    saveAs(blob, fileName);
  } catch (err) {
    console.error("Error generating DOCX:", err);
    throw new Error("No se pudo generar el documento. Verifique que los datos de la comanda sean correctos.");
  }
};
