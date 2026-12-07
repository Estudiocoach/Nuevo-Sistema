import { CalendarContent, CalendarSprint, CalendarWeek, ContentFormat } from '../types';

export function parseCalendarFallback(json: Record<string, unknown>[]): { sprints: CalendarSprint[] } {
  if (!Array.isArray(json)) return { sprints: [] };

  const getVal = (row: Record<string, unknown>, ...keys: string[]) => {
    const rowKeys = Object.keys(row);
    for (const key of keys) {
      const targetKey = key.toLowerCase().trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const found = rowKeys.find((k) => {
        const normalizedK = k.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
        return normalizedK === targetKey;
      });
      if (found && row[found] !== undefined && row[found] !== null && String(row[found]).trim() !== '') {
        return String(row[found]).trim();
      }
    }

    for (const key of keys) {
      const targetKey = key.toLowerCase().trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const found = rowKeys.find((k) => {
        const normalizedK = k.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
        return normalizedK.includes(targetKey);
      });
      if (found && row[found] !== undefined && row[found] !== null && String(row[found]).trim() !== '') {
        return String(row[found]).trim();
      }
    }
    return '';
  };

  const getValDesc = (row: Record<string, unknown>) => {
    const rowKeys = Object.keys(row);
    const targets = ['cuerpo', 'descrip', 'copy desc', 'copy de la descrip'];
    for (const target of targets) {
      const found = rowKeys.find((k) => k.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(target));
      if (found && row[found] !== undefined && row[found] !== null && String(row[found]).trim() !== '') {
        return String(row[found]).trim();
      }
    }
    const foundCopy = rowKeys.find((k) => {
      const mk = k.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      return mk.includes('copy') && !mk.includes('portada') && !mk.includes('titulo');
    });
    if (foundCopy && row[foundCopy] !== undefined && row[foundCopy] !== null && String(row[foundCopy]).trim() !== '') {
      return String(row[foundCopy]).trim();
    }
    return '';
  };

  const sprintsData: Record<number, { name: string; goal: string; weeks: Record<number, CalendarContent[]> }> = {};

  json.forEach((row) => {
    const semanaStr = getVal(row, 'semana', 'week');
    if (!semanaStr) return;

    const weekNumMatch = semanaStr.match(/\d+/);
    const weekNum = weekNumMatch ? parseInt(weekNumMatch[0], 10) : 1;

    const sprintStr = getVal(row, 'sprint');
    const sprintNumMatch = sprintStr.match(/\d+/);
    const sprintNum = sprintNumMatch ? parseInt(sprintNumMatch[0], 10) : Math.ceil(weekNum / 2);

    if (!sprintsData[sprintNum]) {
      sprintsData[sprintNum] = {
        name: getVal(row, 'nombre del sprint', 'sprint name') || `Sprint ${sprintNum}`,
        goal: getVal(row, 'objetivo del sprint', 'sprint goal', 'objetivo') || 'Objetivo importado',
        weeks: {},
      };
    }

    const rowSprintName = getVal(row, 'nombre del sprint', 'sprint name');
    const rowSprintGoal = getVal(row, 'objetivo del sprint', 'sprint goal', 'objetivo');
    if (rowSprintName) sprintsData[sprintNum].name = rowSprintName;
    if (rowSprintGoal) sprintsData[sprintNum].goal = rowSprintGoal;

    if (!sprintsData[sprintNum].weeks[weekNum]) {
      sprintsData[sprintNum].weeks[weekNum] = [];
    }

    const id = Math.random().toString(36).substr(2, 9);
    sprintsData[sprintNum].weeks[weekNum].push({
      id,
      title: getVal(row, 'titulo del contenido', 'título del contenido', 'portada', 'titulo', 'title', 'tema', 'idea') || 'Sin título',
      format: (getVal(row, 'formato', 'format', 'pilar', 'categoria', 'tipo') || 'Reel') as ContentFormat,
      script: getVal(row, 'guion (script para reel)', 'guion (script para reels)', 'guion', 'script', 'texto') || '',
      descriptionCopy: getVal(row, 'cuerpo de la descripción', 'cuerpo de la descripcion', 'copy de leyenda (ig/fb)', 'copy descripcion', 'texto del posteo') || getValDesc(row),
      deliveryDate: getVal(row, 'fecha de entrega', 'entrega', 'delivery', 'fecha') || '',
      publishDate: getVal(row, 'fecha de publicación', 'fecha publicación', 'fecha de publicacion', 'publicacion', 'publicación', 'publica', 'publish') || '',
      driveFinalUrl: getVal(row, 'link drive (final)', 'drive (final)', 'drive final', 'drive', 'link', 'url') || '',
      coverDriveUrl: getVal(row, 'link drive (portada)', 'drive (portada)', 'drive portada') || '',
      photosProcessUrl: getVal(row, 'link drive (recursos/crudos)', 'drive (recursos', 'recursos', 'crudos') || '',
      coverCopy: getVal(row, 'copy de la portada', 'copy portada') || '',
      designCopy: getVal(row, 'cuerpo del diseño (imágenes/carrusel)', 'cuerpo del diseño', 'cuerpo del diseno', 'cuerpo', 'imágenes/carrusel', 'imagenes') || '',
      propertyId: getVal(row, 'rubro', 'categoria', 'categoría') || undefined,
      status: 'Pendiente',
      createdAt: new Date().toLocaleDateString(),
    });
  });

  const sortedSprintNums = Object.keys(sprintsData).map(Number).sort((a, b) => a - b);

  const parsedSprints: CalendarSprint[] = sortedSprintNums.map((sNum) => {
    const sData = sprintsData[sNum];
    const sortedWeekNums = Object.keys(sData.weeks).map(Number).sort((a, b) => a - b);

    return {
      id: `s${sNum}_${Math.random().toString(36).substr(2, 5)}`,
      name: sData.name,
      goal: sData.goal,
      weeks: sortedWeekNums.map((wNum): CalendarWeek => ({
        weekNumber: wNum,
        contents: sData.weeks[wNum],
      })),
    };
  });

  return { sprints: parsedSprints };
}

