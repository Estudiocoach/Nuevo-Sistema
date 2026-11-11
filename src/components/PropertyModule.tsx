import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Home, Clock, ClipboardCheck, Activity, MessageSquare, Plus, Trash2, Calendar, AlertCircle, FileText, TrendingUp, Image as ImageIcon, Save, CheckCircle2, ChevronRight, ChevronLeft, ChevronDown, ChevronUp, Search, ExternalLink, X as XIcon, Loader2, Camera, Edit2, ClipboardList, Folder, Info, Users, Download, Check, Star } from 'lucide-react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { addLogoToPDF } from '../lib/pdfUtils';
import { Property, PropertyStatus, PropertyCategory, PropertyMetric, PropertyLog, CalendarContent, Platform, DocumentRef, MarketingChecklist, User, PropertyChecklist, Contact } from '../types';
import { uploadFile } from '../lib/storage';
import { googleCalendarService, GoogleCalendarEvent } from '../services/googleCalendarService';
import { toast } from 'sonner';

export const CHECKLIST_LABELS: Record<keyof PropertyChecklist, string> = {
  historia: 'Historia',
  carrusel: 'Carrusel',
  catalogoWpp: 'Catálogo WPP',
  videoHorizontal: 'Video Horizontal',
  expedienteDrive: 'Expediente de Drive'
};

export const RECIPE_BY_CATEGORY: Record<PropertyCategory, (keyof PropertyChecklist)[]> = {
  'Tipo A+': ['historia', 'carrusel', 'catalogoWpp', 'videoHorizontal', 'expedienteDrive'],
  'Tipo A': ['historia', 'carrusel', 'catalogoWpp', 'videoHorizontal', 'expedienteDrive'],
  'Tipo B': ['historia', 'catalogoWpp', 'videoHorizontal', 'expedienteDrive'],
  'Tipo C': ['historia', 'videoHorizontal', 'expedienteDrive']
};

export const getEffectivePropertyStatus = (p: Property): PropertyStatus => {
  if (p.status === 'Fuera de comercialización') return p.status;
  
  const loadingDate = new Date(p.loadingDate);
  const closingDate = new Date(loadingDate);
  closingDate.setDate(loadingDate.getDate() + p.exclusivityDays);
  const today = new Date();
  const diffTime = closingDate.getTime() - today.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  
  if (diffDays <= 0 && p.status !== 'Vendido' && p.status !== 'Reservado') {
    return 'Fuera de comercialización';
  }
  
  return p.status;
};

interface PropertyModuleProps {
  properties: Property[];
  contacts?: Contact[];
  onUpdateProperty: (updated: Property) => void;
  onAddProperty: (newProp: Property) => void;
  onDeleteProperty: (id: string) => void;
  onViewContact?: (contactId: string) => void;
  activeQuarter: string;
  allContents?: CalendarContent[];
  onContentClick?: (content: CalendarContent) => void;
  initialPropertyId?: string | null;
  isModalMode?: boolean;
  onCloseModal?: () => void;
  activeClientId?: string;
  currentUser?: User;
  onCreateContent?: (propertyId: string, title: string, format: ContentFormat) => void;
}

const TabItem: React.FC<{ label: string, active: boolean, onClick: () => void, icon: React.ReactNode }> = ({ label, active, onClick, icon }) => (
  <button
    onClick={onClick}
    className={`flex items-center gap-2 px-6 py-4 rounded-2xl font-bold text-xs uppercase tracking-widest transition-all whitespace-nowrap ${
      active 
        ? 'bg-[#0F172A] text-white shadow-lg shadow-blue-500/20' 
        : 'text-slate-500 hover:text-[#0F172A] hover:bg-slate-50'
    }`}
  >
    {icon}
    {label}
  </button>
);

