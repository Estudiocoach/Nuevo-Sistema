const fs = require('fs');
let code = fs.readFileSync('src/components/ContentPlanningModule.tsx', 'utf8');

const oldImport = `import { Campaign, CalendarContent, ContentPlan } from '../types';
import { getStatusColor } from '../lib/statusStyles';
import { Plus, X, Eye, Edit2, Trash2, Download, FileText, CheckSquare, Square, Calendar } from 'lucide-react';`;

const newImport = `import { Campaign, CalendarContent, ContentPlan } from '../types';
import { getStatusColor } from '../lib/statusStyles';
import { Plus, X, Eye, Edit2, Trash2, Download, FileText, CheckSquare, Square, Calendar } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';`;

code = code.replace(oldImport, newImport);

const oldExport1 = `  const handleExportAdminPlans = () => {
    if (allProcessPlans.length === 0) {
      toast.error('No hay planificaciones en proceso');
      return;
    }
    
    let csv = 'Cliente,Planificacion,Fecha,Estado,Contenidos\\n';
    allProcessPlans.forEach(plan => {
      csv += \`"\${plan.clientName}","\${plan.name}","\${new Date(plan.createdAt).toLocaleDateString()}","\${plan.status}","\${plan.contentIds.length}"\\n\`;
    });
    
    const blob = new Blob(['\\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'Planificaciones_En_Proceso.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };`;

const newExport1 = `  const handleExportAdminPlans = () => {
    if (allProcessPlans.length === 0) {
      toast.error('No hay planificaciones en proceso');
      return;
    }
    
    const doc = new jsPDF();
    doc.text('Planificaciones Globales en Proceso', 14, 20);
    
    const tableData = allProcessPlans.map(plan => [
      plan.clientName,
      plan.name,
      new Date(plan.createdAt).toLocaleDateString(),
      plan.status || 'Pendiente',
      plan.contentIds.length.toString()
    ]);
    
    autoTable(doc, {
      startY: 30,
      head: [['Cliente', 'Planificación', 'Fecha', 'Estado', 'Contenidos']],
      body: tableData,
    });
    
    doc.save('Planificaciones_En_Proceso.pdf');
  };`;

code = code.replace(oldExport1, newExport1);

const oldExport2 = `  const handleExportInternal = (plan: ContentPlan) => {
    let exportText = \`Planificación: \${plan.name}\\n\\n\`;
    const planContents = allContents.filter(c => plan.contentIds.includes(c.id));
    
    planContents.forEach(c => {
      exportText += \`- \${c.title} (\${c.format}) - \${c.status}\\n\`;
    });

    const blob = new Blob([exportText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = \`\${plan.name}.txt\`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };`;

const newExport2 = `  const handleExportInternal = (plan: ContentPlan) => {
    const doc = new jsPDF();
    doc.text(\`Planificación: \${plan.name}\`, 14, 20);
    
    const planContents = allContents.filter(c => plan.contentIds.includes(c.id));
    
    const tableData = planContents.map(c => [
      c.title,
      c.format,
      c.status
    ]);
    
    autoTable(doc, {
      startY: 30,
      head: [['Título', 'Formato', 'Estado']],
      body: tableData,
    });

    doc.save(\`\${plan.name}.pdf\`);
  };`;

code = code.replace(oldExport2, newExport2);

fs.writeFileSync('src/components/ContentPlanningModule.tsx', code);