export async function downloadCalendarTemplate(): Promise<void> {
  const { utils, writeFile } = await import('xlsx');
  const ws = utils.aoa_to_sheet([
    [
      'Semana', 'Sprint', 'Formato (Reel/Diseño Fijo/Carrusel)', 'Título del Contenido',
      'Rubro / Categoría', 'Copy de la Portada', 'Guion (Script para Reel)',
      'Cuerpo del Diseño (Imágenes/Carrusel)', 'Cuerpo de la Descripción',
      'Fecha de Entrega', 'Fecha de Publicación', 'Link Drive (Final)',
      'Link Drive (Portada)', 'Link Drive (Recursos/Crudos)',
    ],
    [
      '1', '1', 'Reel', 'Tips de decoración',
      'Arquitectura', '', 'Hola, en este reel vamos a...',
      '', 'Descubre las tendencias de este año...',
      '2026-05-10', '2026-05-12', 'https://drive.google.com/open?id=...',
      '', 'https://drive.google.com/open?id=...',
    ],
    [
      '1', '1', 'Carrusel', 'Tendencias anuales',
      'Diseño', 'Tendencias 2026', '',
      'P1: Algo, P2: Otro', 'Deslizá para ver las mejores opciones...',
      '2026-05-11', '2026-05-14', 'https://drive.google.com/open?id=...',
      'https://drive.google.com/open?id=...', 'https://drive.google.com/open?id=...',
    ],
  ]);
  const wb = utils.book_new();
  utils.book_append_sheet(wb, ws, 'Calendario');
  writeFile(wb, 'Plantilla_Calendario_Coach.xlsx');
}

export async function parseCalendarExcelFile(file: File): Promise<Record<string, unknown>[]> {
  const { read, utils } = await import('xlsx');
  const data = await file.arrayBuffer();
  const workbook = read(data);
  const sheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[sheetName];

  const jsonArrays = utils.sheet_to_json<any[]>(worksheet, { header: 1, raw: false, defval: '' });

  let headerRowIdx = 0;
  let maxScore = -1;

  for (let i = 0; i < Math.min(30, jsonArrays.length); i++) {
    const row = jsonArrays[i];
    if (!Array.isArray(row)) continue;
    let score = 0;
    const rowStr = row.map((c) => String(c).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')).join(' ');

    if (rowStr.includes('semana')) score += 2;
    if (rowStr.includes('sprint')) score += 2;
    if (rowStr.includes('titulo') || rowStr.includes('title') || rowStr.includes('portada') || rowStr.includes('idea')) score += 2;
    if (rowStr.includes('formato') || rowStr.includes('format') || rowStr.includes('tipo')) score += 2;
    if (rowStr.includes('guion') || rowStr.includes('script') || rowStr.includes('texto')) score += 2;
    if (rowStr.includes('copy') || rowStr.includes('descrip')) score += 2;

    if (score > maxScore) {
      maxScore = score;
      headerRowIdx = i;
    }
  }

  return utils.sheet_to_json<Record<string, unknown>>(worksheet, { range: headerRowIdx, raw: false, defval: '' });
}