export const PropertyModule: React.FC<PropertyModuleProps> = ({ 
  properties, 
  contacts = [],
  onUpdateProperty,   onAddProperty, 
  onDeleteProperty,
  onViewContact,
  activeQuarter, 
  allContents = [],
  onContentClick,
  initialPropertyId = null,
  isModalMode = false,
  onCloseModal,
  activeClientId,
  currentUser,
  onCreateContent
}) => {
  const [selectedPropertyId, setSelectedPropertyId] = useState<string | null>(initialPropertyId);
  const [isNewPropertyModalOpen, setIsNewPropertyModalOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isExportingPortfolio, setIsExportingPortfolio] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const exportPortfolioReport = async () => {
    setIsExportingPortfolio(true);
    try {
      const doc = new jsPDF('l', 'mm', 'a4');
      
      // 1. Header and Styling
      doc.setFillColor(15, 23, 42); // slate-900
      doc.rect(0, 0, 297, 45, 'F');
      
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(26);
      doc.setFont('helvetica', 'bold');
      doc.text('REPORTE GENERAL DE CARTERA', 20, 25);
      
      doc.setFontSize(10);
      doc.setFont('helvetica', 'normal');
      doc.text(`Coach Inmobiliario · Auditoría Comercial · ${new Date().toLocaleDateString()}`, 20, 34);
      
      doc.setFontSize(9);
      doc.text(`Generado por: Admin · Trimestre: ${activeQuarter}`, 240, 25);

      // 2. Global Summary Dashboard
      let currentY = 55;
      doc.setTextColor(15, 23, 42);
      doc.setFontSize(14);
      doc.setFont('helvetica', 'bold');
      doc.text('RESUMEN DE DESEMPEÑO GLOBAL', 20, currentY);
      
      const summaryData = [
        ['Propiedades Activas', activeCount.toString()],
        ['Total Interacciones', totalInteractions.toLocaleString()],
        ['Total Leads Generados', totalLeads.toString()],
        ['Alcance Total (Vistas)', properties.reduce((acc, p) => acc + getPropertyTotal(p, 'views'), 0).toLocaleString()]
      ];

      autoTable(doc, {
        startY: currentY + 5,
        body: summaryData,
        theme: 'plain',
        styles: { fontSize: 11, cellPadding: 5, fontStyle: 'bold' },
        columnStyles: { 0: { cellWidth: 60, textColor: [100, 116, 139] }, 1: { textColor: [15, 23, 42], fontSize: 16 } },
        margin: { left: 20 }
      });
      
      currentY = (doc as any).lastAutoTable.finalY + 15;

      // 3. Detailed Property Performance Table
      doc.setFontSize(14);
      doc.setFont('helvetica', 'bold');
      doc.text('DESGLOSE POR PROPIEDAD', 20, currentY);

      const perfData = properties.map(p => [
        p.name,
        p.category,
        getEffectivePropertyStatus(p),
        getPropertyTotal(p, 'views').toLocaleString(),
        getPropertyTotal(p, 'interactions').toLocaleString(),
        getPropertyTotal(p, 'leads').toString(),
        `${p.exclusivityDays} días`
      ]);

      autoTable(doc, {
        startY: currentY + 5,
        head: [['Propiedad', 'Categoría', 'Estado', 'Vistas', 'Interacciones', 'Leads', 'Exclusividad']],
        body: perfData,
        theme: 'striped',
        headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 9, fontStyle: 'bold', cellPadding: 5 },
        bodyStyles: { fontSize: 8, cellPadding: 5 },
        columnStyles: { 0: { fontStyle: 'bold', cellWidth: 60 } },
        margin: { left: 20, right: 20 }
      });

      currentY = (doc as any).lastAutoTable.finalY + 15;

      // 4. Clients and Interested Parties
      if (contacts && contacts.length > 0) {
        if (currentY > 150) {
          doc.addPage();
          currentY = 20;
        }
        
        doc.setFontSize(14);
        doc.setFont('helvetica', 'bold');
        doc.text('CLIENTES E INTERESADOS ACTIVOS', 20, currentY);

        const activeContacts = contacts.filter(c => properties.some(p => p.name === c.property));
        
        autoTable(doc, {
          startY: currentY + 5,
          head: [['Nombre', 'Propiedad Interés', 'Tipo', 'Etapa', 'Rating']],
          body: activeContacts.map(c => [
            c.name,
            c.property || 'General',
            c.clientType || 'Lead',
            c.stage || 'PROSPECTO',
            c.rating || '---'
          ]),
          theme: 'grid',
          headStyles: { fillColor: [37, 99, 235], textColor: 255, fontSize: 9, fontStyle: 'bold', cellPadding: 5 },
          bodyStyles: { fontSize: 8, cellPadding: 5 },
          margin: { left: 20, right: 20 }
        });
      }

      // 5. Conclusion/Note
      doc.addPage();
      doc.setFillColor(248, 250, 252); // slate-50
      doc.rect(20, 20, 257, 100, 'F');
      
      doc.setTextColor(15, 23, 42);
      doc.setFontSize(16);
      doc.setFont('helvetica', 'bold');
      doc.text('CONCLUSIÓN Y SEGUIMIENTO COMERCIAL', 30, 40);
      
      doc.setFontSize(10);
      doc.setFont('helvetica', 'normal');
      const conclusionText = `La cartera activa presenta un total de ${activeCount} propiedades en gestión durante el trimestre ${activeQuarter}. Se han generado un total de ${totalLeads} leads potenciales, lo que representa una tasa de conversión promedio positiva en relación a las ${totalInteractions.toLocaleString()} interacciones registradas. Es imperativo continuar con el seguimiento de las propiedades tipo A+ y A para asegurar el cierre de operaciones dentro de los plazos de exclusividad pactados.`;
      
      const splitText = doc.splitTextToSize(conclusionText, 230);
      doc.text(splitText, 30, 55);

      doc.save(`Reporte_Cartera_Coach_${new Date().toISOString().split('T')[0]}.pdf`);
      toast.success('Reporte de cartera generado con éxito');
    } catch (error) {
      console.error('Error exporting portfolio:', error);
      toast.error('Error al generar el reporte de cartera');
    } finally {
      setIsExportingPortfolio(false);
    }
  };

  const selectedProperty = properties.find(p => p.id === (selectedPropertyId || initialPropertyId));

  // Sync internal state with prop if it changes
  React.useEffect(() => {
    if (initialPropertyId) {
      setSelectedPropertyId(initialPropertyId);
    }
  }, [initialPropertyId]);

  // Handle native back gestures for internal state
  React.useEffect(() => {
    const anyStateActive = !!(selectedPropertyId || isNewPropertyModalOpen);

    const handlePopState = (e: PopStateEvent) => {
      if (anyStateActive) {
        setSelectedPropertyId(null);
        setIsNewPropertyModalOpen(false);
      }
    };

    if (anyStateActive) {
      window.history.pushState({ propState: true }, "");
      window.addEventListener('popstate', handlePopState);
    }

    return () => window.removeEventListener('popstate', handlePopState);
  }, [selectedPropertyId, isNewPropertyModalOpen]);

  // Global Dashboard: "Dashboard de Propiedades"
  const getPropertyTotal = (p: Property, field: 'interactions' | 'leads' | 'clicks' | 'views' | 'shares' | 'saves') => {
    const platformSpecific = p.metrics.filter(m => m.platform && m.platform !== 'General');
    const source = platformSpecific.length > 0 ? platformSpecific : p.metrics.filter(m => m.platform === 'General' || !m.platform);
    return source.reduce((acc, m) => acc + ((m[field] ?? 0) as number), 0);
  };

  const totalInteractions = properties.reduce((acc, p) => acc + getPropertyTotal(p, 'interactions'), 0);
  const totalLeads = properties.reduce((acc, p) => acc + getPropertyTotal(p, 'leads'), 0);
  const activeCount = properties.filter(p => getEffectivePropertyStatus(p) !== 'Vendido' && getEffectivePropertyStatus(p) !== 'Fuera de comercialización').length;

  if (!selectedPropertyId || !selectedProperty) {
    if (isModalMode) {
      if (onCloseModal) {
        // We defer this so we don't render a state change directly inside render
        setTimeout(onCloseModal, 0);
      }
      return null;
    }
    return (
      <motion.div 
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="space-y-8 pb-10"
      >
        {/* Dashboard de Propiedades */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white p-6 rounded-[32px] border border-[#E2E8F0] shadow-sm flex flex-col justify-between">
            <div>
              <p className="text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em] mb-2">Total Propiedades Activas</p>
              <h3 className="text-4xl font-black text-[#0F172A] tracking-tighter italic">{activeCount}</h3>
            </div>
            <div className="mt-4 flex items-center gap-2 text-emerald-600 text-xs font-bold">
              <TrendingUp size={14} />
              <span>En Auditoría Comercial</span>
            </div>
          </div>
          
          <div className="bg-[#0F172A] p-6 rounded-[32px] text-white shadow-xl flex flex-col justify-between relative overflow-hidden">
            <div className="relative z-10">
              <p className="text-[10px] font-black text-blue-400 uppercase tracking-[0.2em] mb-2">Interacciones Totales ({activeQuarter})</p>
              <h3 className="text-4xl font-black text-white tracking-tighter italic">{totalInteractions.toLocaleString()}</h3>
            </div>
            <Activity className="absolute bottom-[-10px] right-[-10px] w-24 h-24 text-white/5" />
          </div>

          <div className="bg-white p-6 rounded-[32px] border border-[#E2E8F0] shadow-sm flex flex-col justify-between">
            <div>
              <p className="text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em] mb-2">Leads Generados (Trimestre)</p>
              <h3 className="text-4xl font-black text-[#0F172A] tracking-tighter italic">{totalLeads}</h3>
            </div>
            <div className="mt-4 flex items-center gap-2 text-blue-600 text-xs font-bold">
              <Activity size={14} />
              <span>Desempeño Maestro</span>
            </div>
          </div>
        </div>

        {/* Property List */}
        <div className="bg-white rounded-[32px] border border-[#E2E8F0] overflow-hidden shadow-sm">
          <div className="p-6 md:p-8 border-b border-[#F1F5F9] flex flex-col md:flex-row justify-between items-stretch md:items-center gap-6">
            <h3 className="text-2xl font-black text-[#0F172A] italic uppercase tracking-tighter">Parque de Propiedades</h3>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
              <div className="relative flex-1 sm:w-64">
                <Search size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="BUSCAR PROPIEDAD..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-10 pr-4 py-3.5 rounded-2xl border-2 border-[#E2E8F0] text-xs font-bold outline-none focus:border-blue-500 uppercase tracking-widest placeholder:text-slate-400 bg-slate-50 transition-all"
                />
              </div>
              <button 
                onClick={exportPortfolioReport}
                disabled={isExportingPortfolio}
                className="flex items-center justify-center gap-2 px-6 py-4 rounded-2xl border-2 border-[#0F172A] text-[#0F172A] text-[10px] font-black uppercase tracking-widest hover:bg-slate-50 transition-all whitespace-nowrap disabled:opacity-50"
              >
                {isExportingPortfolio ? <Loader2 className="animate-spin" size={14} /> : <Download size={14} />}
                Exportar Cartera
              </button>
              <button 
                onClick={() => setIsNewPropertyModalOpen(true)}
                className="bg-[#0F172A] text-white px-8 py-4 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:scale-105 transition-all shadow-xl shadow-slate-200 italic text-center whitespace-nowrap"
              >
                Registrar Nueva Propiedad
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-[#F8FAFC]">
                  <th className="px-8 py-4 text-[10px] font-black text-[#64748B] uppercase tracking-widest">Propiedad</th>
                  <th className="px-8 py-4 text-[10px] font-black text-[#64748B] uppercase tracking-widest">Categoría</th>
                  <th className="px-8 py-4 text-[10px] font-black text-[#64748B] uppercase tracking-widest">Estado</th>
                  <th className="px-8 py-4 text-[10px] font-black text-[#64748B] uppercase tracking-widest">Exclusividad por</th>
                  <th className="px-8 py-4 text-center text-[10px] font-black text-[#64748B] uppercase tracking-widest">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {properties.filter(p => !searchTerm || p.name.toLowerCase().includes(searchTerm.toLowerCase()) || p.category.toLowerCase().includes(searchTerm.toLowerCase())).map(p => {
                  const loadingDate = new Date(p.loadingDate);
                  const closingDate = new Date(loadingDate);
                  closingDate.setDate(loadingDate.getDate() + p.exclusivityDays);
                  const today = new Date();
                  const diffTime = closingDate.getTime() - today.getTime();
                  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                  
                  let statusColor = 'border-[#F1F5F9] bg-[#F8FAFC]';
                  let textColor = 'text-[#0F172A]';
                  let iconColor = 'text-[#64748B]';

                  if (diffDays < 7) {
                    statusColor = 'border-red-200 bg-red-50';
                    textColor = 'text-red-600';
                    iconColor = 'text-red-500';
                  } else if (diffDays <= 15) {
                    statusColor = 'border-amber-200 bg-amber-50';
                    textColor = 'text-amber-600';
                    iconColor = 'text-amber-500';
                  } else {
                    statusColor = 'border-emerald-200 bg-emerald-50';
                    textColor = 'text-emerald-600';
                    iconColor = 'text-emerald-500';
                  }

                  return (
                    <tr 
                      key={p.id} 
                      className="hover:bg-slate-50 transition-colors group cursor-pointer"
                      onClick={() => setSelectedPropertyId(p.id)}
                    >
                      <td className="px-8 py-6">
                        <div className="flex items-center gap-4">
                          <div className="w-16 h-12 rounded-xl bg-slate-100 overflow-hidden flex-shrink-0 border border-slate-200">
                             {p.imageUrl ? <img src={p.imageUrl} className="w-full h-full object-cover" /> : <Home className="w-full h-full p-3 text-slate-300" />}
                          </div>
                          <div>
                            <p className="font-bold text-[#0F172A] text-lg tracking-tight">{p.name}</p>
                            <p className="text-[10px] text-[#94A3B8] font-bold uppercase tracking-widest">ult. actualizacion: {p.lastUpdated || 'Sin fecha'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-8 py-6">
                        <span className="text-[10px] font-black px-3 py-1 bg-slate-100 text-[#64748B] rounded-full uppercase italic">
                          {p.category}
                        </span>
                      </td>
                      <td className="px-8 py-6">
                        <span className={`text-[10px] font-black px-3 py-1 rounded-full uppercase ${
                          getEffectivePropertyStatus(p) === 'Vendido' ? 'bg-emerald-100 text-emerald-700' :
                          getEffectivePropertyStatus(p) === 'Reservado' ? 'bg-amber-100 text-amber-700' :
                          getEffectivePropertyStatus(p) === 'Producido' ? 'bg-blue-100 text-blue-700' : 
                          getEffectivePropertyStatus(p) === 'Fuera de comercialización' ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-500'
                        }`}>
                          {getEffectivePropertyStatus(p)}
                        </span>
                      </td>
                      <td className="px-8 py-6">
                        <div className={`p-3 rounded-2xl border-2 ${statusColor}`}>
                          <p className="text-[9px] font-black text-[#64748B] uppercase tracking-wider mb-1 flex items-center gap-1">
                            <AlertCircle size={10} className={iconColor} />
                            {diffDays} DIAS
                          </p>
                        </div>
                      </td>
                      <td className="px-8 py-6 text-center">
                        <div className="flex items-center justify-center gap-2" onClick={(e) => e.stopPropagation()}>
                          <button 
                            onClick={() => setSelectedPropertyId(p.id)}
                            className="bg-[#0F172A] text-white px-6 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:scale-105 transition-all shadow-xl shadow-slate-200 italic"
                          >
                            Gestionar Auditoría
                          </button>
                          <button 
                            onClick={() => {
                              if(confirm('¿Seguro que deseas eliminar esta propiedad?')) {
                                onDeleteProperty(p.id);
                              }
                            }}
                            className="p-2.5 rounded-xl bg-red-50 text-red-500 hover:bg-red-500 hover:text-white transition-all"
                            title="Eliminar Propiedad"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
        
        {/* New Property Modal */}
        <AnimatePresence>
          {isNewPropertyModalOpen && (
            <NewPropertyModal 
              onClose={() => setIsNewPropertyModalOpen(false)}
              onSave={(newProp) => {
                onAddProperty(newProp);
                setIsNewPropertyModalOpen(false);
              }}
              clientId={activeClientId === 'all' ? '' : (activeClientId || '')}
            />
          )}
        </AnimatePresence>
      </motion.div>
    );
  }

  return (
    <PropertyDetailSheet 
      property={selectedProperty!} 
      contacts={contacts}
      onViewContact={onViewContact}
      onBack={() => {
        if (isModalMode && onCloseModal) {
          onCloseModal();
        } else {
          setSelectedPropertyId(null);
        }
      }}
      onUpdate={onUpdateProperty}
      allContents={allContents}
      onContentClick={onContentClick}
      isModalMode={isModalMode}
      onCloseModal={onCloseModal}
      currentUser={currentUser}
      onCreateContent={onCreateContent}
    />
  );
};

const NewPropertyModal: React.FC<{
  onClose: () => void;
  onSave: (prop: Property) => void;
  clientId: string;
}> = ({ onClose, onSave, clientId }) => {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<PropertyCategory>('Tipo A');
  const [exclusivityMonths, setExclusivityMonths] = useState(2);
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]);

  const getRecipe = (cat: PropertyCategory) => {
    return RECIPE_BY_CATEGORY[cat].map(key => CHECKLIST_LABELS[key]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const newProp: Property = {
      id: Math.random().toString(36).substr(2, 9),
      name,
      category,
      status: 'Por Ingresar',
      loadingDate: startDate,
      exclusivityDays: exclusivityMonths * 30,
      checklist: {
        historia: false,
        carrusel: false,
        catalogoWpp: false,
        videoHorizontal: false,
        expedienteDrive: false
      },
      marketingChecklist: {
        colocarCartel: false,
        produccionFotos: false,
        publicarPortales: false,
        marketplace: false,
        pautaPublicitaria: false,
        reportesQuincenales: false,
        reporteMensual1: false,
        reporteMensual2: false,
        reporteMensual3: false
      },
      metrics: [],
      logs: [{
        id: 'initial',
        text: `Nueva propiedad ingresada con inicio de autorización el ${startDate}.`,
        timestamp: new Date().toISOString(),
        user: 'Admin'
      }],
      lastUpdated: new Date().toISOString().split('T')[0],
      clientId: clientId || '',
      quarter: 'Q1'
    };

    onSave(newProp);
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-0 md:p-6 bg-[#0F172A]/90 backdrop-blur-xl" onClick={onClose}>
      <motion.div 
        initial={{ y: "100%", opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: "100%", opacity: 0 }}
        transition={{ type: "spring", damping: 25, stiffness: 200 }}
        className="bg-white md:rounded-[40px] shadow-2xl w-full h-full md:h-auto md:max-h-[90vh] md:max-w-2xl overflow-hidden p-6 md:p-10 flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-8 sticky top-0 bg-white z-10 pb-4 border-b border-slate-50 md:border-none md:static md:pb-0 shrink-0">
          <div>
            <h3 className="text-2xl font-black text-[#0F172A] italic uppercase tracking-tighter">Apertura de Expediente</h3>
            <p className="text-[10px] font-black text-blue-600 uppercase tracking-widest mt-1 italic">Ingreso de Activo al Ecosistema OS</p>
          </div>
          <button onClick={onClose} className="p-3 bg-slate-100 text-[#64748B] rounded-2xl hover:bg-slate-200 transition-colors">
            <XIcon className="w-6 h-6" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto space-y-8 custom-scrollbar">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="space-y-8">
              <div className="space-y-3 px-2">
                <label className="block text-[10px] font-black text-[#64748B] uppercase tracking-widest">Identificación de la Propiedad</label>
                <input 
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej: Mansión Los Incas"
                  className="w-full bg-white border-2 border-slate-200 rounded-2xl px-5 py-4 outline-none focus:border-blue-500 transition-all font-bold text-[#0F172A] placeholder:text-slate-400 shadow-xs" 
                />
              </div>
              <div className="space-y-3 px-2">
                <label className="block text-[10px] font-black text-[#64748B] uppercase tracking-widest">Inicio de Autorización / Exclusividad</label>
                <input 
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  onClick={(e) => (e.target as any).showPicker?.()}
                  className="w-full bg-white border-2 border-slate-200 rounded-2xl px-5 py-4 outline-none focus:border-blue-500 transition-all font-bold text-[#0F172A] cursor-pointer shadow-xs" 
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 px-2">
                <div className="space-y-3">
                  <label className="block text-[10px] font-black text-[#64748B] uppercase tracking-widest">Categoría del Inmueble</label>
                  <select 
                    value={category}
                    onChange={(e) => setCategory(e.target.value as PropertyCategory)}
                    className="w-full bg-[#F8FAFC] border-2 border-[#F1F5F9] rounded-2xl px-5 py-4 outline-none font-bold text-sm appearance-none"
                  >
                    <option value="Tipo A+">Tipo A+ (Premium)</option>
                    <option value="Tipo A">Tipo A (Estándar)</option>
                    <option value="Tipo B">Tipo B (Express)</option>
                    <option value="Tipo C">Tipo C (Básico)</option>
                  </select>
                </div>
                <div className="space-y-3">
                  <label className="block text-[10px] font-black text-[#64748B] uppercase tracking-widest">Plazo de Exclusividad</label>
                  <select 
                    value={exclusivityMonths}
                    onChange={(e) => setExclusivityMonths(Number(e.target.value))}
                    className="w-full bg-[#F8FAFC] border-2 border-[#F1F5F9] rounded-2xl px-5 py-4 outline-none font-bold text-sm appearance-none"
                  >
                    {[1,2,3,4,6,12].map(m => (
                      <option key={m} value={m}>{m} Mes{m > 1 ? 'es' : ''}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="bg-slate-50 border-2 border-dashed border-slate-200 rounded-[40px] p-8 flex flex-col">
              <p className="text-[11px] font-black text-slate-500 uppercase tracking-widest mb-6 italic border-b border-slate-200/50 pb-2">Plan de Marketing Sugerido:</p>
              <div className="flex flex-wrap gap-2 mb-8">
                {getRecipe(category).map((item, i) => (
                  <span key={i} className="px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-[9px] font-black text-[#0F172A] uppercase tracking-tighter">
                    {item}
                  </span>
                ))}
              </div>
              <div className="mt-auto pt-6 border-t border-slate-200">
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-8 h-8 rounded-full bg-blue-600 flex items-center justify-center text-white">
                    <Info size={16} />
                  </div>
                  <p className="text-[10px] font-black text-blue-600 uppercase tracking-widest italic">Protocolo de Auditoría</p>
                </div>
                <p className="text-xs text-[#64748B] font-medium leading-relaxed">
                  Para esta categoría, el sistema desplegará {getRecipe(category).length} acciones de marketing críticas para garantizar visibilidad y captación.
                </p>
              </div>
            </div>
          </div>
          
          <button className="w-full py-6 bg-[#0F172A] text-white rounded-[32px] font-black uppercase tracking-[0.2em] text-[10px] hover:bg-[#2563EB] transition-all shadow-2xl shadow-blue-900/20 active:scale-95 italic">
            Validar e Incorporar Activo
          </button>
        </form>
      </motion.div>
    </div>
  );
};

const ScheduleShootingModal: React.FC<{
  property: Property;
  onClose: () => void;
  currentUser?: User;
}> = ({ property, onClose, currentUser }) => {
  const [title, setTitle] = useState(`Grabación Propiedad: ${property.name}`);
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('12:00');
  const [location, setLocation] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !date || !startTime || !endTime) return;

    let tokens = googleCalendarService.getTokens(currentUser?.id);

    if (!tokens) {
      try {
        await googleCalendarService.connectCalendar(currentUser?.id as string);
        tokens = googleCalendarService.getTokens(currentUser?.id);
        toast.info('Google Calendar conectado exitosamente.');
      } catch (error: unknown) {
        toast.error('Error al iniciar autenticación.');
        return;
      }
    }

    try {
      setIsSaving(true);
      const toastId = toast.loading('Agendando grabación...');
      
      const event: GoogleCalendarEvent = {
        title: title,
        description: `Grabación agendada desde Estudio Coach Portal. Propiedad: ${property.name}.`,
        location: location,
        start: `${date}T${startTime}:00`,
        end: `${date}T${endTime}:00`
      };

      await googleCalendarService.syncEvents(tokens, [event]);
      toast.success('¡Jornada de grabación agendada exitosamente!', { id: toastId });
      onClose();
    } catch (error: unknown) {
      toast.error(`Error: ${error.message}`);
    } finally {
      setIsSaving(false);
    }
  };

  React.useEffect(() => {
    const handleAuthMessage = (event: MessageEvent) => {
      if (event.data?.type === 'GOOGLE_AUTH_SUCCESS') {
        googleCalendarService.saveTokens(event.data.tokens, currentUser?.id);
        toast.success('Cuenta de Google conectada.');
      }
    };
    window.addEventListener('message', handleAuthMessage);
    return () => window.removeEventListener('message', handleAuthMessage);
  }, [currentUser]);

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-[#0F172A]/80 backdrop-blur-sm" onClick={onClose}>
      <motion.div 
        initial={{ y: "100%", opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: "100%", opacity: 0 }}
        className="bg-white rounded-[32px] shadow-2xl w-full max-w-lg overflow-hidden flex flex-col p-8"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex justify-between items-center mb-6">
          <h3 className="text-xl font-black text-[#0F172A] italic uppercase tracking-tighter">Agendar Grabación</h3>
          <button onClick={onClose} className="p-2 bg-slate-100 rounded-xl hover:bg-slate-200"><XIcon size={20} /></button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="space-y-2">
            <label className="block text-[10px] font-black text-[#64748B] uppercase tracking-widest">Título del Evento</label>
            <input 
              required
              value={title}
              onChange={e => setTitle(e.target.value)}
              className="w-full bg-[#F8FAFC] border border-[#F1F5F9] rounded-xl px-4 py-3 outline-none focus:border-blue-300 font-bold" 
            />
          </div>
          
          <div className="space-y-2">
            <label className="block text-[10px] font-black text-[#64748B] uppercase tracking-widest">Fecha</label>
            <input 
              type="date"
              required
              value={date}
              onChange={e => setDate(e.target.value)}
              className="w-full bg-[#F8FAFC] border border-[#F1F5F9] rounded-xl px-4 py-3 outline-none focus:border-blue-300 font-bold" 
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="block text-[10px] font-black text-[#64748B] uppercase tracking-widest">Hora de Inicio</label>
              <input 
                type="time"
                required
                value={startTime}
                onChange={e => setStartTime(e.target.value)}
                className="w-full bg-[#F8FAFC] border border-[#F1F5F9] rounded-xl px-4 py-3 outline-none focus:border-blue-300 font-bold" 
              />
            </div>
            <div className="space-y-2">
              <label className="block text-[10px] font-black text-[#64748B] uppercase tracking-widest">Hora de Fin</label>
              <input 
                type="time"
                required
                value={endTime}
                onChange={e => setEndTime(e.target.value)}
                className="w-full bg-[#F8FAFC] border border-[#F1F5F9] rounded-xl px-4 py-3 outline-none focus:border-blue-300 font-bold" 
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-[10px] font-black text-[#64748B] uppercase tracking-widest">Ubicación</label>
            <input 
              value={location}
              onChange={e => setLocation(e.target.value)}
              placeholder="Dirección o punto de encuentro"
              className="w-full bg-[#F8FAFC] border border-[#F1F5F9] rounded-xl px-4 py-3 outline-none focus:border-blue-300 font-bold" 
            />
          </div>

          <button 
            type="submit" 
            disabled={isSaving}
            className="w-full py-4 mt-4 bg-blue-600 text-white rounded-2xl font-black uppercase tracking-widest flex justify-center items-center gap-2 hover:bg-blue-700 disabled:opacity-50 transition-all"
          >
            {isSaving ? <Loader2 className="animate-spin" size={20} /> : <Calendar size={20} />}
            Agendar en Google Calendar
          </button>
        </form>
      </motion.div>
    </div>
  );
};

const PropertyDetailSheet: React.FC<{ 
  property: Property; 
  contacts?: Contact[];
  onBack: () => void;
  onUpdate: (updated: Property) => void;
  onViewContact?: (id: string) => void;
  allContents: CalendarContent[];
  onContentClick?: (content: CalendarContent) => void;
  isModalMode?: boolean;
  onCloseModal?: () => void;
  currentUser?: User;
  onCreateContent?: (propertyId: string, title: string, format: ContentFormat) => void;
}> = ({ property, contacts = [], onBack, onUpdate, onViewContact, allContents, onContentClick, isModalMode, onCloseModal, currentUser, onCreateContent }) => {
  const [activeSubTab, setActiveSubTab] = useState<'diagnostico' | 'rendimiento'>('diagnostico');
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [selectedReportMonth, setSelectedReportMonth] = useState<string>('');
  const [isMktActionsExpanded, setIsMktActionsExpanded] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [newLog, setNewLog] = useState('');
  const [isMetricModalOpen, setIsMetricModalOpen] = useState(false);
  const [selectedPlatform, setSelectedPlatform] = useState<Platform>('General');
  const [documentingChecklist, setDocumentingChecklist] = useState<string | null>(null);
  const [docReadyState, setDocReadyState] = useState(false);
  const [docLinkState, setDocLinkState] = useState('');
  const [isDocModalOpen, setIsDocModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isAddContentModalOpen, setIsAddContentModalOpen] = useState(false);
  const [newContentData, setNewContentData] = useState({ title: '', format: 'Reel' as ContentFormat });
  const [editingMetric, setEditingMetric] = useState<PropertyMetric | null>(null);
  const [newDocName, setNewDocName] = useState('');

  const handleAddContent = () => {
    if (!newContentData.title || !onCreateContent) return;
    onCreateContent(property.id, newContentData.title, newContentData.format);
    setNewContentData({ title: '', format: 'Reel' as ContentFormat });
    setIsAddContentModalOpen(false);
  };
  const [newDocUrl, setNewDocUrl] = useState('');
  const [editLocalModel, setEditLocalModel] = useState<Property | null>(null);
  const [isCalendarModalOpen, setIsCalendarModalOpen] = useState(false);
  const [isPriceAdjustOpen, setIsPriceAdjustOpen] = useState(false);
  const [adjustPriceValue, setAdjustPriceValue] = useState('');
  const [selectedContactIdForLog, setSelectedContactIdForLog] = useState<string>('');
  const [pendingAction, setPendingAction] = useState<{ text: string, type: 'comment' | 'action' } | null>(null);
  const [isClientSelectionModalOpen, setIsClientSelectionModalOpen] = useState(false);

  // Initialize edit model when modal opens
  React.useEffect(() => {
    if (isEditModalOpen) {
      setEditLocalModel(property);
    }
  }, [isEditModalOpen, property]);

  // Handle native back gestures for internal state of PropertyDetailSheet
  React.useEffect(() => {
    const anyModalOpen = isMetricModalOpen || isDocModalOpen || isEditModalOpen || !!documentingChecklist;

    const handlePopState = (e: PopStateEvent) => {
      if (anyModalOpen) {
        setIsMetricModalOpen(false);
        setIsDocModalOpen(false);
        setIsEditModalOpen(false);
        setDocumentingChecklist(null);
      }
    };

    if (anyModalOpen) {
      window.history.pushState({ propDetailModals: true }, "");
      window.addEventListener('popstate', handlePopState);
    }

    return () => window.removeEventListener('popstate', handlePopState);
  }, [isMetricModalOpen, isDocModalOpen, !!documentingChecklist]);

  const handleSubmitDoc = (e: React.FormEvent) => {
    e.preventDefault();
    if (newDocName && newDocUrl) {
      const doc: DocumentRef = {
        id: Math.random().toString(36).substr(2, 9),
        name: newDocName,
        url: newDocUrl,
        type: newDocUrl.includes('drive.google') ? 'Drive' : 'Link',
        uploadedAt: new Date().toLocaleDateString()
      };
      onUpdate({
        ...property,
        documents: [doc, ...(property.documents || [])]
      });
      setIsDocModalOpen(false);
      setNewDocName('');
      setNewDocUrl('');
    }
  };

  // Exclusivity calc
  const loadingDate = new Date(property.loadingDate);
  const closingDate = new Date(loadingDate);
  closingDate.setDate(loadingDate.getDate() + property.exclusivityDays);
  const diffTime = closingDate.getTime() - new Date().getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  
  let statusColor = 'border-white';
  let cardColor = 'border-[#F1F5F9] bg-[#F8FAFC]';
  let textColor = 'text-[#0F172A]';

  if (diffDays < 7) {
    statusColor = 'border-red-500 ring-8 ring-red-50';
    cardColor = 'border-red-200 bg-red-50';
    textColor = 'text-red-600';
  } else if (diffDays <= 15) {
    statusColor = 'border-amber-500 ring-8 ring-amber-50';
    cardColor = 'border-amber-200 bg-amber-50';
    textColor = 'text-amber-600';
  } else {
    statusColor = 'border-emerald-500 ring-8 ring-emerald-50';
    cardColor = 'border-emerald-200 bg-emerald-50';
    textColor = 'text-emerald-600';
  }

  const handleAddLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLog.trim()) return;
    setPendingAction({ text: newLog, type: 'comment' });
    setIsClientSelectionModalOpen(true);
  };

  const handleAddActionLog = (actionText: string) => {
    setPendingAction({ text: actionText, type: 'action' });
    setIsClientSelectionModalOpen(true);
  };

  const confirmActionWithClient = (contactId: string) => {
    if (!pendingAction) return;
    const contact = contacts.find(c => c.id === contactId);
    
    const log: PropertyLog = {
      id: Math.random().toString(36).substr(2, 9),
      text: pendingAction.text,
      timestamp: new Date().toISOString(),
      user: 'Admin',
      type: pendingAction.type,
      contactId: contact?.id,
      contactName: contact?.name
    };

    onUpdate({
      ...property,
      logs: [log, ...property.logs]
    });

    if (pendingAction.type === 'comment') setNewLog('');
    setPendingAction(null);
    setIsClientSelectionModalOpen(false);
  };

  const toggleChecklist = (item: keyof typeof property.checklist) => {
    onUpdate({
      ...property,
      checklist: {
        ...property.checklist,
        [item]: !property.checklist[item]
      }
    });
  };

  const toggleMarketingChecklist = (item: keyof MarketingChecklist) => {
    const currentMkt = property.marketingChecklist || {
      colocarCartel: false,
      produccionFotos: false,
      publicarPortales: false,
      marketplace: false,
      pautaPublicitaria: false,
      reportesQuincenales: false,
      reporteMensual1: false,
      reporteMensual2: false,
      reporteMensual3: false
    };

    if (item === 'reporteMensual1' && !currentMkt.reporteMensual1) {
      const date = prompt('Ingresar fecha de presentación del Reporte Mensual 1:');
      if (date) {
        onUpdate({
          ...property,
          marketingChecklist: {
            ...currentMkt,
            [item]: true,
            featReporte1Date: date
          }
        });
      }
      return;
    }

    if (item === 'reporteMensual2' && !currentMkt.reporteMensual2) {
      const date = prompt('Ingresar fecha de presentación del Reporte Mensual 2:');
      if (date) {
        onUpdate({
          ...property,
          marketingChecklist: {
            ...currentMkt,
            [item]: true,
            featReporte2Date: date
          }
        });
      }
      return;
    }

    if (item === 'reporteMensual3' && !currentMkt.reporteMensual3) {
      const date = prompt('Ingresar fecha de presentación del Reporte Mensual 3:');
      if (date) {
        onUpdate({
          ...property,
          marketingChecklist: {
            ...currentMkt,
            [item]: true,
            featReporte3Date: date
          }
        });
      }
      return;
    }

    if (item === 'reportesQuincenales' && !currentMkt.reportesQuincenales) {
      const date = prompt('Ingresar fecha de presentación del primer reporte quincenal:');
      if (date) {
        onUpdate({
          ...property,
          marketingChecklist: {
            ...currentMkt,
            [item]: true,
            featReportesDate: date
          }
        });
      }
      return;
    }

    onUpdate({
      ...property,
      marketingChecklist: {
        ...currentMkt,
        [item]: !currentMkt[item]
      }
    });
  };

  const handleExportMonthlyPDF = (monthName: string) => {
    try {
      const doc = new jsPDF();
      doc.setFillColor(15, 23, 42);
      doc.rect(0, 0, 210, 40, 'F');
      doc.setFontSize(22);
      doc.setTextColor(255, 255, 255);
      doc.text("ESTUDIO COACH", 20, 25);
      doc.setFontSize(10);
      doc.setTextColor(148, 163, 184);
      doc.text(`Reporte Mensual (${monthName}) - ${property.name.toUpperCase()}`, 20, 33);
      
      const filteredMetrics = property.metrics.filter(m => m.month.toLowerCase() === monthName.toLowerCase());
      const metricsData = filteredMetrics.map(m => [
        m.platform || 'General',
        m.views?.toLocaleString() || '0',
        m.interactions.toLocaleString(),
        m.clicks.toLocaleString(),
        m.shares?.toLocaleString() || '0',
        m.saves.toLocaleString(),
        m.leads.toString()
      ]);

      autoTable(doc, {
        startY: 55,
        head: [['Canal / Plataforma', 'Vistas', 'Interacciones', 'Clics', 'Compartidos', 'Guardados', 'Leads']],
        body: metricsData.length > 0 ? metricsData : [['General', '0', '0', '0', '0', '0', '0']],
        theme: 'striped',
        headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 9, fontStyle: 'bold', cellPadding: 5 },
        bodyStyles: { fontSize: 9, cellPadding: 5 },
        margin: { left: 20, right: 20 }
      });

      doc.save(`Reporte_Mensual_${monthName.replace(/\s+/g, '_')}_${property.name.replace(/\s+/g, '_')}.pdf`);
      toast.success(`Reporte mensual de ${monthName} generado con éxito`);
    } catch (error) {
      console.error('Error generating monthly PDF:', error);
      toast.error('Error al generar el reporte mensual');
    }
  };

  const handleExportGeneralPDF = () => {
    try {
      const doc = new jsPDF();
      doc.setFillColor(15, 23, 42);
      doc.rect(0, 0, 210, 40, 'F');
      doc.setFontSize(22);
      doc.setTextColor(255, 255, 255);
      doc.text("ESTUDIO COACH", 20, 25);
      doc.setFontSize(10);
      doc.setTextColor(148, 163, 184);
      doc.text(`Reporte General Acumulado - ${property.name.toUpperCase()}`, 20, 33);
      
      const metricsData = property.metrics.map(m => [
        m.month,
        m.platform || 'General',
        m.views?.toLocaleString() || '0',
        m.interactions.toLocaleString(),
        m.clicks.toLocaleString(),
        m.shares?.toLocaleString() || '0',
        m.saves.toLocaleString(),
        m.leads.toString()
      ]);

      autoTable(doc, {
        startY: 55,
        head: [['Mes', 'Canal / Plataforma', 'Vistas', 'Interacciones', 'Clics', 'Compartidos', 'Guardados', 'Leads']],
        body: metricsData.length > 0 ? metricsData : [['---', 'General', '0', '0', '0', '0', '0', '0']],
        theme: 'striped',
        headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 9, fontStyle: 'bold', cellPadding: 5 },
        bodyStyles: { fontSize: 9, cellPadding: 5 },
        margin: { left: 20, right: 20 }
      });

      doc.save(`Reporte_General_${property.name.replace(/\s+/g, '_')}.pdf`);
      toast.success('Reporte general acumulado generado con éxito');
    } catch (error) {
      console.error('Error generating general PDF:', error);
      toast.error('Error al generar el reporte general');
    }
  };

  const handleExportPDF = async () => {
    try {
      const doc = new jsPDF();
      
      // Header decorativo
      doc.setFillColor(15, 23, 42); // slate-900
      doc.rect(0, 0, 210, 40, 'F');
      
      await addLogoToPDF(doc, 20, 10, 20, 20);

      doc.setFontSize(22);
      doc.setTextColor(255, 255, 255);
      doc.text("ESTUDIO COACH", 45, 25);
      
      doc.setFontSize(10);
      doc.setTextColor(148, 163, 184); // slate-400
      doc.text("Reporte de Rendimiento de Mercado", 45, 33);
      
      // Info Propiedad
      doc.setFontSize(14);
      doc.setTextColor(15, 23, 42);
      doc.text(property.name.toUpperCase(), 20, 55);
      
      doc.setFontSize(10);
      doc.setTextColor(100, 116, 139);
      doc.text(`Categoría: ${property.category}`, 20, 62);
      doc.text(`Estado Actual: ${getEffectivePropertyStatus(property)}`, 20, 68);
      doc.text(`Fecha Reporte: ${new Date().toLocaleDateString()}`, 145, 55);

      // Separamos "General" vs Plataformas para el reporte
      const platformMetrics = property.metrics.filter(m => m.platform !== 'General' && m.platform);
      const generalMetrics = property.metrics.filter(m => m.platform === 'General' || !m.platform);
      
      // Tabla de Métricas por Plataforma
      const metricsData = platformMetrics.map(m => [
        m.month,
        m.platform || 'General',
        m.views?.toLocaleString() || '0',
        m.interactions.toLocaleString(),
        m.clicks.toLocaleString(),
        m.shares?.toLocaleString() || '0',
        m.saves.toLocaleString(),
        m.leads.toString()
      ]);

      if (metricsData.length > 0) {
        doc.setFontSize(11);
        doc.setTextColor(15, 23, 42);
        doc.text("DESGLOSE POR PLATAFORMA", 20, 78);

      autoTable(doc, {
          startY: 85,
          head: [['Mes', 'Plataforma', 'Vistas', 'Interacciones', 'Clics', 'Compartidos', 'Guardados', 'Leads']],
          body: metricsData,
          theme: 'striped',
          headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 8, fontStyle: 'bold', cellPadding: 4 },
          bodyStyles: { fontSize: 8, cellPadding: 4 },
          margin: { left: 20, right: 20 }
        });
      }

      // Tabla de Reportes Generales (si existen)
      const lastY = (doc as any).lastAutoTable?.finalY || 82;
      const generalData = generalMetrics.map(m => [
        m.month,
        'REPORTADO GEN.',
        m.views?.toLocaleString() || '0',
        m.interactions.toLocaleString(),
        m.clicks.toLocaleString(),
        m.shares?.toLocaleString() || '0',
        m.saves.toLocaleString(),
        m.leads.toString()
      ]);

      if (generalData.length > 0) {
        const startY = lastY + 10;
        doc.setFontSize(11);
        doc.setTextColor(15, 23, 42);
        doc.text("REPORTES GENERALES SUMINISTRADOS", 20, startY);

        autoTable(doc, {
          startY: startY + 6,
          head: [['Mes', 'T. Reportado', 'Vistas', 'Interacciones', 'Clics', 'Compartidos', 'Guardados', 'Leads']],
          body: generalData,
          theme: 'striped',
          headStyles: { fillColor: [71, 85, 105], textColor: 255, fontSize: 8, fontStyle: 'bold', cellPadding: 4 },
          bodyStyles: { fontSize: 8, cellPadding: 4 },
          margin: { left: 20, right: 20 }
        });
      }

      // Resumen Total (Sumatoria Real)
      const finalY = (doc as any).lastAutoTable?.finalY + 15 || 82;
      
      const calculateSummary = (field: 'interactions' | 'leads' | 'clicks' | 'views' | 'shares' | 'saves') => {
        const platformSpecific = property.metrics.filter(m => m.platform && m.platform !== 'General');
        const source = platformSpecific.length > 0 ? platformSpecific : property.metrics.filter(m => m.platform === 'General' || !m.platform);
        return source.reduce((acc, m) => acc + ((m[field] ?? 0) as number), 0);
      };

      const totalViews = calculateSummary('views');
      const totalInteractions = calculateSummary('interactions');
      const totalClicks = calculateSummary('clicks');
      const totalShares = calculateSummary('shares');
      const totalSaves = calculateSummary('saves');
      const totalLeads = calculateSummary('leads');

      // Agregamos una fila de Total Acumulado si hay varias plataformas
      if (platformMetrics.length > 0) {
        autoTable(doc, {
          startY: finalY,
          head: [['', 'TOTAL ACUMULADO', totalViews.toLocaleString(), totalInteractions.toLocaleString(), totalClicks.toLocaleString(), totalShares.toLocaleString(), totalSaves.toLocaleString(), totalLeads.toString()]],
          body: [],
          theme: 'plain',
          headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontSize: 8, fontStyle: 'bold' },
          margin: { left: 20, right: 20 }
        });
      }

      const summaryY = (doc as any).lastAutoTable?.finalY + 15 || finalY + 15;

      doc.setFillColor(248, 250, 252);
      doc.roundedRect(20, summaryY, 170, 45, 5, 5, 'F');
      
      doc.setFontSize(12);
      doc.setTextColor(15, 23, 42);
      doc.text("RESUMEN DE PERFORMANCE GLOBAL", 30, summaryY + 10);
      
      doc.setFontSize(10);
      doc.text(`Total Visualizaciones: ${totalViews.toLocaleString()}`, 30, summaryY + 20);
      doc.text(`Total Interacciones: ${totalInteractions.toLocaleString()}`, 30, summaryY + 28);
      doc.text(`Total Clics en Enlace: ${totalClicks.toLocaleString()}`, 30, summaryY + 36);
      
      doc.text(`Total Veces Compartidas: ${totalShares.toLocaleString()}`, 110, summaryY + 28);
      doc.setTextColor(37, 99, 235); // blue-600
      doc.text(`TOTAL LEADS GENERADOS: ${totalLeads}`, 110, summaryY + 20);

      // --- ADDING NEW SECTIONS ---
      let newY = summaryY + 60;
      
      const checkPageBreak = (neededSpace: number) => {
        if (newY + neededSpace > 280) {
          doc.addPage();
          newY = 20;
        }
      };

      // 2. Acciones de MKT
      checkPageBreak(50);
      doc.setFontSize(14);
      doc.setTextColor(15, 23, 42);
      doc.text("Plan Estratégico y Acciones de Marketing", 20, newY);
      newY += 10;
      
      autoTable(doc, {
        startY: newY,
        head: [['Acciones de MKT (Checklist)', 'Estado']],
        body: [
          ['Colocar Cartel', property.marketingChecklist?.colocarCartel ? 'TILDADO' : 'PENDIENTE'],
          ['Producción de Fotos', property.marketingChecklist?.produccionFotos ? 'TILDADO' : 'PENDIENTE'],
          ['Publicar en Portales', property.marketingChecklist?.publicarPortales ? 'TILDADO' : 'PENDIENTE'],
          ['Marketplace', property.marketingChecklist?.marketplace ? 'TILDADO' : 'PENDIENTE'],
          ['Pauta Publicitaria', property.marketingChecklist?.pautaPublicitaria ? 'TILDADO' : 'PENDIENTE'],
          ['Reporte Mensual 1', property.marketingChecklist?.reporteMensual1 ? `TILDADO (${property.marketingChecklist?.featReporte1Date || ''})` : 'PENDIENTE'],
          ['Reporte Mensual 2', property.marketingChecklist?.reporteMensual2 ? `TILDADO (${property.marketingChecklist?.featReporte2Date || ''})` : 'PENDIENTE'],
          ['Reporte Mensual 3', property.marketingChecklist?.reporteMensual3 ? `TILDADO (${property.marketingChecklist?.featReporte3Date || ''})` : 'PENDIENTE']
        ],
        theme: 'striped',
        headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 10, fontStyle: 'bold', cellPadding: 5 },
        bodyStyles: { fontSize: 9, cellPadding: 5 },
        margin: { left: 20, right: 20 }
      });
      
      newY = (doc as any).lastAutoTable.finalY + 10;
      
      // 3. Receta de contenidos
      checkPageBreak(60);
      autoTable(doc, {
        startY: newY,
        head: [['Receta de Contenidos (Checklist)', 'Estado']],
        body: [
          ['Historia', property.checklist.historia ? 'TILDADO' : 'PENDIENTE'],
          ['Carrusel', property.checklist.carrusel ? 'TILDADO' : 'PENDIENTE'],
          ['Catálogo WPP', property.checklist.catalogoWpp ? 'TILDADO' : 'PENDIENTE'],
          ['Video Horizontal', property.checklist.videoHorizontal ? 'TILDADO' : 'PENDIENTE'],
          ['Expediente Drive', property.checklist.expedienteDrive ? 'TILDADO' : 'PENDIENTE']
        ],
        theme: 'striped',
        headStyles: { fillColor: [71, 85, 105], textColor: 255, fontSize: 10, fontStyle: 'bold', cellPadding: 5 },
        bodyStyles: { fontSize: 9, cellPadding: 5 },
        margin: { left: 20, right: 20 }
      });
      
      newY = (doc as any).lastAutoTable.finalY + 15;
      
      // 4. Piezas de Contenido (Campañas)
      const propContents = allContents.filter(c => c.propertyId === property.id);
      if (propContents.length > 0) {
        checkPageBreak(40);
        doc.setFontSize(14);
        doc.setTextColor(15, 23, 42);
        doc.text("Piezas de Contenido Vinculadas", 20, newY);
        newY += 10;
        
        autoTable(doc, {
          startY: newY,
          head: [['Formato', 'Pilar', 'Estado', 'Fecha']],
          body: propContents.map(c => [
            c.format,
            c.pillar,
            c.status,
            new Date(c.date).toLocaleDateString()
          ]),
          theme: 'striped',
          headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 10, fontStyle: 'bold', cellPadding: 5 },
          bodyStyles: { fontSize: 9, cellPadding: 5 },
          margin: { left: 20, right: 20 }
        });
        newY = (doc as any).lastAutoTable.finalY + 15;
      }
      
      // 5. Clientes e Interesados Asociados
      const associatedContacts = contacts.filter(c => c.property === property.name);
      if (associatedContacts.length > 0) {
        checkPageBreak(50);
        doc.setFontSize(14);
        doc.setTextColor(15, 23, 42);
        doc.text("Clientes e Interesados Asociados (CRM)", 20, newY);
        newY += 10;

        autoTable(doc, {
          startY: newY,
          head: [['Nombre del Cliente', 'Tipo', 'Etapa / Status', 'Última Observación']],
          body: associatedContacts.map(c => {
            const latestNote = c.notes?.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())[0];
            return [
              c.name,
              c.clientType || 'Lead',
              c.stage || 'PROSPECTO',
              latestNote ? latestNote.text : 'Sin observaciones'
            ];
          }),
          theme: 'striped',
          headStyles: { fillColor: [37, 99, 235], textColor: 255, fontSize: 10, fontStyle: 'bold', cellPadding: 5 },
          bodyStyles: { fontSize: 9, cellPadding: 5 },
          margin: { left: 20, right: 20 }
        });
        newY = (doc as any).lastAutoTable.finalY + 15;
      }
      
      // 6. Historial Operativo (Logs/Bitácora)
      if (property.logs && property.logs.length > 0) {
        checkPageBreak(40);
        doc.setFontSize(14);
        doc.setTextColor(15, 23, 42);
        doc.text("Historial Operativo (Bitácora)", 20, newY);
        newY += 10;
        
        autoTable(doc, {
          startY: newY,
          head: [['Fecha y Hora', 'Tipo', 'Usuario', 'Cliente Asociado', 'Gestión / Observación']],
          body: property.logs.map(log => [
            `${new Date(log.timestamp).toLocaleDateString()} ${new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
            log.type === 'action' ? 'ACCIÓN' : 'NOTA',
            log.user,
            log.contactName || '---',
            log.text
          ]),
          theme: 'striped',
          headStyles: { fillColor: [71, 85, 105], textColor: 255, fontSize: 10, fontStyle: 'bold', cellPadding: 5 },
          bodyStyles: { fontSize: 8, cellPadding: 5 },
          columnStyles: {
            0: { cellWidth: 35 },
            1: { cellWidth: 20 },
            2: { cellWidth: 20 },
            3: { cellWidth: 30 },
            4: { cellWidth: 'auto' }
          },
          margin: { left: 20, right: 20 }
        });
      }

      // Footer
      const totalPages = (doc as any).internal.getNumberOfPages();
      for (let i = 1; i <= totalPages; i++) {
        doc.setPage(i);
        doc.setFontSize(8);
        doc.setTextColor(148, 163, 184);
        doc.text("Este reporte refleja el impacto digital y la gestión de la propiedad en el ecosistema Estudio Coach.", 20, 285);
      }

      doc.save(`Performance_${property.name.replace(/\s+/g, '_')}.pdf`);
    } catch (error) {
      console.error('Error generating PDF:', error);
      toast.error('Error al generar el PDF de métricas');
    }
  };

  const handleDeleteMetric = (metricId: string) => {
    if (!confirm('¿Estás seguro de que deseas eliminar este reporte de métricas?')) return;
    
    onUpdate({
      ...property,
      metrics: property.metrics.filter(m => m.id !== metricId)
    });
  };

  return (
    <div className={`space-y-8 ${isModalMode ? 'h-full flex flex-col space-y-0 overflow-hidden' : ''}`}>
      {!isModalMode && (
        <button 
          onClick={onBack}
          className="flex items-center gap-2 text-xs font-black text-[#64748B] hover:text-[#0F172A] transition-all uppercase tracking-widest px-6 md:px-0"
        >
          <ChevronLeft size={16} />
          Volver a Propiedades
        </button>
      )}

      <div className={`md:rounded-[48px] border-x-0 md:border-4 overflow-hidden shadow-2xl transition-all ${statusColor} bg-white flex flex-col ${isModalMode ? 'h-full flex-1' : 'h-full md:h-auto'}`}>
        {/* Header Ficha - Atmospheric Background Image Card (ADN de Marca Category Card Style) */}
        <div className="relative p-6 md:p-14 overflow-hidden flex-shrink-0 min-h-[420px] flex flex-col justify-between">
          {/* Background image & gradient overlay */}
          {property.imageUrl ? (
            <img 
              src={property.imageUrl} 
              alt={property.name} 
              className="absolute inset-0 w-full h-full object-cover select-none pointer-events-none"
            />
          ) : (
            <div className="absolute inset-0 bg-[#0F172A]" />
          )}
          {/* Dark atmospheric gradient layer for text legibility */}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-900/90 to-slate-900/40" />
          
          <div className="absolute top-0 right-0 w-80 h-80 bg-blue-500/10 rounded-full blur-[120px] -mr-20 -mt-20 pointer-events-none" />

          {/* Top header action row - upload and report buttons side by side at the top */}
          <div className="relative z-10 flex flex-wrap justify-between items-center gap-4 mb-8 pb-6 border-b border-white/10 w-full">
            <div className="flex items-center gap-3">
              {!isModalMode && (
                <button 
                  onClick={onBack}
                  className="flex items-center gap-2 text-xs font-black text-white/80 hover:text-white transition-all bg-white/10 hover:bg-white/25 px-5 py-3 rounded-2xl border border-white/10 backdrop-blur-md cursor-pointer"
                >
                  <ChevronLeft size={16} /> Propiedades
                </button>
              )}
              {isModalMode && onCloseModal && (
                <button 
                  onClick={onCloseModal} 
                  className="p-3 text-white/40 hover:text-white transition-all bg-white/5 hover:bg-white/10 rounded-2xl border border-white/5"
                >
                  <XIcon size={20} />
                </button>
              )}
            </div>

            {/* Top Toolbar: upload and download buttons */}
            <div className="flex flex-wrap items-center gap-3">
              {/* Cambiar Portada Button */}
              <label className="flex items-center gap-2 text-xs font-black text-white bg-blue-600 hover:bg-blue-700 px-5 py-3 rounded-2xl transition-all cursor-pointer shadow-xl shadow-blue-500/20 hover:scale-105 active:scale-95">
                {isUploading ? <Loader2 size={14} className="animate-spin" /> : <Camera size={14} />}
                <span>{property.imageUrl ? 'Cambiar Portada' : 'Subir Portada'}</span>
                <input type="file" className="hidden" accept="image/*" onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                        try {
                            setIsUploading(true);
                            const localUrl = URL.createObjectURL(file);
                            onUpdate({...property, imageUrl: localUrl});

                            const url = await uploadFile(file, `properties/${property.id}/${Date.now()}`, { maxWidth: 1280, maxHeight: 960 });
                            onUpdate({...property, imageUrl: url});
                            toast.success('Imagen de portada cargada correctamente');
                        } catch (err) {
                            console.error("Error al subir imagen:", err);
                            toast.error('Error al subir imagen');
                        } finally {
                            setIsUploading(false);
                        }
                    }
                }} disabled={isUploading} />
              </label>

              {/* Descargar Reporte Button */}
              <button
                onClick={handleExportPDF}
                className="flex items-center gap-2 text-xs font-black text-slate-800 bg-white hover:bg-slate-100 px-5 py-3 rounded-2xl transition-all shadow-xl hover:scale-105 active:scale-95"
              >
                <Download size={14} className="text-blue-600" />
                <span>Descargar Reporte</span>
              </button>
            </div>
          </div>

          <div className="flex flex-col md:flex-row justify-between items-center md:items-end gap-8 relative z-10 w-full mt-auto">
            <div className="flex-1 min-w-0 text-center md:text-left">
              <div className="flex flex-wrap items-center justify-center md:justify-start gap-3 mb-4">
                <select 
                  value={getEffectivePropertyStatus(property)}
                  onChange={(e) => onUpdate({ ...property, status: e.target.value as PropertyStatus })}
                  className={`px-5 py-2 rounded-full text-[10px] font-black uppercase tracking-[0.2em] outline-none border-none cursor-pointer shadow-xl appearance-none transition-all ${
                    getEffectivePropertyStatus(property) === 'Vendido' ? 'bg-emerald-500 text-white hover:bg-emerald-600' : 
                    getEffectivePropertyStatus(property) === 'Fuera de comercialización' ? 'bg-red-500 text-white hover:bg-red-600' :
                    getEffectivePropertyStatus(property) === 'Por Ingresar' ? 'bg-slate-700 text-slate-300 hover:bg-slate-800' : 'bg-blue-600 text-white hover:bg-blue-700'
                  }`}
                >
                  <option value="Por Ingresar">Por Ingresar</option>
                  <option value="Prelisting">Prelisting</option>
                  <option value="Producido">Producido</option>
                  <option value="Reservado">Reservado</option>
                  <option value="Vendido">Vendido</option>
                  <option value="Fuera de comercialización">Fuera de comercialización</option>
                </select>
                <span className="px-5 py-2 rounded-full text-[10px] font-black uppercase tracking-[0.2em] bg-white/10 text-white italic border border-white/15 backdrop-blur-md">
                  {property.category}
                </span>
              </div>
              <div className="flex items-center justify-center md:justify-start gap-4 mb-4">
                <h2 className="text-3xl md:text-6xl font-black text-white tracking-tighter italic uppercase leading-none break-words drop-shadow-sm">{property.name}</h2>
                <button onClick={() => setIsEditModalOpen(true)} className="p-2.5 bg-white/5 hover:bg-white/10 rounded-xl text-white/40 hover:text-white transition-all border border-white/5">
                  <Edit2 size={16} />
                </button>
              </div>
              <div className="flex flex-wrap justify-center md:justify-start items-center gap-6 text-white/50 mb-4 font-bold text-[11px] uppercase tracking-widest">
                <div className="flex items-center gap-2">
                  <Calendar size={14} className="text-blue-400" />
                  <span>Carga: {property.loadingDate}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Activity size={14} className="text-blue-400" />
                  <span>Actividad: {property.lastUpdated}</span>
                </div>
              </div>
              {property.publicLink ? (
                <div className="flex items-center justify-center md:justify-start gap-3">
                  <a 
                    href={property.publicLink} 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="flex items-center gap-2.5 px-5 py-2.5 bg-blue-500/20 border border-blue-400/30 rounded-xl text-blue-100 text-[10px] font-black uppercase tracking-widest hover:bg-blue-500/40 transition-all group backdrop-blur-sm"
                  >
                    <ExternalLink size={14} className="group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                    Visualizar en Portales
                  </a>
                  <button 
                    onClick={() => {
                        const link = prompt('Actualizar link de portales:', property.publicLink);
                        if (link !== null) onUpdate({ ...property, publicLink: link });
                    }}
                    className="p-2.5 bg-white/5 hover:bg-white/10 rounded-xl text-white/40 hover:text-white transition-all border border-white/5"
                  >
                    <Edit2 size={14} />
                  </button>
                </div>
              ) : (
                <button 
                  onClick={() => {
                    const link = prompt('Ingresar link de portales inmobiliarios:');
                    if (link) onUpdate({ ...property, publicLink: link });
                  }}
                  className="flex items-center gap-2.5 text-[10px] font-black text-white/50 uppercase tracking-[0.2em] hover:text-white transition-all py-2.5 group"
                >
                  <Plus size={16} className="group-hover:rotate-90 transition-transform" /> Vincular Portales de Venta
                </button>
              )}
            </div>

              {/* Exclusividad Block - Highlighted & Glowing */}
            <div className="w-full md:w-auto self-stretch md:self-auto flex shrink-0 flex-col gap-4">
              <div className={`p-8 md:p-9 rounded-[40px] border-2 min-w-[290px] flex-1 flex flex-col justify-between shadow-2xl relative transition-all overflow-hidden ${
                diffDays < 7 ? 'border-red-500/40 bg-red-950/60 shadow-red-900/30 text-rose-100' : 
                diffDays <= 15 ? 'border-amber-500/40 bg-amber-950/60 shadow-amber-900/30 text-amber-100' : 
                'border-emerald-500/40 bg-emerald-950/60 shadow-emerald-900/35 text-emerald-100'
              }`}>
                  {/* Glowing light effect behind content */}
                  <div className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-40 h-40 rounded-full blur-[70px] opacity-25 pointer-events-none ${
                    diffDays < 7 ? 'bg-red-500' : diffDays <= 15 ? 'bg-amber-500' : 'bg-emerald-500'
                  }`} />

                  <div className="relative z-10 text-center md:text-left">
                    <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest leading-none mb-4 ${
                      diffDays < 7 ? 'bg-red-500/20 text-red-300 border border-red-500/30' : 
                      diffDays <= 15 ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' : 
                      'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    }`}>
                      <AlertCircle size={10} className="animate-pulse" />
                      {diffDays < 0 ? 'VENCIDO' : diffDays < 7 ? '¡CRÍTICO / POR VENCER!' : diffDays <= 15 ? 'ATENCIÓN REQUERIDA' : 'EXCLUSIVIDAD ACTIVA'}
                    </span>
                    
                    <p className="text-[10px] font-black text-white/50 uppercase tracking-[0.25em] mb-1">{diffDays < 0 ? 'Días vencidos' : 'Días restantes'}</p>
                    
                    <div className="flex items-baseline justify-center md:justify-start gap-1.5">
                      <p className={`text-7xl md:text-8xl font-black italic tracking-tighter leading-none text-white drop-shadow-[0_4px_12px_rgba(0,0,0,0.6)] ${
                        diffDays < 0 ? 'text-white' : diffDays < 7 ? 'text-red-400' : diffDays <= 15 ? 'text-amber-400' : 'text-emerald-400'
                      }`}>{Math.abs(diffDays)}</p>
                      <p className="text-xl font-black italic tracking-tighter text-white/50 uppercase">Días</p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between mt-6 pt-5 border-t border-white/10 relative z-10 w-full text-[10px] uppercase font-bold text-white/40">
                    <div className="flex flex-col">
                      <span className="text-[8px] text-white/30 uppercase tracking-widest">Inicio</span>
                      <span className="font-sans text-white/70 mt-0.5">{loadingDate.toLocaleDateString()}</span>
                    </div>
                    <div className="h-6 w-[1px] bg-white/10" />
                    <div className="flex flex-col text-right">
                      <span className="text-[8px] text-white/30 uppercase tracking-widest">Fin</span>
                      <span className="font-sans text-white/70 mt-0.5">{closingDate.toLocaleDateString()}</span>
                    </div>
                  </div>
              </div>
              
              {diffDays <= 0 && (
                <div className="flex flex-col gap-2">
                  <button 
                    onClick={() => {
                        const newEndDate = prompt('Ingresa la nueva fecha de fin (YYYY-MM-DD):');
                        if (newEndDate) {
                            const newDate = new Date(newEndDate);
                            const oldDate = new Date(property.loadingDate);
                            const newExclusivityDays = Math.ceil((newDate.getTime() - oldDate.getTime()) / (1000 * 60 * 60 * 24));
                            
                            onUpdate({
                                ...property,
                                exclusivityDays: newExclusivityDays,
                                logs: [{
                                    id: Math.random().toString(36).substr(2, 9),
                                    text: `Propiedad renovada: Nueva fecha fin ${newEndDate}`,
                                    timestamp: new Date().toISOString(),
                                    user: currentUser?.name || 'Admin',
                                    type: 'action'
                                }, ...property.logs]
                            });
                            toast.success('Fechas renovadas correctamente');
                        }
                    }}
                    className="w-full bg-white text-blue-600 font-black py-3 rounded-2xl text-xs uppercase tracking-widest hover:bg-blue-50 transition-all shadow-lg"
                  >
                    Renovar Fechas
                  </button>
                  <button 
                    onClick={() => {
                        if (confirm('¿Estás seguro de que deseas dar de baja esta propiedad?')) {
                            onUpdate({
                                ...property,
                                status: 'Fuera de comercialización',
                                logs: [{
                                    id: Math.random().toString(36).substr(2, 9),
                                    text: 'Propiedad dada de baja por vencimiento',
                                    timestamp: new Date().toISOString(),
                                    user: currentUser?.name || 'Admin',
                                    type: 'action'
                                }, ...property.logs]
                            });
                            toast.success('Propiedad dada de baja');
                        }
                    }}
                    className="w-full bg-red-600 text-white font-black py-3 rounded-2xl text-xs uppercase tracking-widest hover:bg-red-700 transition-all shadow-lg"
                  >
                    Dar de Baja
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar bg-[#F8FAFC] pb-10">
          <div className="px-6 md:px-14 sticky top-0 bg-[#F8FAFC] z-20 pt-8 pb-4">
            <div className="flex overflow-x-auto gap-2 p-2 bg-white rounded-3xl border border-slate-200 w-fit no-scrollbar shadow-xl shadow-slate-200/50">
              <TabItem label="Plan Estratégico" active={activeSubTab === 'diagnostico'} onClick={() => setActiveSubTab('diagnostico')} icon={<ClipboardList size={18} />} />
              <TabItem label="Dashboard Venta" active={activeSubTab === 'rendimiento'} onClick={() => setActiveSubTab('rendimiento')} icon={<TrendingUp size={18} />} />
            </div>
          </div>

          <div className="px-6 md:px-14 mt-6">
            <AnimatePresence mode="wait">
          {activeSubTab === 'diagnostico' && (
            <motion.div 
              key="diag"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
              className="space-y-12"
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                <div className="space-y-6">
                  <div className="flex items-center justify-between">
                    <h4 className="flex items-center gap-2 font-black text-[#0F172A] uppercase italic tracking-tight">
                      <FileText size={20} className="text-purple-600" />
                      Piezas de Contenido en Campaña
                    </h4>
                    <button 
                      onClick={() => setIsAddContentModalOpen(true)}
                      className="flex items-center gap-2 px-4 py-2 bg-purple-50 text-purple-600 rounded-xl hover:bg-purple-100 transition-all text-xs font-black uppercase tracking-widest"
                    >
                      <Plus size={14} />
                      Agregar Contenido
                    </button>
                  </div>
                  
                  <div className="grid grid-cols-1 gap-4 max-h-[400px] overflow-y-auto pr-2 custom-scrollbar">
                    {allContents.filter(c => c.propertyId === property.id).length === 0 ? (
                      <div className="py-12 flex flex-col items-center justify-center text-[#94A3B8] bg-[#F8FAFC] border-2 border-dashed border-[#F1F5F9] rounded-[32px]">
                        <p className="text-xs font-bold uppercase italic tracking-widest text-center px-4">No hay piezas vinculadas aún</p>
                      </div>
                    ) : (
                      allContents.filter(c => c.propertyId === property.id).map(content => (
                        <div 
                          key={content.id} 
                          onClick={() => onContentClick && onContentClick(content)}
                          className="bg-white p-6 rounded-[32px] border border-[#F1F5F9] shadow-sm hover:shadow-md hover:border-purple-200 transition-all cursor-pointer group"
                        >
                           <div className="flex items-center justify-between mb-4">
                             <span className="text-[10px] font-black uppercase tracking-widest bg-purple-50 text-purple-600 px-2 py-1 rounded-lg">
                               {content.format}
                             </span>
                             <span className="text-[10px] font-black uppercase tracking-widest text-[#64748B] group-hover:text-purple-600">
                               Ver Detalle <ChevronRight size={12} className="inline opacity-0 group-hover:opacity-100 transition-all -ml-2 group-hover:ml-0" />
                             </span>
                           </div>
                           <h5 className="font-bold text-[#0F172A] mb-4 line-clamp-2 leading-tight">{content.title}</h5>
                           <div className="pt-4 border-t border-[#F1F5F9] flex items-center justify-between">
                              <span className={`text-[9px] font-black uppercase tracking-widest px-2 py-1 rounded-full ${
                                 content.status === 'Aprobado' ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'
                              }`}>
                                 {content.status}
                              </span>
                              {content.metrics && (
                                 <div className="flex items-center gap-2 text-blue-600">
                                    <TrendingUp size={12} />
                                    <span className="text-[10px] font-bold">{content.metrics.views}</span>
                                 </div>
                              )}
                           </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="space-y-6">
                  <div className="flex items-center justify-between">
                    <h4 className="flex items-center gap-2 font-black text-[#0F172A] uppercase italic tracking-tight">
                      <ClipboardCheck size={20} className="text-blue-600" />
                      Receta de Contenidos
                    </h4>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    {(Object.keys(CHECKLIST_LABELS) as (keyof PropertyChecklist)[]).map((typedKey) => {
                      const value = property.checklist[typedKey] || false;
                      const isAllowed = RECIPE_BY_CATEGORY[property.category].includes(typedKey);
                      const label = CHECKLIST_LABELS[typedKey];

                      if (!isAllowed) {
                        return (
                          <div 
                            key={typedKey}
                            className="p-4 rounded-2xl border-2 border-slate-100 bg-slate-50 text-slate-400 flex items-center justify-between opacity-50 cursor-not-allowed"
                            title="Acción no requerida para esta categoría de propiedad"
                          >
                            <div className="flex flex-col items-start gap-1">
                              <span className="text-xs font-black uppercase tracking-tighter">{label}</span>
                              <span className="text-[8px] font-bold bg-slate-200 px-1.5 py-0.5 rounded uppercase tracking-widest">Bloqueado</span>
                            </div>
                            <Info size={16} className="text-slate-300" />
                          </div>
                        );
                      }

                      return (
                        <button 
                          key={typedKey}
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setDocumentingChecklist(typedKey);
                            setDocReadyState(value);
                            setDocLinkState(property.checklistLinks?.[typedKey] || '');
                          }}
                          className={`p-4 rounded-2xl border-2 flex items-center justify-between transition-all group relative overflow-hidden ${
                            value ? 'border-emerald-200 bg-emerald-50 text-emerald-900 border-b-4 hover:bg-emerald-100 cursor-pointer' : 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100 cursor-pointer'
                          }`}
                        >
                          <div className="flex flex-col items-start gap-1">
                            <span className="text-xs font-black uppercase tracking-tighter">{label}</span>
                            {value && property.checklistLinks?.[typedKey] && (
                                <span className="text-[8px] font-bold text-emerald-600 bg-emerald-100/50 px-1.5 py-0.5 rounded uppercase tracking-widest">Link Listo</span>
                            )}
                          </div>
                          {value ? (
                            <CheckCircle2 size={18} className="text-emerald-500" />
                          ) : <div className="w-5 h-5 rounded-lg border-2 border-red-300 group-hover:border-red-400 group-hover:bg-red-200 transition-all" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {activeSubTab === 'clientes' && (
            <motion.div 
              key="clients"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
              className="space-y-8"
            >
              <div className="bg-white p-10 rounded-[48px] border border-slate-100 shadow-sm">
                <div className="flex items-center justify-between mb-8">
                  <div>
                    <h4 className="text-xl font-black text-[#0F172A] uppercase italic tracking-tight">
                      Interesados y Clientes Asociados
                    </h4>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">
                      Personas vinculadas a este activo desde CRM
                    </p>
                  </div>
                  <div className="bg-blue-50 text-blue-600 px-4 py-2 rounded-2xl text-[10px] font-black uppercase tracking-widest">
                    {contacts.filter(c => c.property === property.name).length} Contactos
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4">
                  {contacts.filter(c => c.property === property.name).length > 0 ? (
                    contacts.filter(c => c.property === property.name).map(c => {
                      const latestNote = c.notes?.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())[0];
                      
                      return (
                        <div 
                          key={c.id} 
                          onClick={() => onViewContact?.(c.id)}
                          className="p-8 bg-slate-50 rounded-[40px] border border-slate-100 flex flex-col md:flex-row items-start md:items-center justify-between group hover:bg-white hover:shadow-2xl hover:shadow-slate-200/50 transition-all cursor-pointer"
                        >
                          <div className="flex items-center gap-6 mb-4 md:mb-0">
                            <div className="w-16 h-16 rounded-[24px] bg-white border border-slate-200 flex items-center justify-center overflow-hidden shadow-sm group-hover:scale-110 transition-transform">
                              {c.avatar ? <img src={c.avatar} className="w-full h-full object-cover" /> : <Users className="text-slate-300" size={24} />}
                            </div>
                            <div>
                              <p className="font-black text-[#0F172A] text-lg uppercase italic tracking-tight">{c.name}</p>
                              <div className="flex items-center gap-2 mt-1">
                                <span className="text-[10px] font-black text-blue-600 uppercase tracking-widest">{c.clientType || 'Lead'}</span>
                                <span className="text-slate-300">•</span>
                                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{c.stage || 'CONTACTO'}</span>
                              </div>
                            </div>
                          </div>
                          
                          <div className="flex-1 max-w-md mx-8">
                             {latestNote ? (
                               <div className="bg-white/50 p-4 rounded-2xl border border-slate-100">
                                 <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1 italic">Última Observación CRM</p>
                                 <p className="text-[11px] text-slate-600 font-medium leading-relaxed italic">"{latestNote.text}"</p>
                               </div>
                             ) : (
                               <p className="text-[10px] font-bold text-slate-300 uppercase tracking-widest">Sin observaciones registradas</p>
                             )}
                          </div>

                          <div className="text-right shrink-0">
                            <span className={`inline-flex items-center gap-2 text-[10px] font-black px-5 py-2.5 rounded-2xl uppercase italic ${
                              c.stage === 'CIERRE' ? 'bg-emerald-50 text-emerald-700' :
                              c.stage === 'NEGOCIACION' ? 'bg-amber-50 text-amber-700' :
                              c.stage === 'CAPTACION' ? 'bg-blue-50 text-blue-700' :
                              'bg-slate-100 text-slate-600'
                            }`}>
                              <div className={`w-1.5 h-1.5 rounded-full ${
                                c.stage === 'CIERRE' ? 'bg-emerald-500' :
                                c.stage === 'NEGOCIACION' ? 'bg-amber-500' :
                                c.stage === 'CAPTACION' ? 'bg-blue-500' :
                                'bg-slate-400'
                              }`} />
                              {c.stage || 'PROSPECTO'}
                            </span>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="col-span-2 py-16 text-center bg-slate-50 rounded-[40px] border border-dashed border-slate-200">
                      <Users size={48} className="mx-auto text-slate-200 mb-4" />
                      <p className="text-slate-400 font-bold uppercase tracking-widest text-xs italic">No hay clientes asociados directamente desde CRM</p>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )}

          {activeSubTab === 'rendimiento' && (
            <motion.div 
              key="perf"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
              className="space-y-8"
            >
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                <div>
                  <h4 className="flex items-center gap-2 font-black text-[#0F172A] uppercase italic tracking-tight">
                    <Activity size={20} className="text-blue-600" />
                    Rendimiento de Mercado (Métricas)
                  </h4>
                  <div className="flex gap-2 mt-4">
                    {['General', 'TikTok', 'Instagram', 'Marketplace', 'Anuncios', 'Facebook'].map((p) => (
                      <button
                        key={p}
                        onClick={() => setSelectedPlatform(p as Platform)}
                        className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${
                          selectedPlatform === p 
                            ? 'bg-[#0F172A] text-white' 
                            : 'bg-white text-[#64748B] border border-[#E2E8F0] hover:bg-slate-50'
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <button 
                    onClick={() => setIsReportModalOpen(true)}
                    className="p-3 bg-white border border-[#E2E8F0] text-[#64748B] rounded-2xl hover:bg-blue-50 hover:text-blue-600 transition-all shadow-sm flex items-center gap-2 text-xs font-black uppercase"
                    title="Exportar Reporte PDF"
                  >
                    <Download size={18} />
                    <span>Reportes</span>
                  </button>
                  <button 
                    onClick={() => {
                      setEditingMetric(null);
                      setIsMetricModalOpen(true);
                    }}
                    className="bg-black text-white px-6 py-2.5 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:scale-105 transition-transform"
                  >
                    Cargar Métricas del Mes
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                {selectedPlatform === 'General' && property.metrics.length > 0 && (() => {
                  const getAggregated = (field: 'interactions' | 'leads' | 'clicks' | 'views' | 'shares' | 'saves') => {
                    const platformSpecific = property.metrics.filter(m => m.platform && m.platform !== 'General');
                    const source = platformSpecific.length > 0 ? platformSpecific : property.metrics.filter(m => m.platform === 'General' || !m.platform);
                    return source.reduce((acc, m) => acc + ((m[field] ?? 0) as number), 0);
                  };
                  return (
                    <div className="bg-[#0F172A] p-6 rounded-[32px] text-white shadow-xl relative overflow-hidden ring-4 ring-blue-500/20">
                      <div className="absolute top-0 right-0 p-4">
                        <TrendingUp size={16} className="text-blue-400" />
                      </div>
                      <p className="text-[10px] font-black text-blue-400 uppercase tracking-[0.2em] mb-4">Total Acumulado (Global)</p>
                      <div className="space-y-3">
                         <div className="flex justify-between text-xs font-bold italic">
                            <span className="text-white/60">Visualizaciones</span>
                            <span className="text-white">{getAggregated('views').toLocaleString()}</span>
                         </div>
                         <div className="flex justify-between text-xs font-bold italic">
                            <span className="text-white/60">Interacciones</span>
                            <span className="text-white">{getAggregated('interactions').toLocaleString()}</span>
                         </div>
                         <div className="flex justify-between text-xs font-bold italic">
                            <span className="text-white/60">Shares</span>
                            <span className="text-white">{getAggregated('shares').toLocaleString()}</span>
                         </div>
                         <div className="flex justify-between text-xs font-bold italic">
                            <span className="text-white/60">Clics</span>
                            <span className="text-white">{getAggregated('clicks').toLocaleString()}</span>
                         </div>
                         <div className="flex justify-between text-xs font-bold italic">
                            <span className="text-white/60">Leads Total</span>
                            <span className="text-blue-400">{getAggregated('leads')}</span>
                         </div>
                      </div>
                      <div className="mt-4 pt-4 border-t border-white/10 flex justify-center">
                         <span className="text-[8px] font-black uppercase tracking-widest text-white/40">Suma de plataformas</span>
                      </div>
                    </div>
                  );
                })()}
                {property.metrics.filter(m => selectedPlatform === 'General' || m.platform === selectedPlatform).length > 0 ? (
                  property.metrics
                    .filter(m => selectedPlatform === 'General' || m.platform === selectedPlatform)
                    .map(m => (
                    <div key={m.id} className="bg-white p-6 rounded-[32px] border border-[#E2E8F0] shadow-sm relative group overflow-hidden">
                      <div className="absolute top-0 right-0 p-4 flex items-center gap-2">
                         <button 
                           onClick={() => {
                             setEditingMetric(m);
                             setIsMetricModalOpen(true);
                           }}
                           className="text-blue-400 hover:text-blue-600 p-1 bg-white rounded-lg shadow-sm opacity-0 group-hover:opacity-100 transition-all border border-slate-100"
                           title="Editar Reporte"
                         >
                           <Edit2 size={12} />
                         </button>
                         <button 
                           onClick={() => handleDeleteMetric(m.id)}
                           className="text-red-400 hover:text-red-600 p-1 bg-white rounded-lg shadow-sm opacity-0 group-hover:opacity-100 transition-all border border-slate-100"
                           title="Eliminar Reporte"
                         >
                           <Trash2 size={12} />
                         </button>
                         <span className="text-[8px] font-black uppercase bg-[#F1F5F9] px-2 py-0.5 rounded text-[#64748B]">
                           {m.platform || 'General'}
                         </span>
                         {m.evidenceUrl && <ImageIcon size={14} className="text-[#2563EB]" />}
                      </div>
                      <p className="text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em] mb-4">{m.month}</p>
                      <div className="space-y-3">
                         <div className="flex justify-between text-xs font-bold italic">
                            <span className="text-[#64748B]">Visualizaciones</span>
                            <span className="text-[#0F172A]">{m.views?.toLocaleString() || 0}</span>
                         </div>
                         <div className="flex justify-between text-xs font-bold italic">
                            <span className="text-[#64748B]">{m.platform === 'Marketplace' ? 'Mensajes recibidos' : 'Interacciones'}</span>
                            <span className="text-[#0F172A]">{m.interactions.toLocaleString()}</span>
                         </div>
                         <div className="flex justify-between text-xs font-bold italic">
                            <span className="text-[#64748B]">Clics</span>
                            <span className="text-[#0F172A]">{m.clicks.toLocaleString()}</span>
                         </div>
                         <div className="flex justify-between text-xs font-bold italic">
                            <span className="text-[#64748B]">Compartidos</span>
                            <span className="text-[#0F172A]">{m.shares?.toLocaleString() || 0}</span>
                         </div>
                         <div className="flex justify-between text-xs font-bold italic">
                            <span className="text-[#64748B]">Guardados</span>
                            <span className="text-[#0F172A]">{m.saves.toLocaleString()}</span>
                         </div>
                         <div className="flex justify-between text-xs font-bold italic">
                            <span className="text-[#64748B]">Leads</span>
                            <span className="text-emerald-600">{m.leads}</span>
                         </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="col-span-full py-20 text-center flex flex-col items-center justify-center bg-[#F8FAFC] rounded-[40px] border-2 border-dashed border-[#E2E8F0] text-[#94A3B8]">
                    <TrendingUp size={48} className="mb-4 opacity-20" />
                    <p className="font-bold uppercase italic text-sm">Sin datos para {selectedPlatform}</p>
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {activeSubTab === 'historial' && (
            <motion.div 
              key="hist"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
              className="space-y-8"
            >
              <div className="bg-white p-6 rounded-[32px] border border-slate-200">
                <button 
                  onClick={() => setIsMktActionsExpanded(!isMktActionsExpanded)}
                  className="w-full flex items-center justify-between text-left font-black text-[#0F172A] uppercase italic tracking-tight cursor-pointer focus:outline-none"
                >
                  <div className="flex items-center gap-2">
                    <ClipboardCheck size={20} className="text-blue-600" />
                    <span>Acciones de MKT (Checklist)</span>
                  </div>
                  <div className="text-slate-400 hover:text-[#0F172A] transition-all p-1 rounded-xl hover:bg-slate-50">
                    {isMktActionsExpanded ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
                  </div>
                </button>
                
                <AnimatePresence initial={false}>
                  {isMktActionsExpanded && (
                    <motion.div 
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2, ease: "easeInOut" }}
                      className="overflow-hidden"
                    >
                      <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-2 lg:grid-cols-3 gap-4">
                        {[
                          { key: 'colocarCartel', label: 'Colocar Cartel' },
                          { key: 'produccionFotos', label: 'Producción de Fotos' },
                          { key: 'publicarPortales', label: 'Publicar en Portales' },
                          { key: 'marketplace', label: 'Marketplace' },
                          { key: 'pautaPublicitaria', label: 'Pauta Publicitaria' },
                          { key: 'reporteMensual1', label: 'Reporte Mensual 1' },
                          { key: 'reporteMensual2', label: 'Reporte Mensual 2' },
                          { key: 'reporteMensual3', label: 'Reporte Mensual 3' },
                        ].map(({ key, label }) => {
                          const mktChecklist = property.marketingChecklist || {} as any;
                          const isChecked = !!mktChecklist[key];
                          
                          let presentationDate = '';
                          if (key === 'reporteMensual1') presentationDate = mktChecklist.featReporte1Date;
                          if (key === 'reporteMensual2') presentationDate = mktChecklist.featReporte2Date;
                          if (key === 'reporteMensual3') presentationDate = mktChecklist.featReporte3Date;

                          return (
                              <div 
                                key={key} 
                                onClick={() => toggleMarketingChecklist(key as any)}
                                className={`p-4 rounded-2xl border-2 transition-all cursor-pointer flex items-center justify-between group ${isChecked ? 'bg-blue-50 border-blue-500' : 'bg-slate-50 border-transparent hover:border-blue-200 hover:bg-blue-50/30'}`}
                              >
                                <div>
                                  <span className={`text-xs font-black uppercase tracking-widest ${isChecked ? 'text-blue-700' : 'text-slate-500 group-hover:text-slate-700'}`}>{label}</span>
                                  {isChecked && presentationDate && (
                                    <p className="text-[9px] font-bold text-blue-500 uppercase mt-1 tracking-wider">Presentación: {presentationDate}</p>
                                  )}
                                </div>
                                <div className={`w-6 h-6 rounded-lg flex items-center justify-center transition-all ${isChecked ? 'bg-blue-600 text-white shadow-md' : 'bg-white border-2 border-slate-200 text-transparent'}`}>
                                  <Check size={14} className="stroke-[3]" />
                                </div>
                              </div>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <h4 className="flex items-center gap-2 font-black text-[#0F172A] uppercase italic tracking-tight pt-4">
                <MessageSquare size={20} className="text-blue-600" />
                Historial Operativo (Observaciones)
              </h4>

              <div className="bg-slate-50 p-6 rounded-[32px] border border-slate-100 flex items-center justify-between">
                <div>
                  <h5 className="text-xs font-black text-slate-900 uppercase italic tracking-widest">Acciones Rápidas</h5>
                  <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mt-1">Registra eventos operativos clave</p>
                </div>
                <div className="flex gap-2">
                  <button 
                    onClick={() => {
                      setPendingAction({ text: 'Cerrado', type: 'action' });
                      setIsClientSelectionModalOpen(true);
                    }} 
                    className="px-5 py-2.5 bg-emerald-100 border border-emerald-200 text-emerald-800 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-emerald-600 hover:text-white transition-all shadow-sm cursor-pointer flex items-center gap-1.5"
                  >
                    <Star size={14} /> Registrar Cierre
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-3 items-center">
                <button 
                  onClick={() => handleAddActionLog('Visita coordinada')} 
                  className="px-5 py-2.5 bg-blue-50 border border-blue-100 text-blue-700 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-blue-600 hover:text-white transition-all shadow-sm cursor-pointer"
                >
                  Visita Coordinada
                </button>
                <button 
                  onClick={() => handleAddActionLog('Visita realizada')} 
                  className="px-5 py-2.5 bg-emerald-50 border border-emerald-100 text-emerald-700 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-emerald-600 hover:text-white transition-all shadow-sm cursor-pointer"
                >
                  Visita Realizada
                </button>
                <button 
                  onClick={() => handleAddActionLog('Toma de conocimiento')} 
                  className="px-5 py-2.5 bg-indigo-50 border border-indigo-100 text-indigo-700 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-indigo-600 hover:text-white transition-all shadow-sm cursor-pointer"
                >
                  Toma de Conocimiento
                </button>
                <button 
                  onClick={() => handleAddActionLog('Consulta de portal')} 
                  className="px-5 py-2.5 bg-pink-50 border border-pink-100 text-pink-700 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-pink-600 hover:text-white transition-all shadow-sm cursor-pointer"
                >
                  Consulta de Portal
                </button>
                <button 
                  onClick={() => handleAddActionLog('Consulta de oficina')} 
                  className="px-5 py-2.5 bg-slate-50 border border-slate-200 text-slate-700 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-slate-600 hover:text-white transition-all shadow-sm cursor-pointer"
                >
                  Consulta de Oficina
                </button>
                <button 
                  onClick={() => handleAddActionLog('Consulta por cartel')} 
                  className="px-5 py-2.5 bg-orange-50 border border-orange-100 text-orange-700 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-orange-600 hover:text-white transition-all shadow-sm cursor-pointer"
                >
                  Consulta por Cartel
                </button>
                <button 
                  onClick={() => handleAddActionLog('Consulta redes sociales')} 
                  className="px-5 py-2.5 bg-sky-50 border border-sky-100 text-sky-700 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-sky-600 hover:text-white transition-all shadow-sm cursor-pointer"
                >
                  Consulta Redes Sociales
                </button>
                <button 
                  onClick={() => handleAddActionLog('Oferta presentada')} 
                  className="px-5 py-2.5 bg-amber-50 border border-amber-100 text-amber-700 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-amber-600 hover:text-white transition-all shadow-sm cursor-pointer"
                >
                  Oferta Presentada
                </button>
                <button 
                  onClick={() => handleAddActionLog('Oferta rechazada')} 
                  className="px-5 py-2.5 bg-red-50 border border-red-100 text-red-700 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-red-600 hover:text-white transition-all shadow-sm cursor-pointer"
                >
                  Oferta Rechazada
                </button>
                <button 
                  onClick={() => handleAddActionLog('Reserva tomada')} 
                  className="px-5 py-2.5 bg-purple-50 border border-purple-100 text-purple-700 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-purple-600 hover:text-white transition-all shadow-sm cursor-pointer"
                >
                  Reserva Tomada
                </button>
                <button 
                  onClick={() => handleAddActionLog('Reserva rechazada')} 
                  className="px-5 py-2.5 bg-rose-50 border border-rose-100 text-rose-700 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-rose-600 hover:text-white transition-all shadow-sm cursor-pointer"
                >
                  Reserva Rechazada
                </button>

                {!isPriceAdjustOpen ? (
                  <button 
                    onClick={() => {
                      setIsPriceAdjustOpen(true);
                      setAdjustPriceValue('');
                    }} 
                    className="px-5 py-2.5 bg-teal-50 border border-teal-100 text-teal-700 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-teal-600 hover:text-white transition-all shadow-sm cursor-pointer"
                  >
                    Ajuste de Precio
                  </button>
                ) : (
                  <div className="flex items-center gap-2 bg-teal-50 border border-teal-200 p-1.5 rounded-xl animate-fade-in-down">
                    <input 
                      type="text"
                      placeholder="Nuevo precio (ej. U$S 125.000)..."
                      value={adjustPriceValue}
                      onChange={(e) => setAdjustPriceValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          if (adjustPriceValue.trim()) {
                            handleAddActionLog(`Ajuste de precio: ${adjustPriceValue.trim()}`);
                            setIsPriceAdjustOpen(false);
                          }
                        } else if (e.key === 'Escape') {
                          setIsPriceAdjustOpen(false);
                        }
                      }}
                      className="px-3 py-1 bg-white border border-teal-200 rounded-lg text-xs font-bold text-teal-900 placeholder:text-teal-400 outline-none w-52 focus:border-teal-400 focus:ring-1 focus:ring-teal-400"
                      autoFocus
                    />
                    <button 
                      onClick={() => {
                        if (adjustPriceValue.trim()) {
                          handleAddActionLog(`Ajuste de precio: ${adjustPriceValue.trim()}`);
                          setIsPriceAdjustOpen(false);
                        }
                      }}
                      className="px-3 py-1 bg-teal-600 text-white font-black text-[9px] uppercase tracking-wider rounded-lg hover:bg-teal-700 transition-all cursor-pointer"
                    >
                      Confirmar
                    </button>
                    <button 
                      onClick={() => setIsPriceAdjustOpen(false)}
                      className="px-2 py-1 text-teal-700 font-bold text-xs hover:bg-teal-100 transition-all rounded-lg cursor-pointer"
                    >
                      X
                    </button>
                  </div>
                )}

                <button 
                  onClick={() => {
                    if (!selectedContactIdForLog) {
                      toast.error('Debes seleccionar un cliente para registrar el cierre');
                      return;
                    }
                    const contact = contacts.find(c => c.id === selectedContactIdForLog);
                    const log: PropertyLog = {
                      id: Math.random().toString(36).substr(2, 9),
                      text: 'Cerrado',
                      timestamp: new Date().toISOString(),
                      user: 'Admin',
                      type: 'action',
                      contactId: contact?.id,
                      contactName: contact?.name
                    };
                    onUpdate({
                      ...property,
                      status: 'Vendido',
                      logs: [log, ...property.logs]
                    });
                    setSelectedContactIdForLog('');
                  }} 
                  className="px-5 py-2.5 bg-emerald-100 border border-emerald-200 text-emerald-800 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-emerald-600 hover:text-white transition-all shadow-sm cursor-pointer flex items-center gap-1.5"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                  Cerrado
                </button>
              </div>

              <form onSubmit={handleAddLog} className="flex gap-4 pt-4 border-t border-slate-100">
                <input 
                  value={newLog}
                  onChange={(e) => setNewLog(e.target.value)}
                  placeholder="Escribir una nueva nota de gestión..."
                  className="flex-1 bg-[#F8FAFC] border-2 border-[#F1F5F9] rounded-[24px] px-6 py-4 text-sm font-medium outline-none focus:border-blue-200 focus:bg-white transition-all shadow-inner"
                />
                <button className="bg-[#0F172A] text-white px-8 rounded-[24px] font-black uppercase tracking-widest text-xs hover:bg-blue-600 transition-all flex items-center gap-2">
                  <Plus size={18} />
                  Guardar Nota
                </button>
              </form>

              <div className="space-y-4">
                {property.logs.map(log => (
                  <div key={log.id} className={`p-6 rounded-[32px] border transition-all flex gap-6 ${log.type === 'action' ? 'bg-amber-50 border-amber-100 hover:border-amber-200' : 'bg-white border-[#F1F5F9] hover:border-blue-100 group'}`}>
                    {log.type === 'action' ? (
                      <div className="flex flex-col items-center flex-shrink-0">
                        <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center font-black">
                          <Activity size={20} />
                        </div>
                        <div className="flex-1 w-px bg-amber-100 my-2" />
                      </div>
                    ) : (
                      <div className="flex flex-col items-center flex-shrink-0">
                        <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center font-black">
                          {log.user[0]}
                        </div>
                        <div className="flex-1 w-px bg-slate-100 my-2" />
                      </div>
                    )}
                    <div className="flex-1">
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-3">
                           <span className={`text-sm font-black ${log.type === 'action' ? 'text-amber-800' : 'text-[#0F172A]'}`}>{log.user}</span>
                           {log.contactName && (
                             <span className="flex items-center gap-1 bg-white px-2 py-0.5 rounded-full text-[9px] font-black text-blue-600 uppercase tracking-widest border border-blue-100">
                               <Users size={10} /> {log.contactName}
                             </span>
                           )}
                           <span className={`text-[10px] font-bold uppercase ${log.type === 'action' ? 'text-amber-600/70' : 'text-[#94A3B8]'}`}>
                             {new Date(log.timestamp).toLocaleDateString()} · {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                           </span>
                        </div>
                      </div>
                      <p className={`text-sm font-medium leading-relaxed ${log.type === 'action' ? 'text-amber-800/80 font-black tracking-wide uppercase' : 'text-[#475569] italic'}`}>
                        {log.type === 'comment' ? `"${log.text}"` : log.text}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {activeSubTab === 'campaña' && (
            <motion.div 
              key="campana"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
              className="space-y-6"
            >
              <div className="flex items-center justify-between">
                <h4 className="flex items-center gap-2 font-black text-[#0F172A] uppercase italic tracking-tight">
                  <FileText size={20} className="text-purple-600" />
                  Contenidos Vinculados
                </h4>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {allContents.filter(c => c.propertyId === property.id).length === 0 ? (
                  <div className="md:col-span-2 py-10 flex flex-col items-center justify-center text-[#94A3B8] bg-[#F8FAFC] border-2 border-dashed border-[#F1F5F9] rounded-[32px]">
                    <FileText size={48} className="mb-4 opacity-20" />
                    <p className="font-bold">No hay contendos asociados a esta propiedad.</p>
                    <p className="text-xs mt-2">Ve al calendario y vincula piezas de contenido a esta propiedad.</p>
                  </div>
                ) : (
                  allContents.filter(c => c.propertyId === property.id).map(content => (
                    <div key={content.id} className="bg-white p-5 rounded-[24px] border-2 border-[#E2E8F0] shadow-sm flex flex-col justify-between">
                       <div>
                         <div className="flex items-center justify-between mb-2">
                           <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                             content.format === 'Reel' ? 'bg-purple-100 text-purple-700' :
                             content.format === 'Carrusel' ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-700'
                           }`}>
                             {content.format}
                           </span>
                           <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                             content.status === 'Aprobado' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                           }`}>
                             {content.status}
                           </span>
                         </div>
                         <h5 className="font-bold text-[#0F172A] mb-2 leading-tight">{content.title}</h5>
                       </div>
                       
                       <div className="flex flex-col gap-1 mt-4 border-t border-slate-100 pt-4">
                         {content.publishDate && (
                           <div className="text-[10px] font-bold text-[#64748B] flex items-center gap-1">
                             <Calendar size={12} />
                             Publicado: {content.publishDate}
                           </div>
                         )}
                         <div className="text-[10px] font-bold text-[#64748B] flex items-center gap-1 mt-1">
                            <Activity size={12} />
                            Rendimiento: {content.metrics ? `${content.metrics.views || 0} vistas, ${content.metrics.likes || 0} likes` : 'Analíticas pendientes'}
                         </div>
                       </div>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
    <AnimatePresence>
        {isMetricModalOpen && (
          <motion.div key="metric" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} className="fixed inset-0 z-[140] flex items-center justify-center p-0 md:p-6 bg-[#0F172A]/90 backdrop-blur-xl">
            <motion.div 
              initial={{ y: "100%", opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: "100%", opacity: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="bg-white md:rounded-[40px] shadow-2xl w-full h-full md:h-auto md:max-h-[90vh] md:max-w-lg overflow-hidden p-6 md:p-10 flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-8 sticky top-0 bg-white z-10 pb-4 border-b border-slate-50 md:border-none">
                <div>
                  <h3 className="text-2xl font-black text-[#0F172A] italic uppercase tracking-tighter">Cargar Métricas</h3>
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">Gestión de Rendimiento de Mercado</p>
                </div>
                <button onClick={() => {
                  setIsMetricModalOpen(false);
                  setEditingMetric(null);
                }} className="p-3 bg-slate-100 text-[#64748B] rounded-2xl">
                  <XIcon className="w-6 h-6" />
                </button>
              </div>

              <MetricModalContent 
                initialData={editingMetric || undefined}
                onSave={(metric) => {
                  onUpdate({
                    ...property,
                    metrics: editingMetric 
                      ? property.metrics.map(m => m.id === metric.id ? metric : m)
                      : [metric, ...property.metrics]
                  });
                  setIsMetricModalOpen(false);
                  setEditingMetric(null);
                }}
                onCancel={() => {
                  setIsMetricModalOpen(false);
                  setEditingMetric(null);
                }}
              />
            </motion.div>
          </motion.div>
        )}
        
        {isDocModalOpen && (
          <motion.div key="doc" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} className="fixed inset-0 z-[140] flex items-center justify-center p-0 md:p-6 bg-[#0F172A]/90 backdrop-blur-xl" onClick={() => setIsDocModalOpen(false)}>
            <motion.div 
              initial={{ y: "100%", opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: "100%", opacity: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="bg-white md:rounded-[40px] shadow-2xl w-full h-full md:h-auto md:max-h-[90vh] md:max-w-md overflow-hidden p-6 md:p-10 flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-8">
                <div>
                  <h3 className="text-2xl font-black text-[#0F172A] italic uppercase tracking-tighter">Vincular Documento</h3>
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">Expediente Digital Inmobiliario</p>
                </div>
                <button 
                  onClick={() => setIsDocModalOpen(false)}
                  className="p-3 bg-slate-100 text-[#64748B] rounded-2xl"
                >
                  <XIcon size={24} />
                </button>
              </div>
              <form onSubmit={handleSubmitDoc} className="space-y-6 flex-1 overflow-y-auto custom-scrollbar px-1">
                <div className="space-y-3">
                  <label className="block text-[10px] font-black text-[#64748B] uppercase tracking-widest">Nombre del Documento</label>
                  <input 
                    type="text" 
                    required
                    value={newDocName}
                    onChange={(e) => setNewDocName(e.target.value)}
                    placeholder="Ej: Escritura de Compraventa"
                    className="w-full bg-[#F8FAFC] border-2 border-[#F1F5F9] rounded-2xl px-5 py-4 font-bold text-sm outline-none focus:border-blue-200 transition-all"
                  />
                </div>
                <div className="space-y-3">
                  <label className="block text-[10px] font-black text-[#64748B] uppercase tracking-widest">Enlace Remoto (Drive/Cloud)</label>
                  <input 
                    type="url" 
                    required
                    value={newDocUrl}
                    onChange={(e) => setNewDocUrl(e.target.value)}
                    placeholder="https://drive.google.com/..."
                    className="w-full bg-[#F8FAFC] border-2 border-[#F1F5F9] rounded-2xl px-5 py-4 font-bold text-sm outline-none focus:border-blue-200 transition-all"
                  />
                </div>
                <button type="submit" className="w-full py-5 bg-[#0F172A] text-white rounded-[24px] font-black uppercase tracking-widest text-[10px] hover:bg-blue-600 transition-all shadow-xl shadow-slate-200 mt-4 active:scale-95">
                  Anexar al Legajo
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}

        {isEditModalOpen && (
          <motion.div key="edit" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} className="fixed inset-0 z-[140] flex items-center justify-center p-0 md:p-6 bg-[#0F172A]/90 backdrop-blur-xl" onClick={() => setIsEditModalOpen(false)}>
            <motion.div 
              initial={{ y: "100%", opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: "100%", opacity: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="bg-white md:rounded-[40px] shadow-2xl w-full h-full md:h-auto md:max-h-[90vh] md:max-w-xl overflow-hidden p-6 md:p-10 flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-8">
                <div>
                  <h3 className="text-2xl font-black text-[#0F172A] italic uppercase tracking-tighter">Editar Propiedad</h3>
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">Actualizar Información del Activo</p>
                </div>
                <button 
                  onClick={() => setIsEditModalOpen(false)}
                  className="p-3 bg-slate-100 text-[#64748B] rounded-2xl"
                >
                  <XIcon size={24} />
                </button>
              </div>
              <form onSubmit={(e) => {
                  e.preventDefault();
                  if (editLocalModel) {
                    onUpdate(editLocalModel);
                  }
                  setIsEditModalOpen(false);
              }} className="space-y-6 flex-1 overflow-y-auto px-1 custom-scrollbar">
                
                <div>
                  <label className="text-[10px] font-bold text-[#64748B] uppercase mb-1 block">Nombre de la Propiedad</label>
                  <input 
                    type="text"
                    value={editLocalModel?.name || ''}
                    onChange={(e) => setEditLocalModel(prev => prev ? { ...prev, name: e.target.value } : null)}
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-4 py-3 text-sm outline-none focus:border-[#2563EB]"
                  />
                </div>

                <div>
                  <label className="text-[10px] font-bold text-[#64748B] uppercase mb-1 block">Categoría</label>
                  <select
                    value={editLocalModel?.category || 'Tipo B'}
                    onChange={(e) => setEditLocalModel(prev => prev ? { ...prev, category: e.target.value as any } : null)}
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-4 py-3 text-sm outline-none focus:border-[#2563EB]"
                  >
                    <option value="Tipo A+">Tipo A+</option>
                    <option value="Tipo A">Tipo A</option>
                    <option value="Tipo B">Tipo B</option>
                    <option value="Tipo C">Tipo C</option>
                  </select>
                </div>

                <div>
                  <label className="text-[10px] font-bold text-[#64748B] uppercase mb-1 block">Estado</label>
                  <select
                    value={editLocalModel?.status || 'Prelisting'}
                    onChange={(e) => setEditLocalModel(prev => prev ? { ...prev, status: e.target.value as any } : null)}
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-4 py-3 text-sm outline-none focus:border-[#2563EB]"
                  >
                    <option value="Por Ingresar">Por Ingresar</option>
                    <option value="Prelisting">Prelisting</option>
                    <option value="Producido">Producido</option>
                    <option value="Reservado">Reservado</option>
                    <option value="Vendido">Vendido</option>
                    <option value="Fuera de comercialización">Fuera de comercialización</option>
                  </select>
                </div>
                
                <div className="flex gap-4 mt-6">
                  <button type="submit" className="flex-1 py-5 bg-[#0F172A] text-white rounded-[24px] font-black uppercase tracking-widest text-[10px] hover:bg-blue-600 transition-all shadow-xl shadow-slate-200 active:scale-95">
                    Guardar Cambios
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}

        {documentingChecklist && (
          <motion.div key="doc-checklist-modal" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[140] flex items-center justify-center p-0 md:p-6 bg-[#0F172A]/90 backdrop-blur-xl" onClick={() => setDocumentingChecklist(null)}>
            <motion.div 
              initial={{ y: "100%", opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: "100%", opacity: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="bg-white md:rounded-[40px] shadow-2xl w-full h-full md:h-auto md:max-h-[90vh] md:max-w-md overflow-hidden p-6 md:p-10 flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-8">
                <div>
                  <h3 className="text-2xl font-black text-[#0F172A] italic uppercase tracking-tighter">Vincular Entregable</h3>
                  <p className="text-[10px] font-bold text-blue-600 uppercase tracking-widest mt-1 italic">{documentingChecklist}</p>
                </div>
                <button 
                  onClick={() => setDocumentingChecklist(null)}
                  className="p-3 bg-slate-100 text-[#64748B] rounded-2xl"
                >
                  <XIcon size={24} />
                </button>
              </div>
              <form onSubmit={(e) => {
                  e.preventDefault();
                  
                  const isCompleted = docLinkState.trim().length > 0;
                  
                  onUpdate({
                    ...property,
                    checklist: {
                       ...property.checklist,
                       [documentingChecklist as keyof Property['checklist']]: isCompleted
                    },
                    checklistLinks: {
                       ...(property.checklistLinks || {}),
                       [documentingChecklist]: docLinkState
                    }
                  });
                  setDocumentingChecklist(null);
              }} className="space-y-6 flex-1 overflow-y-auto px-1 custom-scrollbar">
                <div className="space-y-3">
                  <label className="block text-[10px] font-black text-[#64748B] uppercase tracking-widest">Enlace del Contenido</label>
                  <input
                    type="url"
                    value={docLinkState}
                    onChange={(e) => setDocLinkState(e.target.value)}
                    placeholder="https://..."
                    className="w-full bg-[#F8FAFC] border-2 border-[#F1F5F9] rounded-2xl px-5 py-4 font-bold text-sm outline-none focus:border-blue-200 transition-all"
                  />
                  <p className="text-[10px] text-slate-400 font-bold mt-2">Al colocar el enlace, la pieza se marcará automáticamente como producida.</p>
                </div>
                <div className="flex gap-4 mt-6">
                  <button type="submit" className="flex-1 py-5 bg-[#0F172A] text-white rounded-[24px] font-black uppercase tracking-widest text-[10px] hover:bg-blue-600 transition-all shadow-xl shadow-slate-200 active:scale-95">
                    Guardar Link
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>

    <AnimatePresence>
      {isAddContentModalOpen && (
        <motion.div 
          key="add-content-modal"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[160] flex items-center justify-center p-4 bg-[#0F172A]/60 backdrop-blur-md"
          onClick={() => setIsAddContentModalOpen(false)}
        >
          <motion.div 
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <h4 className="text-xl font-bold text-[#0F172A] mb-6">Agregar Nuevo Contenido</h4>
            
            <div className="space-y-4 mb-8">
              <div>
                <label className="text-[10px] font-bold text-[#64748B] uppercase mb-1 block">Título del Contenido</label>
                <input 
                  autoFocus
                  type="text"
                  value={newContentData.title}
                  onChange={(e) => setNewContentData({ ...newContentData, title: e.target.value })}
                  placeholder="Ej: Tour Propiedad X"
                  className="w-full bg-white border border-slate-300 rounded-xl px-4 py-3 text-sm font-bold text-[#0F172A] placeholder:text-slate-400 outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100 shadow-xs"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-[#64748B] uppercase mb-1 block">Formato</label>
                <div className="grid grid-cols-2 gap-2">
                  {(['Reel', 'Carrusel', 'Foto', 'YouTube', 'Historia', 'Catálogo WhatsApp', 'Video Horizontal'] as const).map((fmt) => (
                    <button
                      key={fmt}
                      onClick={() => setNewContentData({ ...newContentData, format: fmt })}
                      className={`py-2 rounded-lg text-[10px] font-bold transition-all border ${
                        newContentData.format === fmt 
                          ? 'bg-purple-600 text-white border-purple-600' 
                          : 'bg-white text-[#64748B] border-[#E2E8F0] hover:border-purple-600'
                      }`}
                    >
                      {fmt}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex gap-3">
              <button 
                onClick={() => setIsAddContentModalOpen(false)}
                className="flex-1 py-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-bold text-[#0F172A] hover:bg-[#F1F5F9] transition-all"
              >
                Cancelar
              </button>
              <button 
                onClick={handleAddContent}
                disabled={!newContentData.title}
                className="flex-1 py-3 bg-purple-600 rounded-xl text-sm font-bold text-white hover:bg-purple-700 transition-all shadow-lg shadow-purple-200 disabled:opacity-50 disabled:shadow-none"
              >
                Crear
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>

    <AnimatePresence>
      {isClientSelectionModalOpen && (
        <div className="fixed inset-0 z-[300] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm" onClick={() => {
          setIsClientSelectionModalOpen(false);
          setPendingAction(null);
        }}>
          <motion.div 
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className="bg-white rounded-[40px] p-10 max-w-2xl w-full shadow-2xl"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-8">
              <div>
                <h3 className="text-2xl font-black text-slate-900 uppercase italic tracking-tighter">Asociar Cliente</h3>
                <p className="text-xs text-slate-400 font-bold uppercase tracking-widest mt-2">¿Con qué cliente se realizó la acción: <span className="text-blue-600 italic">"{pendingAction?.text}"</span>?</p>
              </div>
              <button onClick={() => {
                setIsClientSelectionModalOpen(false);
                setPendingAction(null);
              }} className="p-3 bg-slate-50 text-slate-400 hover:text-slate-600 rounded-2xl transition-all">
                <X size={20} />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 max-h-[400px] overflow-y-auto pr-2 custom-scrollbar">
              {contacts.filter(c => c.property === property.name || !c.property).length > 0 ? (
                contacts.filter(c => c.property === property.name || !c.property).map(c => (
                  <button 
                    key={c.id}
                    onClick={() => confirmActionWithClient(c.id)}
                    className="flex items-center justify-between p-5 rounded-3xl border-2 border-slate-100 hover:border-blue-600 hover:bg-blue-50 transition-all text-left group"
                  >
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center">
                        {c.avatar ? <img src={c.avatar} className="w-full h-full object-cover rounded-xl" /> : <Users className="text-slate-300" size={18} />}
                      </div>
                      <div>
                        <p className="font-bold text-slate-900 text-sm">{c.name}</p>
                        <p className="text-[9px] font-black text-blue-500 uppercase tracking-widest">{c.clientType || 'Lead'}</p>
                      </div>
                    </div>
                    <ChevronRight className="text-slate-300 group-hover:text-blue-600 transition-colors" size={16} />
                  </button>
                ))
              ) : (
                <div className="text-center py-10">
                  <p className="text-slate-400 font-bold uppercase tracking-widest text-xs italic">No hay clientes asociados</p>
                </div>
              )}
            </div>

            <div className="mt-8 pt-8 border-t border-slate-100 flex justify-end">
              <button 
                onClick={() => {
                  setIsClientSelectionModalOpen(false);
                  setPendingAction(null);
                }}
                className="px-8 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest hover:text-slate-600 transition-all"
              >
                Cancelar Registro
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>

    {isReportModalOpen && (
      <div className="fixed inset-0 z-[300] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm" onClick={() => setIsReportModalOpen(false)}>
        <motion.div 
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          className="bg-white rounded-[40px] p-8 max-w-lg w-full shadow-2xl"
          onClick={e => e.stopPropagation()}
        >
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="text-xl font-black text-[#0F172A] italic uppercase tracking-tighter">Generar Reporte de Venta</h3>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">Métricas de Dashboard de Venta por Canal</p>
            </div>
            <button onClick={() => setIsReportModalOpen(false)} className="p-2.5 bg-slate-100 rounded-2xl text-slate-500 hover:bg-slate-200 transition-all"><XIcon size={20} /></button>
          </div>

          <div className="space-y-6">
            {/* Reporte Mensual Box */}
            <div className="p-6 bg-slate-50 border-2 border-slate-200 rounded-3xl space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center font-bold shrink-0">
                  <Calendar size={20} />
                </div>
                <div>
                  <h4 className="font-black text-[#0F172A] uppercase italic text-sm">1. Reporte Mensual</h4>
                  <p className="text-[10px] text-slate-500 font-bold">Muestra los números del mes seleccionado por canal.</p>
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-[10px] font-black text-[#64748B] uppercase tracking-widest">Seleccionar Mes del Trimestre</label>
                <select 
                  value={selectedReportMonth || (property.metrics[0]?.month || '')}
                  onChange={(e) => setSelectedReportMonth(e.target.value)}
                  className="w-full bg-white border-2 border-slate-200 rounded-2xl px-4 py-3 font-bold text-[#0F172A] outline-none text-xs cursor-pointer"
                >
                  {Array.from(new Set(property.metrics.map(m => m.month))).map(m => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                  {property.metrics.length === 0 && <option value="">Sin meses registrados</option>}
                </select>
              </div>

              <button 
                onClick={() => {
                  const m = selectedReportMonth || property.metrics[0]?.month;
                  if (m) handleExportMonthlyPDF(m);
                  else toast.error('No hay métricas registradas en este mes');
                }}
                disabled={property.metrics.length === 0}
                className="w-full py-3.5 bg-blue-600 text-white rounded-2xl font-black text-[10px] uppercase tracking-widest hover:bg-blue-700 transition-all shadow-md shadow-blue-200 disabled:opacity-50 cursor-pointer"
              >
                Descargar Reporte Mensual (PDF)
              </button>
            </div>

            {/* Reporte General Box */}
            <div className="p-6 bg-slate-900 text-white rounded-3xl space-y-4 shadow-xl">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-white/10 text-blue-400 flex items-center justify-center font-bold shrink-0">
                  <TrendingUp size={20} />
                </div>
                <div>
                  <h4 className="font-black text-white uppercase italic text-sm">2. Reporte General</h4>
                  <p className="text-[10px] text-slate-400 font-bold">Muestra cada mes y el total acumulado generado por canal.</p>
                </div>
              </div>

              <button 
                onClick={handleExportGeneralPDF}
                className="w-full py-3.5 bg-white text-[#0F172A] rounded-2xl font-black text-[10px] uppercase tracking-widest hover:bg-slate-100 transition-all shadow-md cursor-pointer"
              >
                Descargar Reporte General (PDF)
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    )}

    {isCalendarModalOpen && (
      <ScheduleShootingModal 
        property={property} 
        onClose={() => setIsCalendarModalOpen(false)} 
        currentUser={currentUser}
      />
    )}
  </div>
);
};

const MetricModalContent: React.FC<{
  onSave: (metric: PropertyMetric) => void;
  initialData?: PropertyMetric;
  onCancel?: () => void;
}> = ({ onSave, initialData, onCancel }) => {
  // Use YYYY-MM format initially for input type="month"
  const defaultMonth = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
  
  // Format initial database month string ('mayo de 2026') back to YYYY-MM if editing
  const getInitialEditMonth = () => {
    if (!initialData?.month) return defaultMonth;
    const parts = initialData.month.split(' de ');
    if (parts.length === 2) {
      const m = parts[0].toLowerCase();
      const yStr = parts[1];
      const monthNames = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
      const mIndex = monthNames.indexOf(m);
      if (mIndex !== -1) {
        return `${yStr}-${String(mIndex + 1).padStart(2, '0')}`;
      }
    }
    return defaultMonth;
  };

  const [month, setMonth] = useState(getInitialEditMonth());
  const [interactions, setInteractions] = useState(initialData?.interactions || 0);
  const [clicks, setClicks] = useState(initialData?.clicks || 0);
  const [saves, setSaves] = useState(initialData?.saves || 0);
  const [leads, setLeads] = useState(initialData?.leads || 0);
  const [views, setViews] = useState(initialData?.views || 0);
  const [shares, setShares] = useState(initialData?.shares || 0);
  const [platform, setPlatform] = useState<Platform>(initialData?.platform || 'General');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!month) return;
    const [yearStr, monthStr] = month.split('-');
    const dateObj = new Date(parseInt(yearStr), parseInt(monthStr) - 1, 1);
    const monthFormatted = dateObj.toLocaleString('es-ES', { month: 'long', year: 'numeric' });
    
    onSave({
      id: initialData?.id || Math.random().toString(36).substr(2, 9),
      month: monthFormatted,
      interactions,
      clicks,
      saves,
      leads,
      views,
      shares,
      platform
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-8 flex-1 overflow-y-auto px-1 custom-scrollbar">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
        <div className="space-y-3">
          <label className="block text-[10px] font-black text-[#64748B] uppercase tracking-widest">Periodo de Auditoría</label>
          <input 
            type="month" 
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            onClick={(e) => (e.target as any).showPicker?.()}
            className="w-full bg-[#F8FAFC] border-2 border-[#F1F5F9] rounded-2xl px-5 py-4 font-black text-[#0F172A] outline-none focus:border-blue-500 focus:bg-white cursor-pointer" 
          />
        </div>
        <div className="space-y-3">
          <label className="block text-[10px] font-black text-[#64748B] uppercase tracking-widest">Plataforma Objetivo</label>
          <select 
            value={platform}
            onChange={(e) => setPlatform(e.target.value as Platform)}
            className="w-full bg-[#F8FAFC] border-2 border-[#F1F5F9] rounded-2xl px-5 py-4 font-black text-[#0F172A] outline-none appearance-none focus:border-blue-500 focus:bg-white cursor-pointer"
          >
            <option value="General" className="bg-white text-[#0F172A]">General (Omnicanal)</option>
            <option value="TikTok" className="bg-white text-[#0F172A]">TikTok</option>
            <option value="Instagram" className="bg-white text-[#0F172A]">Instagram</option>
            <option value="Marketplace" className="bg-white text-[#0F172A]">Marketplace</option>
            <option value="Anuncios" className="bg-white text-[#0F172A]">Anuncios</option>
            <option value="Facebook" className="bg-white text-[#0F172A]">Facebook</option>
          </select>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-6">
        {[
          { label: platform === 'Marketplace' ? 'Mensajes recibidos' : 'Interacciones', val: interactions, set: setInteractions, icon: <Activity size={12} /> },
          { label: 'Visualizaciones', val: views, set: setViews, icon: <Activity size={12} /> },
          { label: 'Clics en Enlace', val: clicks, set: setClicks, icon: <ExternalLink size={12} /> },
          { label: 'Guardados', val: saves, set: setSaves, icon: <Clock size={12} /> },
          { label: 'Veces Compartidas', val: shares, set: setShares, icon: <ExternalLink size={12} /> },
          { label: 'Prospectos (Leads)', val: leads, set: setLeads, icon: <Users size={12} /> }
        ].map(m => (
          <div key={m.label} className="space-y-3">
            <label className="text-[10px] font-black text-[#64748B] uppercase tracking-widest flex items-center gap-2">
              {m.icon} {m.label}
            </label>
            <input 
              type="number" 
              value={m.val}
              onChange={(e) => m.set(Number(e.target.value))}
              className="w-full bg-[#F8FAFC] border-2 border-[#F1F5F9] rounded-2xl px-5 py-4 font-black italic text-lg text-[#0F172A] outline-none focus:border-blue-500 focus:bg-white" 
            />
          </div>
        ))}
      </div>
      <div className="space-y-3">
         <label className="block text-[10px] font-black text-[#64748B] uppercase tracking-widest">Evidencia de Gestión</label>
         <div className="w-full h-32 bg-slate-50 border-2 border-dashed border-slate-200 rounded-[32px] flex flex-col items-center justify-center gap-2 text-slate-400 cursor-pointer hover:bg-slate-100 transition-all group">
            <ImageIcon size={32} strokeWidth={1.5} className="group-hover:scale-110 transition-transform" />
            <span className="text-[10px] font-black uppercase tracking-widest italic">Captura de Pantalla / PDF</span>
         </div>
      </div>
      <button className="w-full py-5 bg-[#0F172A] text-white rounded-[24px] font-black uppercase tracking-widest text-[10px] hover:bg-blue-600 transition-all shadow-xl shadow-slate-200 mt-4 active:scale-95">
        Consolidar Métricas
      </button>
    </form>
  );
};

const X: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
    <path d="M18 6 6 18"/><path d="m6 6 12 12"/>
  </svg>
);
