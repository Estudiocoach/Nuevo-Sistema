import { Quarter } from '../types';

export const getDaysInQuarter = (quarter: string, year: number = 2026) => {
  let startMonth, endMonth;
  
  switch(quarter) {
    case 'Q1': startMonth = 0; endMonth = 2; break;
    case 'Q2': startMonth = 3; endMonth = 5; break;
    case 'Q3': startMonth = 6; endMonth = 8; break;
    case 'Q4': startMonth = 9; endMonth = 11; break;
    default: startMonth = 3; endMonth = 5; // Default to Q2
  }

  const days: string[] = [];
  const date = new Date(year, startMonth, 1);
  
  while (date.getMonth() <= endMonth && date.getFullYear() === year) {
    // ISO format YYYY-MM-DD is more reliable for internal mapping
    const y = date.getFullYear();
    const m = (date.getMonth() + 1).toString().padStart(2, '0');
    const d = date.getDate().toString().padStart(2, '0');
    days.push(`${y}-${m}-${d}`);
    date.setDate(date.getDate() + 1);
  }
  
  return days;
};

export const standardizeDate = (dateStr: string, quarter?: Quarter, isSystemExport: boolean = false): string | null => {
  if (!dateStr) return null;
  
  const trimmed = dateStr.trim();
  // Check for ISO format first YYYY-MM-DD
  const isoMatch = trimmed.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/);
  if (isoMatch) {
    const y = parseInt(isoMatch[1]);
    const m = parseInt(isoMatch[2]);
    const d = parseInt(isoMatch[3]);
    return `${y}-${m.toString().padStart(2, '0')}-${d.toString().padStart(2, '0')}`;
  }
  
  // Normalize separation
  const parts = trimmed.split(/[\/\-\s]/).filter(p => p.length > 0);
  if (parts.length < 3) return null;
  
  let m, d, y;
  
  const p0 = parseInt(parts[0]);
  const p1 = parseInt(parts[1]);
  const p2Val = parseInt(parts[2]);
  
  // Check if there's a time part (e.g. "07/13/2026 09:33")
  const hasTime = trimmed.includes(':') || parts.length > 3;
  const likelySystem = isSystemExport || hasTime;
  
  // Identify year (4 digits)
  if (p0 > 1000) {
    // ISO YYYY-MM-DD
    y = p0; m = p1; d = p2Val;
  } else {
    // DMY or MDY
    let p2Str = parts[2];
    if (p2Str.length === 2) p2Str = `20${p2Str}`;
    y = parseInt(p2Str);

    if (p0 > 12) {
      // Definitely DD/MM/YYYY (e.g. 25/09/2026)
      d = p0; m = p1;
    } else if (p1 > 12) {
      // Definitely MM/DD/YYYY (e.g. 09/25/2026)
      m = p0; d = p1;
    } else if (likelySystem) {
      // System exports (Meta Business Suite, Instagram, Facebook) are ALWAYS MM/DD/YYYY
      m = p0; d = p1;
    } else if (quarter) {
      const qMonths: Record<string, number[]> = {
        'Q1': [1, 2, 3],
        'Q2': [4, 5, 6],
        'Q3': [7, 8, 9],
        'Q4': [10, 11, 12]
      };
      const months = qMonths[quarter] || [];
      const p0InQ = months.includes(p0);
      const p1InQ = months.includes(p1);
      
      if (p1InQ && !p0InQ) {
        // Only second part is in quarter -> DD/MM
        d = p0; m = p1;
      } else if (p0InQ && !p1InQ) {
        // Only first part is in quarter -> MM/DD
        m = p0; d = p1;
      } else {
        d = p0; m = p1;
      }
    } else {
      // Default to Latin America DD/MM/YYYY for manual user entry without timestamp
      d = p0; m = p1;
    }
  }
  
  if (isNaN(d) || isNaN(m) || isNaN(y) || m < 1 || m > 12 || d < 1 || d > 31) return null;
  return `${y}-${m.toString().padStart(2, '0')}-${d.toString().padStart(2, '0')}`;
};
