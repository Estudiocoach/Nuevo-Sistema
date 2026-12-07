import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { loadPdfLibs } from '../lib/loadPdfLibs';
import { addLogoToPDF } from '../lib/pdfUtils';
import { 
  DollarSign, 
  TrendingUp, 
  Users, 
  FileText, 
  CheckCircle, 
  AlertCircle, 
  Calendar, 
  Plus, 
  ChevronRight,
  PieChart,
  Table as TableIcon,
  Settings,
  ArrowUpRight,
  ArrowDownRight,
  CreditCard,
  Briefcase,
  X,
  Edit,
  Trash,
  Download,
  Trash2
} from 'lucide-react';
import { 
  Client, 
  User, 
  FinancialService, 
  ClientAgreement, 
  TeamOutput, 
  TeamPayout,
  Quarter,
  PaymentStatus,
  Campaign,
  ElementValue
} from '../types';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart as RechartsPieChart,
  Pie,
  Cell
} from 'recharts';

interface FinanceModuleProps {
  clients: Client[];
  users: User[];
  services: FinancialService[];
  agreements: ClientAgreement[];
  outputs: TeamOutput[];
  payouts: TeamPayout[];
  elementValues: ElementValue[];
  campaigns: Campaign[];
  activeQuarter: Quarter;
  selectedClientId: string;
  onAddService: (service: Partial<FinancialService>) => Promise<void>;
  onUpdateService: (service: FinancialService) => Promise<void>;
  onDeleteService: (id: string) => Promise<void>;
  onAddElementValue: (element: Partial<ElementValue>) => Promise<void>;
  onAddAgreement: (agreement: Partial<ClientAgreement>) => Promise<void>;
  onUpdateAgreement: (agreement: ClientAgreement) => Promise<void>;
  onUpdateOutput: (output: TeamOutput) => Promise<void>;
  onUpdateElement: (element: ElementValue) => Promise<void>;
  onDeleteElement: (id: string) => Promise<void>;
  onApprovePayout: (payout: TeamPayout) => Promise<void>;
  onTabChange?: (tab: string) => void;
}

const FinanceModule: React.FC<FinanceModuleProps> = ({
  clients,
  users,
  services,
  agreements,
  outputs,
  payouts,
  elementValues,
  campaigns,
  activeQuarter,
  selectedClientId,
  onAddService,
  onUpdateService,
  onDeleteService,
  onAddElementValue,
  onAddAgreement,
  onUpdateAgreement,
  onUpdateOutput,
  onUpdateElement,
  onDeleteElement,
  onApprovePayout,
  onTabChange
}) => {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'billing' | 'payouts' | 'services'>('dashboard');

  const handleTabChange = (tab: 'dashboard' | 'billing' | 'payouts' | 'services') => {
    setActiveTab(tab);
    if (onTabChange) onTabChange(tab);
  };
  const [isAddingAgreement, setIsAddingAgreement] = useState(false);
  const [creationType, setCreationType] = useState<'none' | 'service' | 'element'>('none');
  const [selectedPayoutId, setSelectedPayoutId] = useState<string | null>(null);
  const [modalClientId, setModalClientId] = useState<string>('all');
  const [localBonusAmount, setLocalBonusAmount] = useState<number>(0);
  const [modalExtraServices, setModalExtraServices] = useState<{ serviceId: string, quantity: number }[]>([]);
  const [modalMobilityAmount, setModalMobilityAmount] = useState<number>(0);

  const [selectedAgreementId, setSelectedAgreementId] = useState<string | null>(null);
  const [localAgreement, setLocalAgreement] = useState<ClientAgreement | null>(null);
  const [editingOutputId, setEditingOutputId] = useState<string | null>(null);
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [editingServiceData, setEditingServiceData] = useState<FinancialService | null>(null);
  const [editingValue, setEditingValue] = useState<string>('');
  const [newElement, setNewElement] = useState<Partial<ElementValue>>({ name: '', value: 0 });
  const [newServiceData, setNewServiceData] = useState<Partial<FinancialService>>({
    name: '',
      cost: 0,
    price: 0,
    projections: { Q1: 0, Q2: 0, Q3: 0, Q4: 0 }
  });
  const [newAgreement, setNewAgreement] = useState<Partial<ClientAgreement>>({
    clientId: '',
    serviceId: '',
    isSigned: false,
    quarter: activeQuarter,
    monthlyFees: {},
    paymentStatus: {}
  });

  const quarterMonths: Record<Quarter, string[]> = {
    Q1: ["Enero", "Febrero", "Marzo"],
    Q2: ["Abril", "Mayo", "Junio"],
    Q3: ["Julio", "Agosto", "Septiembre"],
    Q4: ["Octubre", "Noviembre", "Diciembre"]
  };

  const months = quarterMonths[activeQuarter];

  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    const d = new Date();
    const allMonths = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
    const currentMonthName = allMonths[d.getMonth()];
    return months.includes(currentMonthName) ? currentMonthName : months[0];
  });

  // Ensure selectedMonth is valid when quarter changes
  React.useEffect(() => {
    if (!months.includes(selectedMonth)) {
      setSelectedMonth(months[0]);
    }
  }, [activeQuarter, months, selectedMonth]);

  // Sync localBonusAmount with extra services and mobility
  useEffect(() => {
    const servicesTotal = modalExtraServices.reduce((acc, curr) => {
      const service = services.find(s => s.id === curr.serviceId);
      return acc + (service?.cost || service?.basePrice || 0) * curr.quantity;
    }, 0);
    setLocalBonusAmount(servicesTotal + modalMobilityAmount);
  }, [modalExtraServices, modalMobilityAmount, services]);

  // Synchronize modal state with existing payout data
  useEffect(() => {
    if (selectedPayoutId) {
      const existingPayout = payouts.find(p => 
        p.memberId === selectedPayoutId && 
        p.month.toLowerCase().includes(selectedMonth.toLowerCase())
      );
      if (existingPayout) {
        setModalExtraServices(existingPayout.extraServices || []);
        setModalMobilityAmount(existingPayout.mobilityAmount || 0);
      } else {
        setModalExtraServices([]);
        setModalMobilityAmount(0);
      }
    }
  }, [selectedPayoutId, selectedMonth, payouts]);
  
  const generatePDF = async (payout: TeamPayout, userName: string, detailedOutputs: any[], groupedByClient: any[]) => {
    try {
      console.log('Generating PDF for:', userName);
      const { jsPDF, autoTable } = await loadPdfLibs();
      const doc = new jsPDF();
      
      if (typeof (doc as any).autoTable !== 'function' && typeof autoTable !== 'function') {
        console.error('autoTable is not available');
        return;
      }
      
      await addLogoToPDF(doc, 20, 15, 20, 20);

      // Header
      doc.setFontSize(22);
      doc.setTextColor(15, 23, 42); // slate-900
      doc.text("ESTUDIO COACH", 45, 30);
      
      doc.setFontSize(10);
      doc.setTextColor(100, 116, 139); // slate-500
      doc.text("Detalle de Liquidación de Producción", 45, 38);
      
      // Info Grid
      doc.setFontSize(10);
      doc.setTextColor(15, 23, 42);
      doc.text(`Miembro: ${userName}`, 20, 50);
      doc.text(`Periodo: ${selectedMonth}`, 20, 56);
      doc.text(`Fecha Emisión: ${new Date().toLocaleDateString()}`, 140, 50);
      
      let currentY = 70;
  
      // Production Table
      doc.setFontSize(12);
      doc.text("PRODUCCIÓN MENSUAL", 20, currentY);
      currentY += 5;
  
      const tableData = detailedOutputs
        .filter(p => p.originalOutput?.status === 'Pagado')
        .map(p => [
          p.clientName,
          p.title,
          p.calendarPiece?.format || 'Varios',
          `$${p.payment.toLocaleString()}`
        ]);
  
      autoTable(doc, {
        startY: currentY,
        head: [['Cuenta', 'Contenido', 'Formato', 'Monto']],
        body: tableData,
        theme: 'grid',
        headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 8 },
        bodyStyles: { fontSize: 8 },
        margin: { left: 20, right: 20 }
      });
  
      currentY = (doc as any).lastAutoTable?.finalY + 15 || currentY + 20;
  
      // Extras Table (if any)
      const activeExtras = (payout.extraServices || []).map(e => {
          const s = services.find(srv => srv.id === e.serviceId);
          return [s?.name || 'Servicio', e.quantity, `$${((s?.cost || s?.basePrice || 0) * e.quantity).toLocaleString()}`];
      });
      if ((payout.mobilityAmount || 0) > 0) {
          activeExtras.push(['Movilidad / Viáticos', '1', `$${(payout.mobilityAmount || 0).toLocaleString()}`]);
      }
  
      // Fallback for legacy bonus amounts without breakdown
      if (activeExtras.length === 0 && payout.bonusAmount > 0) {
        activeExtras.push(['Otros Conceptos / Bonus', '1', `$${payout.bonusAmount.toLocaleString()}`]);
      }
  
      if (activeExtras.length > 0) {
          doc.setFontSize(12);
          doc.text("SERVICIOS EXTRAS Y OTROS", 20, currentY);
          currentY += 5;
  
          autoTable(doc, {
              startY: currentY,
              head: [['Servicio', 'Cantidad', 'Monto']],
              body: activeExtras,
              theme: 'grid',
              headStyles: { fillColor: [59, 130, 246], textColor: 255, fontSize: 8 },
              bodyStyles: { fontSize: 8 },
              margin: { left: 20, right: 20 }
          });
          currentY = (doc as any).lastAutoTable?.finalY + 15 || currentY + 20;
      }
  
      // Totals
      const piecesTotal = detailedOutputs
        .filter(p => p.originalOutput?.status === 'Pagado')
        .reduce((acc, p) => acc + (p.originalOutput?.finalTeamPayment || 0), 0);
      
      doc.setFontSize(14);
      doc.setTextColor(15, 23, 42);
      doc.text(`Subtotal Producción: $${piecesTotal.toLocaleString()}`, 110, currentY);
      currentY += 8;
      doc.text(`Total Otros Servicios: $${(payout.bonusAmount || 0).toLocaleString()}`, 110, currentY);
      currentY += 12;
      
      doc.setFontSize(18);
      doc.setTextColor(37, 99, 235); // blue-600
      doc.text(`TOTAL A LIQUIDAR: $${(piecesTotal + (payout.bonusAmount || 0)).toLocaleString()}`, 110, currentY);
  
      // Footer
      doc.setFontSize(8);
      doc.setTextColor(148, 163, 184); // slate-400
      doc.text("Esta es una comanda de validación de producción mensual.", 20, 280);
      doc.text("Estudio Coach - Administración", 20, 285);
  
      doc.save(`Liquidacion_${userName.replace(' ', '_')}_${selectedMonth}.pdf`);
    } catch (err) {
      console.error('Error generating PDF:', err);
    }
  };

  // --- Calculations ---

  const teamProduction = useMemo(() => {
    // Filter users - Show all team members (except clients) in the payroll view
    const targetUsers = users.filter(u => u.role !== 'client');

    return targetUsers.map(user => {
      // pieces from outputs (legacy or manually added)
      const outputPieces = outputs.filter(o => {
        const matchesUser = o.memberId === user.id;
        const matchesClient = selectedClientId === 'all' || o.clientId === selectedClientId;
        const matchesMonth = o.month === selectedMonth;
        return matchesUser && matchesClient && matchesMonth;
      });
      
      // pieces from calendar based on content assignment
      const calendarPieces = (campaigns || [])
        .filter(camp => selectedClientId === 'all' || camp.clientId === selectedClientId)
        .flatMap(camp => 
          (camp?.sprints || []).flatMap(s => 
            (s?.weeks || []).flatMap(w => 
              (w?.contents || []).filter(c => {
                // Direct assignment
                if (c.memberId === user.id) return true;
                
                // Account assignment fallback (if no direct member assigned)
                if (!c.memberId) {
                  const client = clients.find(cl => cl.id === camp.clientId);
                  const isAssignedToClient = client?.assignedUsers?.includes(user.id);
                  if (isAssignedToClient) {
                    // Logic: "Si dice que es editor, tiene asignado determinado contenido"
                    if (user.role === 'editor' && ['Reel', 'YouTube', 'TikTok'].includes(c.format)) return true;
                    if (user.role === 'designer' && ['Carrusel', 'Foto'].includes(c.format)) return true;
                    if (user.role === 'filmmaker' && ['Reel', 'YouTube'].includes(c.format)) return true;
                  }
                }
                return false;
              })
              .filter(c => {
                // Strict status filter: only show content in allowed payable statuses
                const allowedLiquidationStatuses = ['Aprobado', 'Revisar', 'Review', 'Publicado', 'Modificando', 'Hecho'];
                if (!allowedLiquidationStatuses.includes(c.status)) return false;

                // EXCLUSION: If it was paid in a DIFFERENT month, hide it
                const existingPaidOutput = outputs.find(o => o.contentId === c.id && o.status === 'Pagado');
                if (existingPaidOutput && existingPaidOutput.month !== selectedMonth) return false;
                return true;
              })
            )
          )
        );

      // Merge unique IDs (prefer outputs if they exist)
      const allUniqueContentIds = new Set([
        ...outputPieces.map(o => o.contentId).filter(Boolean),
        ...calendarPieces.map(p => p.id)
      ]);

      const mergedProduction = Array.from(allUniqueContentIds).map(contentId => {
        const output = outputPieces.find(o => o.contentId === contentId);
        const calendar = calendarPieces.find(c => c.id === contentId);
        
        // Status mapping to 'Pagado'
        const isActuallyDone = output?.status === 'Pagado';

        return {
          id: contentId as string,
          status: isActuallyDone ? 'Pagado' : 'Pendiente',
          payment: output?.finalTeamPayment || 0
        };
      });

      const globalMonthlyTotal = outputs
        .filter(o => o.memberId === user.id && o.month === selectedMonth && o.status === 'Pagado')
        .reduce((acc, o) => acc + (o.finalTeamPayment || 0), 0);

      const userDone = mergedProduction.filter(p => p.status === 'Pagado');
      
      const payout = payouts.find(p => p.memberId === user.id && p.month.toLowerCase().includes(selectedMonth.toLowerCase()));

      // The expected amount is the sum of paid pieces + the bonus/extra services from the saved payout
      const piecesTotal = userDone.reduce((acc, p) => acc + p.payment, 0);

      const extraServicesTotal = (payout?.extraServices || []).reduce((acc, es) => {
        const service = services.find(s => s.id === es.serviceId);
        return acc + (service?.cost || service?.basePrice || 0) * es.quantity;
      }, 0);

      const totalAmount = piecesTotal + extraServicesTotal + (payout?.mobilityAmount || 0) + (payout?.bonusAmount || 0);

      return {
        user,
        count: userDone.length,
        total: mergedProduction.length,
        calculatedTotal: totalAmount,
        payout: payout || {
          id: `payout-${user.id}-${selectedMonth}`,
          memberId: user.id,
          month: selectedMonth,
          baseSalary: piecesTotal,
          totalDeliverables: userDone.length,
          finalAmount: totalAmount,
          isApproved: false,
          bonusAmount: 0
        }
      };
    });
  }, [users, outputs, payouts, campaigns, selectedMonth, activeQuarter]);

  const financialSummary = useMemo(() => {
    // Current Monthly View
    const monthlyIncome = agreements.reduce((acc, agg) => {
      const baseFee = agg.monthlyFees[selectedMonth] || 0;
      const discountAmount = agg.discount ? (baseFee * agg.discount / 100) : 0;
      return acc + (baseFee - discountAmount);
    }, 0);

    const monthlyCollected = agreements.reduce((acc, agg) => {
      if (agg.paymentStatus[selectedMonth] === 'Pagado') {
        const baseFee = agg.monthlyFees[selectedMonth] || 0;
        const discountAmount = agg.discount ? (baseFee * agg.discount / 100) : 0;
        return acc + (baseFee - discountAmount);
      }
      return acc;
    }, 0);

    const monthlyPending = agreements.reduce((acc, agg) => {
      if (agg.paymentStatus[selectedMonth] !== 'Pagado') {
        const baseFee = agg.monthlyFees[selectedMonth] || 0;
        const discountAmount = agg.discount ? (baseFee * agg.discount / 100) : 0;
        return acc + (baseFee - discountAmount);
      }
      return acc;
    }, 0);

    const teamCosts = teamProduction.reduce((acc, tp) => {
      // Use existing finalAmount, fallback to calculatedTotal, ensure it's not NaN
      return acc + (tp.payout?.finalAmount || tp.calculatedTotal || 0);
    }, 0);

    // Quarterly View (Sum of all months)
    const quarterlyIncome = agreements.reduce((acc, agg) => {
      let aggTotal = 0;
      months.forEach(m => {
        const baseFee = agg.monthlyFees[m] || 0;
        const discountAmount = agg.discount ? (baseFee * agg.discount / 100) : 0;
        aggTotal += (baseFee - discountAmount);
      });
      return acc + aggTotal;
    }, 0);

    const quarterlyCosts = payouts.reduce((acc, p) => {
      // Check if payout month is in current quarter months
      if (months.some(m => p.month.toLowerCase().includes(m.toLowerCase()))) {
        return acc + (p.finalAmount || 0);
      }
      return acc;
    }, 0);

    const margin = monthlyIncome - teamCosts;
    const marginPercentage = monthlyIncome > 0 ? (margin / monthlyIncome) * 100 : (teamCosts > 0 ? -100 : 0);

    const qMargin = quarterlyIncome - quarterlyCosts;
    const qMarginPercentage = quarterlyIncome > 0 ? (qMargin / quarterlyIncome) * 100 : (quarterlyCosts > 0 ? -100 : 0);
    
    const qROI = quarterlyCosts > 0 ? (qMargin / quarterlyCosts) * 100 : 0;
    const qRAS = quarterlyCosts > 0 ? (quarterlyIncome / quarterlyCosts) : 0;

    const allMonths = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
    const annualIncome = agreements.reduce((acc, agg) => {
      let aggTotal = 0;
      allMonths.forEach(m => {
        const baseFee = agg.monthlyFees[m] || 0;
        const discountAmount = agg.discount ? (baseFee * agg.discount / 100) : 0;
        aggTotal += (baseFee - discountAmount);
      });
      return acc + aggTotal;
    }, 0);

    const annualCosts = payouts.reduce((acc, p) => acc + (p.finalAmount || 0), 0);
    const annualMargin = annualIncome - annualCosts;
    
    const annualROI = annualCosts > 0 ? (annualMargin / annualCosts) * 100 : 0;
    const annualRAS = annualCosts > 0 ? (annualIncome / annualCosts) : 0;

    // Profitability per Client (Selected Month)
    const clientProfitability = clients.map(client => {
      const income = agreements
        .filter(a => a.clientId === client.id)
        .reduce((acc, a) => {
          const baseFee = a.monthlyFees[selectedMonth] || 0;
          const discountAmount = a.discount ? (baseFee * a.discount / 100) : 0;
          return acc + (baseFee - discountAmount);
        }, 0);
      
      const clientOutputs = outputs.filter(o => o.clientId === client.id && o.status === 'Pagado' && o.month === selectedMonth);
      
      const realCost = clientOutputs.reduce((acc, o) => {
        return acc + (o.finalTeamPayment || 0);
      }, 0);

      return {
        client,
        income,
        cost: realCost,
        profit: income - realCost,
        margin: income > 0 ? ((income - realCost) / income) * 100 : 0
      };
    });

    const costDistributionMap: Record<string, number> = {};
    outputs.forEach(o => {
      if (months.includes(o.month || '') && o.status === 'Pagado') {
        const user = users.find(u => u.id === o.memberId);
        const role = user?.role || 'otros';
        let area = 'Otros';
        if (role === 'editor' || role === 'filmmaker') area = 'Contenido';
        else if (role === 'designer') area = 'Diseño';
        else if (role === 'planner') area = 'Estrategia';
        
        costDistributionMap[area] = (costDistributionMap[area] || 0) + (o.finalTeamPayment || 0);
      }
    });
    
    const costDistributionColors: Record<string, string> = {
      'Contenido': '#2563EB',
      'Diseño': '#7C3AED',
      'Estrategia': '#F59E0B',
      'Otros': '#10B981'
    };

    const costDistribution = Object.entries(costDistributionMap).map(([name, value]) => ({
      name,
      value,
      color: costDistributionColors[name] || '#10B981'
    })).filter(c => c.value > 0);

    return { 
      monthlyIncome, monthlyCollected, monthlyPending, teamCosts, margin, marginPercentage, 
      quarterlyIncome, quarterlyCosts, qMargin, qMarginPercentage,
      qROI, qRAS, annualIncome, annualCosts, annualROI, annualRAS,
      clientProfitability, costDistribution
    };
  }, [agreements, teamProduction, selectedMonth, clients, outputs, months, users]);

  return (
    <div className="space-y-8 pb-20">
      {/* Header & Month Selector */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h2 className="text-3xl font-black text-[#0F172A] tracking-tight">Administración & Contable</h2>
          <p className="text-slate-500 font-medium mt-1">Gestión de ingresos, egresos y producción del equipo.</p>
        </div>

        <div className="flex items-center gap-2 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-sm">
          {['dashboard', 'billing', 'payouts'].map((tab) => (
            <button
              key={tab}
              onClick={() => handleTabChange(tab as any)}
              className={`px-4 py-2 rounded-xl text-[11px] font-black uppercase tracking-widest transition-all ${
                activeTab === tab 
                  ? 'bg-[#0F172A] text-white shadow-lg' 
                  : 'text-slate-400 hover:text-slate-600'
              }`}
            >
              {tab === 'dashboard' && 'Dashboard'}
              {tab === 'billing' && 'Cobranza'}
              {tab === 'payouts' && 'Liquidaciones'}
            </button>
          ))}
        </div>
      </div>

      {/* Month Filter for specific views */}
      {(activeTab === 'dashboard' || activeTab === 'billing' || activeTab === 'payouts') && (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3 overflow-x-auto pb-2 md:pb-0 no-scrollbar">
            {months.map(m => (
              <button
                key={m}
                onClick={() => setSelectedMonth(m)}
                className={`shrink-0 px-4 py-2 rounded-full text-[10px] font-bold uppercase tracking-wider border transition-all ${
                  selectedMonth === m 
                    ? 'bg-blue-600 text-white border-blue-600' 
                    : 'bg-white text-slate-500 border-slate-200 hover:border-blue-300'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-4">
            {activeTab === 'payouts' && (
              <div className="bg-blue-50 px-5 py-2.5 rounded-2xl border border-blue-100">
                <p className="text-[8px] font-black text-blue-600/50 uppercase tracking-[0.2em] leading-none mb-1">Total a Liquidar {selectedMonth}</p>
                <p className="text-sm font-black text-blue-600 italic tracking-tighter">${financialSummary.teamCosts.toLocaleString()}</p>
              </div>
            )}
          </div>
        </div>
      )}

      <AnimatePresence mode="wait">
        {activeTab === 'dashboard' && (
          <motion.div
            key="dashboard"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="space-y-8"
          >
            {/* Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-white p-8 rounded-[40px] border border-slate-100 shadow-sm relative overflow-hidden group">
                <div className="absolute top-0 right-0 w-32 h-32 bg-blue-50 rounded-full -mr-16 -mt-16 transition-transform group-hover:scale-110" />
                <div className="relative z-10">
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-4">Ingresos Mensuales</p>
                  <h3 className="text-4xl font-black text-[#0F172A] tracking-tighter italic">
                    ${financialSummary.monthlyIncome.toLocaleString()}
                  </h3>
                  <p className="text-[10px] font-bold text-blue-600 mt-2 uppercase tracking-wide">Facturación Bruta</p>
                </div>
              </div>

              <div className="bg-white p-8 rounded-[40px] border border-slate-100 shadow-sm relative overflow-hidden group">
                <div className="absolute top-0 right-0 w-32 h-32 bg-amber-50 rounded-full -mr-16 -mt-16 transition-transform group-hover:scale-110" />
                <div className="relative z-10">
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-4">Costo Equipo Mens.</p>
                  <h3 className="text-4xl font-black text-orange-600 tracking-tighter italic">
                    ${financialSummary.teamCosts.toLocaleString()}
                  </h3>
                  <p className="text-[10px] font-bold text-orange-400 mt-2 uppercase tracking-wide">Producción Total</p>
                </div>
              </div>

              <div className="bg-[#0F172A] p-8 rounded-[40px] shadow-2xl relative overflow-hidden group">
                <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 rounded-full -mr-16 -mt-16 transition-transform group-hover:scale-110" />
                <div className="relative z-10 text-white">
                  <p className="text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] mb-4">% Rentabilidad Mens.</p>
                  <h3 className="text-4xl font-black tracking-tighter italic">
                    {isNaN(financialSummary.marginPercentage) ? '0.0' : financialSummary.marginPercentage.toFixed(1)}%
                  </h3>
                  <p className="text-[10px] font-bold text-blue-400 mt-2 uppercase tracking-wide">Eficiencia Operativa</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="bg-white rounded-[48px] border border-slate-100 shadow-sm p-10 overflow-hidden">
                <div className="flex items-center justify-between mb-8">
                  <div>
                    <h4 className="text-xl font-black text-[#0F172A] tracking-tight italic">Rentabilidad por Cliente</h4>
                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">Comparativa de ingresos vs egresos (Mensual)</p>
                  </div>
                </div>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={financialSummary.clientProfitability.map((cp) => ({
                      name: cp.client.name,
                      ingresos: cp.income,
                      costos: cp.cost
                    }))}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                      <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fontWeight: 700, fill: '#64748B' }} />
                      <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fontWeight: 700, fill: '#64748B' }} />
                      <Tooltip cursor={{ fill: '#F8FAFC' }} contentStyle={{ borderRadius: '24px', border: 'none', boxShadow: '0 20px 25px -5px rgb(0 0 0 / 0.1)' }} />
                      <Bar dataKey="ingresos" fill="#2563EB" radius={[8, 8, 0, 0]} />
                      <Bar dataKey="costos" fill="#F59E0B" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white rounded-[48px] border border-slate-100 shadow-sm p-10">
                <div className="flex items-center justify-between mb-8">
                  <div>
                    <h4 className="text-xl font-black text-[#0F172A] tracking-tight italic">Distribución de Costos</h4>
                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">Porcentaje de inversión por área (Mensual)</p>
                  </div>
                </div>
                <div className="h-64 flex items-center">
                  <ResponsiveContainer width="100%" height="100%">
                    <RechartsPieChart>
                      <Pie
                        data={financialSummary.costDistribution.length > 0 ? financialSummary.costDistribution : [{ name: 'Sin datos', value: 1, color: '#E2E8F0' }]}
                        innerRadius={60}
                        outerRadius={80}
                        paddingAngle={5}
                        dataKey="value"
                      >
                        {(financialSummary.costDistribution.length > 0 ? financialSummary.costDistribution : [{ name: 'Sin datos', value: 1, color: '#E2E8F0' }]).map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(value) => `$${Number(value || 0).toLocaleString()}`} />
                    </RechartsPieChart>
                  </ResponsiveContainer>
                  <div className="space-y-3">
                    {financialSummary.costDistribution.map(item => (
                      <div key={item.name} className="flex items-center gap-3">
                        <div className="w-2 h-2 rounded-full" style={{ backgroundColor: item.color }} />
                        <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">{item.name}</span>
                        <span className="text-sm font-black text-[#0F172A] ml-2 tracking-tighter">${item.value.toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Financial Services Section in Dashboard */}
            <div className="bg-white rounded-[48px] border border-slate-100 shadow-sm overflow-hidden mt-8">
              <div className="p-10 border-b border-slate-50 flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div>
                  <h3 className="text-3xl font-black text-[#0F172A] tracking-tighter italic">Servicios y Acuerdos</h3>
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">Configuración de servicios base y acuerdos comerciales con clientes</p>
                </div>
                <div className="flex items-center gap-3">
                  <button 
                    onClick={() => setIsAddingAgreement(!isAddingAgreement)}
                    className={`${isAddingAgreement ? 'bg-[#0F172A]' : 'bg-emerald-600'} text-white px-6 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest flex items-center gap-2 shadow-xl shadow-emerald-100 hover:scale-105 transition-all`}
                  >
                    <Plus size={16} />
                    Asignar Acuerdo
                  </button>
                  <button 
                    onClick={() => onAddService({ name: 'Nuevo Servicio', cost: 0, price: 0, projections: { Q1: 0, Q2: 0, Q3: 0, Q4: 0 } })}
                    className="bg-blue-600 text-white px-6 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest flex items-center gap-2 shadow-xl shadow-blue-100 hover:scale-105 transition-all"
                  >
                    <Briefcase size={16} />
                    Nuevo Servicio Base
                  </button>
                </div>
              </div>

              <AnimatePresence>
                {isAddingAgreement && (
                  <motion.div 
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden border-b border-slate-50"
                  >
                    <div className="p-10 bg-slate-50/50 grid grid-cols-1 md:grid-cols-4 gap-6">
                      <div className="space-y-2">
                        <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Cliente</label>
                        <select 
                          value={newAgreement.clientId}
                          onChange={(e) => setNewAgreement({...newAgreement, clientId: e.target.value})}
                          className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-bold focus:outline-none focus:border-blue-500"
                        >
                          <option value="">Seleccionar...</option>
                          {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </select>
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Servicio Base</label>
                        <select 
                          value={newAgreement.serviceId}
                          onChange={(e) => {
                            setNewAgreement({...newAgreement, serviceId: e.target.value, monthlyFees: {}});
                          }}
                          className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-bold focus:outline-none focus:border-blue-500"
                        >
                          <option value="">Seleccionar...</option>
                          {services.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                        </select>
                      </div>
                      <div className="flex items-end md:col-span-2">
                        <button 
                          onClick={() => {
                            if (!newAgreement.clientId || !newAgreement.serviceId) return;
                            onAddAgreement(newAgreement);
                            setIsAddingAgreement(false);
                            setNewAgreement({
                              clientId: '',
                              serviceId: '',
                              isSigned: false,
                              quarter: activeQuarter,
                              monthlyFees: {},
                              paymentStatus: {}
                            });
                          }}
                          className="w-full bg-emerald-600 text-white py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-emerald-700 transition-colors shadow-lg shadow-emerald-100"
                        >
                          Crear Acuerdo Comercial
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
              
              <div className="p-10 border-b border-slate-50">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {services.map(service => (
                    <div key={service.id} className="bg-slate-50 p-8 rounded-[40px] border border-slate-100 shadow-sm relative overflow-hidden group hover:border-blue-100 transition-all hover:bg-white hover:shadow-xl">
                      {editingServiceId === service.id && editingServiceData ? (
                        <div className="space-y-4">
                          <div>
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Nombre del Servicio</label>
                            <input 
                              type="text"
                              value={editingServiceData.name}
                              onChange={(e) => setEditingServiceData({...editingServiceData, name: e.target.value})}
                              className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 mt-1 text-sm font-bold focus:outline-none focus:border-blue-500"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Costo para el Equipo ($)</label>
                            <input 
                              type="number"
                              value={editingServiceData.cost || ''}
                              onChange={(e) => setEditingServiceData({...editingServiceData, cost: Number(e.target.value)})}
                              className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 mt-1 text-sm font-bold focus:outline-none focus:border-blue-500"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Precio al Cliente ($)</label>
                            <input 
                              type="number"
                              value={editingServiceData.price || ''}
                              onChange={(e) => setEditingServiceData({...editingServiceData, price: Number(e.target.value)})}
                              className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 mt-1 text-sm font-bold focus:outline-none focus:border-blue-500"
                            />
                          </div>
                          <div className="flex items-center gap-2 pt-2">
                            <button 
                              onClick={() => {
                                onUpdateService(editingServiceData);
                                setEditingServiceId(null);
                                setEditingServiceData(null);
                              }}
                              className="flex-1 bg-blue-600 text-white py-2 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-blue-700 transition-all"
                            >
                              Guardar
                            </button>
                            <button 
                              onClick={() => {
                                setEditingServiceId(null);
                                setEditingServiceData(null);
                              }}
                              className="flex-1 bg-slate-200 text-slate-600 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-slate-300 transition-all"
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center justify-between mb-8">
                            <div className="w-12 h-12 rounded-2xl bg-slate-900 text-white flex items-center justify-center relative z-10">
                              <Briefcase size={20} />
                            </div>
                            <div className="text-right flex items-center gap-4 relative z-10">
                              <div>
                                <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest">Costo</p>
                                <p className="text-xl font-black text-orange-600">${(service.cost || service.basePrice || 0).toLocaleString()}</p>
                              </div>
                              <div>
                                <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest">Precio</p>
                                <p className="text-xl font-black text-[#0F172A]">${(service.price || service.basePrice || 0).toLocaleString()}</p>
                              </div>
                              {service.price && service.cost && (
                                <div className="text-right">
                                  <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest">Margen</p>
                                  <p className="text-xl font-black text-emerald-600">% {(((service.price - service.cost) / service.price) * 100).toFixed(0)}</p>
                                </div>
                              )}
                            </div>
                          </div>

                          <h4 className="text-lg font-black text-[#0F172A] mb-6 relative z-10">{service.name}</h4>

                          <div className="absolute top-6 right-6 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-2 bg-white/80 backdrop-blur p-2 rounded-xl border border-slate-100 shadow-sm z-20">
                            <button 
                              onClick={() => {
                                setEditingServiceId(service.id);
                                setEditingServiceData(service);
                              }}
                              className="w-8 h-8 flex items-center justify-center rounded-lg bg-slate-50 text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-all"
                            >
                              <Edit size={14} />
                            </button>
                            <button 
                              onClick={() => {
                                if (window.confirm('¿Estás seguro de eliminar este servicio?')) {
                                  onDeleteService(service.id);
                                }
                              }}
                              className="w-8 h-8 flex items-center justify-center rounded-lg bg-slate-50 text-slate-400 hover:text-red-600 hover:bg-red-50 transition-all"
                            >
                              <Trash size={14} />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Tarifario at the bottom of Dashboard */}
            <div className="bg-white rounded-[48px] border border-slate-100 shadow-sm overflow-hidden">
              <div className="p-10 border-b border-slate-50 flex items-center justify-between">
                <div>
                  <h3 className="text-3xl font-black text-[#0F172A] tracking-tighter italic">Tarifario de Elementos</h3>
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">Precios pactados por cada pieza producida (Vigencia Trimestral)</p>
                </div>
                <button 
                  onClick={() => setCreationType('element')}
                  className="bg-blue-600 text-white px-8 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest flex items-center gap-2 shadow-xl shadow-blue-100 hover:scale-105 transition-all"
                >
                  <Plus size={16} />
                  Nuevo Elemento
                </button>
              </div>
              
              <div className="p-10">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {elementValues.map(ev => (
                    <div key={ev.id} className="p-8 bg-slate-50 border border-slate-100 rounded-[32px] group hover:border-blue-100 transition-all hover:bg-white hover:shadow-xl hover:shadow-slate-100">
                      <div className="flex items-center justify-between mb-4">
                        <span className="text-[9px] font-black text-slate-400 uppercase tracking-[0.2em]">{ev.category}</span>
                        <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button 
                            onClick={() => {
                              const newVal = prompt(`Nuevo valor para ${ev.name}:`, ev.value.toString());
                              if (newVal) onUpdateElement({...ev, value: parseFloat(newVal)});
                            }}
                            className="text-slate-300 hover:text-blue-600 transition-colors"
                          >
                            <Edit size={14} />
                          </button>
                          <button 
                            onClick={() => onDeleteElement(ev.id)}
                            className="text-slate-300 hover:text-rose-600 transition-colors"
                          >
                            <Trash size={14} />
                          </button>
                        </div>
                      </div>
                      <h5 className="text-lg font-black text-[#0F172A] italic tracking-tighter mb-1">{ev.name}</h5>
                      <p className="text-2xl font-black text-blue-600 tracking-tighter">${ev.value.toLocaleString()}</p>
                      <div className="mt-4 pt-4 border-t border-slate-200/50">
                        <p className="text-[10px] font-bold text-slate-400 italic">Actualizado: {ev.isActive ? 'Periodo Vigente' : 'Revisión Pendiente'}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Proyecciones Financieras Section */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mt-8">
              <div className="bg-[#0F172A] p-10 rounded-[48px] shadow-2xl relative overflow-hidden group">
                <div className="absolute top-0 right-0 w-48 h-48 bg-blue-500/10 rounded-full -mr-24 -mt-24 transition-transform group-hover:scale-110" />
                <div className="relative z-10">
                  <div className="flex items-center justify-between mb-8">
                    <div>
                      <h4 className="text-xl font-black text-white tracking-tight italic">Proyección Trimestral (Q)</h4>
                      <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">Retorno de Inversión y Eficiencia Gasto Publicitario</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-8 mt-4">
                    <div>
                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-2">ROI Proyectado Q</p>
                      <h3 className="text-4xl font-black text-emerald-400 tracking-tighter italic">
                        {isNaN(financialSummary.qROI) ? '0.0' : financialSummary.qROI.toFixed(1)}%
                      </h3>
                    </div>
                    <div>
                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-2">RAS Proyectado Q</p>
                      <h3 className="text-4xl font-black text-blue-400 tracking-tighter italic">
                        {isNaN(financialSummary.qRAS) ? '0.0' : financialSummary.qRAS.toFixed(1)}x
                      </h3>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-white p-10 rounded-[48px] border border-slate-100 shadow-sm relative overflow-hidden group">
                <div className="absolute top-0 left-0 w-48 h-48 bg-emerald-50 rounded-full -ml-24 -mt-24 transition-transform group-hover:scale-110" />
                <div className="relative z-10">
                  <div className="flex items-center justify-between mb-8">
                    <div>
                      <h4 className="text-xl font-black text-[#0F172A] tracking-tight italic">Proyección Anual</h4>
                      <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">Estimación de rentabilidad y retorno al cierre del año</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-8 mt-4">
                    <div>
                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-2">ROI Anual</p>
                      <h3 className="text-4xl font-black text-emerald-600 tracking-tighter italic">
                        {isNaN(financialSummary.annualROI) ? '0.0' : financialSummary.annualROI.toFixed(1)}%
                      </h3>
                    </div>
                    <div>
                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-2">RAS Anual</p>
                      <h3 className="text-4xl font-black text-[#0F172A] tracking-tighter italic">
                        {isNaN(financialSummary.annualRAS) ? '0.0' : financialSummary.annualRAS.toFixed(1)}x
                      </h3>
                    </div>
                  </div>
                </div>
              </div>
            </div>

          </motion.div>
        )}

        {activeTab === 'billing' && (
          <motion.div
            key="billing"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="space-y-8"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-white p-8 rounded-[40px] border border-slate-100 shadow-sm relative overflow-hidden group">
                <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-50 rounded-full -mr-16 -mt-16 transition-transform group-hover:scale-110" />
                <div className="relative z-10">
                  <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest mb-1 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    Cobrado {selectedMonth}
                  </p>
                  <div className="flex items-end gap-3 mb-2">
                    <span className="text-4xl font-black text-[#0F172A] tracking-tighter italic">
                      ${financialSummary.monthlyCollected.toLocaleString()}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 font-medium">Ingresos efectivamente cobrados este mes</p>
                </div>
              </div>

              <div className="bg-white p-8 rounded-[40px] border border-slate-100 shadow-sm relative overflow-hidden group">
                <div className="absolute top-0 right-0 w-32 h-32 bg-rose-50 rounded-full -mr-16 -mt-16 transition-transform group-hover:scale-110" />
                <div className="relative z-10">
                  <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest mb-1 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-rose-500" />
                    Por Cobrar {selectedMonth}
                  </p>
                  <div className="flex items-end gap-3 mb-2">
                    <span className="text-4xl font-black text-[#0F172A] tracking-tighter italic">
                      ${financialSummary.monthlyPending.toLocaleString()}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 font-medium">Pagos pendientes o atrasados este mes</p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-[48px] border border-slate-100 shadow-sm overflow-hidden">
              <div className="p-8 border-b border-slate-50">
                <h4 className="font-black text-[#0F172A] uppercase italic tracking-wider">Control de Cobranza - {selectedMonth}</h4>
              </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="bg-slate-50/50">
                    <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-widest">Cliente</th>
                    <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-widest">Servicio</th>
                    <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-widest">Monto</th>
                    <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-widest text-center">Estado {selectedMonth}</th>
                    <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-widest text-right">Detalle Acuerdo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {agreements.map(agg => {
                    const client = clients.find(c => c.id === agg.clientId);
                    const service = services.find(s => s.id === agg.serviceId);
                    const status = agg.paymentStatus[selectedMonth] || 'Pendiente';
                    const baseFee = agg.monthlyFees[selectedMonth] || 0;
                    const discountRate = agg.discount || 0;
                    const finalAmount = baseFee - (baseFee * discountRate / 100);

                    return (
                      <tr key={agg.id} className="hover:bg-slate-50/50 transition-colors group">
                        <td className="px-8 py-5">
                          <p className="text-sm font-bold text-[#0F172A]">{client?.name || '---'}</p>
                        </td>
                        <td className="px-8 py-5">
                          <span className="px-3 py-1 bg-slate-100 text-[#0F172A] text-[10px] font-bold rounded-lg uppercase">
                            {service?.name || 'Varios'}
                          </span>
                        </td>
                        <td className="px-8 py-5">
                          <div className="flex flex-col">
                            <p className="text-sm font-black text-emerald-600">${finalAmount.toLocaleString()}</p>
                            {discountRate > 0 && (
                              <p className="text-[8px] text-rose-400 font-black uppercase tracking-widest">-{discountRate}% Descuento</p>
                            )}
                          </div>
                        </td>
                        <td className="px-8 py-5">
                          <div className="flex items-center justify-center">
                            <button 
                              onClick={() => {
                                const nextStatus: PaymentStatus = status === 'Pendiente' ? 'Pagado' : status === 'Pagado' ? 'Atrasado' : 'Pendiente';
                                onUpdateAgreement({
                                  ...agg,
                                  paymentStatus: { ...agg.paymentStatus, [selectedMonth]: nextStatus }
                                });
                              }}
                              className={`flex items-center gap-3 px-4 py-2 rounded-2xl border-2 transition-all ${
                                status === 'Pagado' ? 'bg-emerald-50 border-emerald-100 text-emerald-600 shadow-sm' :
                                status === 'Atrasado' ? 'bg-rose-50 border-rose-100 text-rose-600' : 
                                'bg-white border-slate-100 text-slate-400 hover:border-slate-200'
                              }`}
                            >
                              <div className={`w-3 h-3 rounded-full ${
                                status === 'Pagado' ? 'bg-emerald-500' :
                                status === 'Atrasado' ? 'bg-rose-500' : 'bg-slate-200'
                              }`} />
                              <span className="text-[10px] font-black uppercase tracking-widest">
                                {status}
                              </span>
                            </button>
                          </div>
                        </td>
                        <td className="px-8 py-5 text-right">
                          <button 
                            onClick={() => {
                              setSelectedAgreementId(agg.id);
                              setLocalAgreement(agg);
                            }}
                            className="p-3 bg-white border border-slate-100 rounded-2xl text-slate-300 hover:text-blue-600 hover:border-blue-100 shadow-sm transition-all group-hover:scale-110 active:scale-95"
                          >
                            <Settings size={18} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            </div>
          </motion.div>
        )}

        {activeTab === 'payouts' && (
          <motion.div
            key="payouts"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="space-y-6"
          >
            <div className="bg-white rounded-[48px] border border-slate-100 shadow-sm p-8">
              <div className="flex items-center justify-between mb-8">
        <div>
          <h4 className="font-black text-[#0F172A] uppercase italic tracking-wider">Liquidación de Sueldos - {selectedMonth}</h4>
        </div>
                <div className="bg-blue-50 px-4 py-2 rounded-xl text-[10px] font-bold text-blue-600 uppercase tracking-widest">
                  Total a Liquidar: ${financialSummary.teamCosts.toLocaleString()}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {teamProduction.map(({ user, count, payout }) => (
                  <div 
                    key={user.id} 
                    className={`p-6 rounded-[32px] border transition-all ${
                      payout.isApproved ? 'bg-slate-50 border-slate-200 opacity-80' : 'bg-white border-slate-100 shadow-sm hover:border-blue-200'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-6">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-2xl bg-blue-600 text-white flex items-center justify-center font-black text-xl">
                          {user.name.charAt(0)}
                        </div>
                        <div>
                          <h5 className="font-bold text-[#0F172A]">{user.name}</h5>
                          <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">{user.role}</p>
                        </div>
                      </div>
                      {payout.isApproved && (
                        <span className="bg-emerald-100 text-emerald-600 px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest">
                          Pagado
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-4 mb-6">
                      <div className="bg-slate-50 p-4 rounded-2xl">
                        <p className="text-[9px] text-slate-400 font-black uppercase tracking-widest mb-1">Producción</p>
                        <p className="text-lg font-black text-[#0F172A]">{count} Piezas</p>
                      </div>
                      <div className="bg-slate-50 p-4 rounded-2xl">
                        <p className="text-[9px] text-slate-400 font-black uppercase tracking-widest mb-1">Sueldo Esperado</p>
                        <p className="text-lg font-black text-[#0F172A]">${payout.baseSalary.toLocaleString()}</p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-slate-100 pt-6">
                      <div>
                        <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest">Monto Final</p>
                        <p className="text-2xl font-black text-blue-600">${payout.finalAmount.toLocaleString()}</p>
                      </div>
                      <button 
                        onClick={() => {
                          setSelectedPayoutId(user.id);
                          setModalClientId('all');
                          setLocalBonusAmount(payout.bonusAmount || 0);
                        }}
                        className={`${payout.isApproved ? 'bg-white text-slate-400 border border-slate-200 hover:text-blue-600 hover:border-blue-200' : 'bg-[#0F172A] text-white shadow-xl shadow-slate-200'} px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest active:scale-95 transition-all`}
                      >
                        {payout.isApproved ? 'Modificar Detalle' : 'Acceder al Detalle'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Agreement Detail Modal */}
      <AnimatePresence>
        {selectedAgreementId && localAgreement && (() => {
          const client = clients.find(c => c.id === localAgreement.clientId);
          const service = services.find(s => s.id === localAgreement.serviceId);

          return (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/80 backdrop-blur-sm"
              onClick={() => {
                setSelectedAgreementId(null);
                setLocalAgreement(null);
              }}
            >
              <motion.div 
                initial={{ scale: 0.9, y: 20 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ scale: 0.9, y: 20 }}
                className="bg-white w-full max-w-xl rounded-[48px] overflow-hidden shadow-2xl relative flex flex-col max-h-[90vh]"
                onClick={e => e.stopPropagation()}
              >
                <div className="p-8 border-b border-slate-50 flex items-center justify-between shrink-0">
                  <div className="flex items-center gap-4">
                    <div className="w-14 h-14 rounded-2xl bg-emerald-500 text-white flex items-center justify-center font-black text-2xl shadow-lg shadow-emerald-200">
                      <FileText size={28} />
                    </div>
                    <div>
                      <h3 className="text-2xl font-black text-[#0F172A] tracking-tighter italic">Cláusulas del Acuerdo</h3>
                      <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest leading-none mb-1">
                        {client?.name} • {service?.name}
                      </p>
                    </div>
                  </div>
                  <button 
                    onClick={() => {
                      setSelectedAgreementId(null);
                      setLocalAgreement(null);
                    }}
                    className="p-3 hover:bg-slate-100 rounded-2xl transition-colors text-slate-400"
                  >
                    <X size={24} />
                  </button>
                </div>

                <div className="p-8 overflow-y-auto flex-1 space-y-10 custom-scrollbar">
                  {/* Financial Fields */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Monto Mensual ($)</label>
                      <input 
                        type="number"
                        value={localAgreement.monthlyFees[selectedMonth] || 0}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setLocalAgreement({
                            ...localAgreement,
                            monthlyFees: { ...localAgreement.monthlyFees, [selectedMonth]: val }
                          });
                        }}
                        className="w-full bg-slate-50 border border-slate-100 rounded-2xl px-5 py-4 text-lg font-black text-[#0F172A] focus:outline-none focus:border-emerald-500 focus:bg-white transition-all shadow-inner"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Descuento (%)</label>
                      <input 
                        type="number"
                        value={localAgreement.discount || 0}
                        onChange={(e) => {
                          setLocalAgreement({
                            ...localAgreement,
                            discount: Number(e.target.value)
                          });
                        }}
                        className="w-full bg-slate-50 border border-slate-100 rounded-2xl px-5 py-4 text-lg font-black text-[#0F172A] focus:outline-none focus:border-emerald-500 focus:bg-white transition-all shadow-inner"
                      />
                    </div>
                    <div className="space-y-2 md:col-span-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Fecha de Vencimiento</label>
                      <div className="relative">
                        <Calendar size={18} className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-300" />
                        <input 
                          type="text"
                          placeholder="e.g., Octubre 2024"
                          value={localAgreement.renewalDate || ''}
                          onChange={(e) => {
                            setLocalAgreement({
                              ...localAgreement,
                              renewalDate: e.target.value
                            });
                          }}
                          className="w-full bg-slate-50 border border-slate-100 rounded-2xl pl-12 pr-5 py-4 text-sm font-bold text-[#0F172A] focus:outline-none focus:border-emerald-500 focus:bg-white transition-all shadow-inner"
                        />
                      </div>
                    </div>
                    <div className="space-y-2 md:col-span-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Descripción de lo que incluye</label>
                      <textarea
                        value={localAgreement.description || ''}
                        placeholder="Descripción de los servicios y acuerdos..."
                        rows={3}
                        onChange={(e) => {
                          setLocalAgreement({
                            ...localAgreement,
                            description: e.target.value
                          });
                        }}
                        className="w-full bg-slate-50 border border-slate-100 rounded-2xl px-5 py-4 text-sm font-bold text-[#0F172A] focus:outline-none focus:border-emerald-500 focus:bg-white transition-all shadow-inner resize-none"
                      />
                    </div>
                  </div>

                  {/* Commitments Checklist */}
                  <div className="space-y-6">
                    <div className="flex items-center justify-between">
                      <h4 className="text-[11px] font-black text-[#0F172A] uppercase tracking-[0.2em] italic">Compromisos Acordados</h4>
                      <button 
                        onClick={() => {
                          const text = prompt('Ingrese el compromiso:');
                          if (text) {
                            const currentList = localAgreement.commitmentChecklist || [];
                            setLocalAgreement({
                              ...localAgreement,
                              commitmentChecklist: [...currentList, { text, completed: false }]
                            });
                          }
                        }}
                        className="p-2 bg-emerald-50 text-emerald-600 rounded-xl hover:bg-emerald-100 transition-colors"
                      >
                        <Plus size={16} />
                      </button>
                    </div>
                    
                    <div className="space-y-3">
                      {(localAgreement.commitmentChecklist || []).length === 0 ? (
                        <div className="p-8 border-2 border-dashed border-slate-100 rounded-[32px] text-center">
                          <p className="text-xs font-bold text-slate-300 uppercase italic">No se han definido compromisos aún</p>
                        </div>
                      ) : (
                        localAgreement.commitmentChecklist?.map((item, idx) => (
                          <div 
                            key={idx} 
                            className={`flex items-center gap-4 p-5 rounded-[28px] border-2 transition-all ${
                              item.completed ? 'bg-emerald-50/50 border-emerald-100' : 'bg-white border-slate-50'
                            }`}
                          >
                            <button 
                              onClick={() => {
                                const newList = [...(localAgreement.commitmentChecklist || [])];
                                newList[idx] = { ...newList[idx], completed: !newList[idx].completed };
                                setLocalAgreement({ ...localAgreement, commitmentChecklist: newList });
                              }}
                              className={`w-8 h-8 rounded-xl flex items-center justify-center transition-all border-2 ${
                                item.completed ? 'bg-emerald-500 border-emerald-500 text-white' : 'bg-white border-slate-200 text-transparent hover:border-emerald-500'
                              }`}
                            >
                              <CheckCircle size={16} fill={item.completed ? "white" : "none"} />
                            </button>
                            <span className={`text-[13px] font-bold italic flex-1 ${item.completed ? 'text-emerald-900 line-through opacity-50' : 'text-[#0F172A]'}`}>
                              {item.text}
                            </span>
                            <button 
                              onClick={() => {
                                const newList = (localAgreement.commitmentChecklist || []).filter((_, i) => i !== idx);
                                setLocalAgreement({ ...localAgreement, commitmentChecklist: newList });
                              }}
                              className="p-2 text-slate-300 hover:text-rose-500 transition-colors"
                            >
                              <X size={14} />
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>

                <div className="p-8 bg-slate-50 border-t border-white shrink-0">
                  <button 
                    onClick={() => {
                      onUpdateAgreement(localAgreement);
                      setSelectedAgreementId(null);
                      setLocalAgreement(null);
                    }}
                    className="w-full bg-[#0F172A] text-white py-5 rounded-[28px] text-[11px] font-black uppercase tracking-[0.2em] shadow-xl shadow-slate-200 hover:scale-[1.02] active:scale-[0.98] transition-all"
                  >
                    Guardar y Cerrar
                  </button>
                </div>
              </motion.div>
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* Payout Detail Modal */}
      <AnimatePresence>
        {selectedPayoutId && (() => {
          const user = users.find(u => u.id === selectedPayoutId);
          const userProduction = teamProduction.find(tp => tp.user.id === selectedPayoutId);
          
          const targetClientId = modalClientId === 'all' ? null : modalClientId;

          // Pieces from outputs (legacy or manually added)
          const outputPieces = outputs.filter(o => {
            const matchesUser = o.memberId === selectedPayoutId;
            const matchesClient = !targetClientId || o.clientId === targetClientId;
            const matchesMonth = o.month === selectedMonth;
            // We show all pieces from the month in the detail modal for full visibility
            return matchesUser && matchesClient && matchesMonth;
          });
          
          // Pieces from calendar based on content assignment
          // User requested: "ver lo que tiene asignado para todo el trimestre"
          const calendarPieces = (campaigns || [])
            .filter(camp => !targetClientId || camp.clientId === targetClientId)
            .flatMap(camp => 
              (camp?.sprints || []).flatMap(s => 
                (s?.weeks || []).flatMap(w => 
                  (w?.contents || []).filter(c => {
                    // Direct assignment
                    if (c.memberId === selectedPayoutId) return true;
                    
                    // Account assignment fallback
                    if (!c.memberId) {
                      const client = clients.find(cl => cl.id === camp.clientId);
                      const isAssignedToClient = client?.assignedUsers?.includes(selectedPayoutId!);
                      if (isAssignedToClient) {
                        if (user?.role === 'editor' && ['Reel', 'YouTube', 'TikTok'].includes(c.format)) return true;
                        if (user?.role === 'designer' && ['Carrusel', 'Foto'].includes(c.format)) return true;
                        if (user?.role === 'filmmaker' && ['Reel', 'YouTube'].includes(c.format)) return true;
                      }
                    }
                    return false;
                  })
                  .filter(c => {
                    // Strict status filter: only show content in allowed payable statuses ('Aprobado', 'Revisar', 'Review', 'Publicado', 'Modificando', 'Hecho')
                    const allowedLiquidationStatuses = ['Aprobado', 'Revisar', 'Review', 'Publicado', 'Modificando', 'Hecho'];
                    if (!allowedLiquidationStatuses.includes(c.status)) return false;

                    // EXCLUSION: If it was paid in a DIFFERENT month, hide it
                    const existingPaidOutput = outputs.find(o => o.contentId === c.id && o.status === 'Pagado');
                    if (existingPaidOutput && existingPaidOutput.month !== selectedMonth) return false;
                    return true;
                  })
                )
              )
            );

          // Merge unique IDs
          const allUniqueContentIds = Array.from(new Set([
            ...outputPieces.map(o => o.contentId).filter(Boolean),
            ...calendarPieces.map(p => p.id)
          ]));

          const detailedOutputs = allUniqueContentIds.map(contentId => {
            const output = outputPieces.find(o => o.contentId === contentId);
            const calendar = calendarPieces.find(c => c.id === contentId);
            
            let clientId = output?.clientId;
            if (!clientId && calendar) {
              const targetCamp = campaigns.find(camp => 
                camp.sprints.some(s => s.weeks.some(w => w.contents.some(c => c.id === contentId)))
              );
              clientId = targetCamp?.clientId;
            }

            const client = clients.find(c => c.id === clientId);
            
            return {
              id: (output?.id || `temp-${contentId}`) as string,
              contentId: contentId as string,
              title: calendar?.title || 'Pieza sin título',
              clientName: client?.name || 'Cuenta sin identificar',
              clientId: client?.id || 'unknown',
              status: calendar?.status || (output?.status === 'Pagado' ? 'Pagado' : 'Pendiente'),
              payment: output?.finalTeamPayment || 0,
              originalOutput: output,
              calendarPiece: calendar
            };
          });

          const groupedByClient = clients.map(client => ({
            client,
            pieces: detailedOutputs.filter(p => p.clientId === client.id)
          })).filter(g => g.pieces.length > 0);

          const unknownPieces = detailedOutputs.filter(p => p.clientId === 'unknown');
          if (unknownPieces.length > 0) {
            groupedByClient.push({
              client: { id: 'unknown', name: 'Sin Cuenta Asignada' } as any,
              pieces: unknownPieces
            });
          }

          const dynamicModalTotal = outputs
            .filter(o => o.memberId === selectedPayoutId && o.month === selectedMonth && o.status === 'Pagado')
            .reduce((acc, o) => acc + (o.finalTeamPayment || 0), 0);

          return (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/80 backdrop-blur-sm"
              onClick={(e) => { 
                if (e.target === e.currentTarget) {
                  setSelectedPayoutId(null);
                  setModalClientId('all');
                  setLocalBonusAmount(0);
                  setModalExtraServices([]);
                  setModalMobilityAmount(0);
                }
              }}
            >
              <motion.div 
                initial={{ scale: 0.9, y: 20 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ scale: 0.9, y: 20 }}
                className="bg-white w-full max-w-2xl max-h-[90vh] rounded-[48px] overflow-hidden shadow-2xl relative flex flex-col"
                onClick={e => e.stopPropagation()}
              >
                <div className="p-8 border-b border-slate-50 flex items-center justify-between shrink-0">
                  <div className="flex items-center gap-4">
                    <div className="w-14 h-14 rounded-2xl bg-blue-600 text-white flex items-center justify-center font-black text-2xl shadow-lg shadow-blue-200">
                      {user?.name.charAt(0)}
                    </div>
                    <div className="hidden sm:block">
                      <h3 className="text-2xl font-black text-[#0F172A] tracking-tighter italic">{user?.name}</h3>
                      <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest leading-none mb-1">{selectedMonth} • {user?.role}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 text-left">
                    <select
                      value={modalClientId}
                      onChange={(e) => setModalClientId(e.target.value)}
                      className="bg-slate-50 border border-slate-200 text-slate-600 text-[10px] font-bold rounded-xl px-3 py-2 focus:outline-none focus:border-blue-500 w-32 sm:w-auto"
                    >
                      <option value="all">Todos</option>
                      {clients.filter(c => c.assignedUsers?.includes(selectedPayoutId)).map(c => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                    
                    <button 
                      onClick={() => {
                        if (confirm('¿Estás seguro de reiniciar toda la selección? Se perderán los montos cargados para este mes.')) {
                          // Reset all outputs for this member and month
                          const outputsToReset = outputs.filter(o => 
                            o.memberId === selectedPayoutId && 
                            o.month === selectedMonth
                          );
                          outputsToReset.forEach(o => {
                            onUpdateOutput({ ...o, finalTeamPayment: 0, status: 'Pendiente' });
                          });
                          // Also reset local state for extra services
                          setModalExtraServices([]);
                          setModalMobilityAmount(0);
                          setLocalBonusAmount(0);
                        }
                      }}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-50 text-rose-600 text-[10px] font-black uppercase tracking-widest hover:bg-rose-100 transition-all"
                      title="Reiniciar Selección"
                    >
                      <Trash2 size={14} />
                      <span className="hidden sm:inline">Reiniciar</span>
                    </button>

                    <button 
                      onClick={() => {
                        setSelectedPayoutId(null);
                        setModalClientId('all');
                        setLocalBonusAmount(0);
                        setModalExtraServices([]);
                        setModalMobilityAmount(0);
                      }}
                      className="p-2 hover:bg-slate-100 rounded-2xl transition-colors text-slate-400"
                    >
                      <X size={20} />
                    </button>
                  </div>
                </div>

                <div className="p-8 pb-10 overflow-y-auto flex-1 custom-scrollbar">
                  {groupedByClient.map(group => {
                    const groupTotal = group.pieces
                      .filter(p => p.originalOutput?.status === 'Pagado')
                      .reduce((acc, p) => acc + (p.originalOutput?.finalTeamPayment || 0), 0);
                      
                    return (
                    <div key={group.client.id} className="mb-12 last:mb-0">
                      <div className="flex items-center gap-4 mb-6">
                        <h4 className="text-[11px] font-black text-blue-600 uppercase tracking-[0.2em] italic bg-blue-50 px-4 py-1.5 rounded-full">
                          {group.client.name}
                        </h4>
                        <div className="h-px flex-1 bg-slate-100" />
                        <span className="text-[10px] font-bold text-slate-400 uppercase">
                          {group.pieces.filter(p => p.originalOutput?.status === 'Pagado').length} Piezas
                        </span>
                        <span className="text-xl font-black text-blue-600 italic tracking-tighter">${groupTotal.toLocaleString()}</span>
                      </div>
                      
                      <div className="flex gap-4 overflow-x-auto pb-6 pt-2 snap-x snap-mandatory custom-scrollbar items-stretch -mx-8 px-8">
                        {group.pieces.map(item => {
                          const isChecked = !!item.originalOutput && (item.originalOutput.finalTeamPayment ?? 0) > 0;
                          const calendarStatus = item.calendarPiece?.status || item.status;
                          
                          // Find corresponding value from Tarifario
                          const elementValueId = item.calendarPiece?.elementValueId;
                          const tariffValue = elementValues.find(ev => ev.id === elementValueId) || 
                                             elementValues.find(ev => ev.name.toLowerCase() === item.calendarPiece?.format?.toLowerCase()) ||
                                             elementValues[0];

                          const handleToggle = () => {
                            if (isChecked) {
                              // If checked, we set payment to 0 to "uncheck" it from the total
                              onUpdateOutput({ 
                                ...(item.originalOutput || {
                                  id: `out-${item.contentId}`,
                                  contentId: item.contentId,
                                  memberId: selectedPayoutId!,
                                  clientId: item.clientId,
                                  serviceId: '',
                                  month: selectedMonth,
                                  status: 'Pendiente',
                                  completionDate: new Date().toLocaleDateString()
                                }), 
                                finalTeamPayment: 0,
                                status: 'Pendiente'
                              });
                            } else {
                              // If unchecked, we set payment based on Tarifario
                              onUpdateOutput({
                                id: `out-${item.contentId}`,
                                contentId: item.contentId,
                                memberId: selectedPayoutId!,
                                clientId: item.clientId,
                                serviceId: '',
                                month: selectedMonth,
                                status: 'Pagado',
                                finalTeamPayment: tariffValue?.value || 0,
                                completionDate: new Date().toLocaleDateString()
                              });
                            }
                          };
                          
                          return (
                            <div key={item.id} className={`shrink-0 w-[300px] snap-center flex flex-col gap-4 p-6 transition-all rounded-[32px] group/item shadow-sm border-2 ${isChecked ? 'bg-blue-50/30 border-blue-100' : 'bg-white border-slate-50 hover:border-slate-100 shadow-xl shadow-slate-100/50 hover:shadow-2xl hover:-translate-y-1'}`}>
                              <div className="flex items-start justify-between">
                                <button 
                                  onClick={handleToggle}
                                  className={`w-8 h-8 rounded-xl flex items-center justify-center transition-all border-2 ${
                                    isChecked ? 'bg-blue-600 border-blue-600 text-white shadow-lg shadow-blue-200' : 'bg-white border-slate-200 text-transparent hover:border-blue-400'
                                  }`}
                                >
                                  <CheckCircle size={16} fill={isChecked ? "white" : "none"} />
                                </button>
                                <div className={`shrink-0 px-2 py-0.5 rounded-full text-[8px] font-black uppercase tracking-tighter ${
                                  calendarStatus === 'Aprobado' || calendarStatus === 'Publicado' ? 'bg-emerald-100 text-emerald-600' :
                                  calendarStatus === 'Crudo' ? 'bg-blue-100 text-blue-600' :
                                  calendarStatus === 'Enviado' ? 'bg-purple-100 text-purple-600' : 'bg-slate-100 text-slate-500'
                                }`}>
                                  {calendarStatus}
                                </div>
                              </div>

                              <div className="flex-1 mt-2">
                                <p className={`text-base font-black italic tracking-tight line-clamp-2 transition-colors ${isChecked ? 'text-blue-900' : 'text-[#0F172A]'}`}>
                                  {item.title}
                                </p>
                                <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest mt-2 px-3 py-1 bg-slate-50 rounded-lg inline-block">
                                  {tariffValue?.name ? `Tarifa: ${tariffValue.name}` : 'Sin tarifa'}
                                </p>
                              </div>

                              <div className="mt-4 pt-4 border-t border-slate-100/50 flex items-center justify-between">
                                <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest">Liquidación</p>
                                {editingOutputId === item.id ? (
                                  <input 
                                    type="number"
                                    autoFocus
                                    value={editingValue}
                                    onChange={(e) => setEditingValue(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        const val = Number(editingValue);
                                        onUpdateOutput({
                                          id: (item.originalOutput?.id || `out-${item.contentId}`) as string,
                                          contentId: item.contentId,
                                          memberId: selectedPayoutId!,
                                          clientId: item.clientId,
                                          serviceId: '',
                                          month: selectedMonth,
                                          status: val > 0 ? 'Pagado' : 'Pendiente',
                                          finalTeamPayment: val,
                                          completionDate: new Date().toLocaleDateString()
                                        });
                                        setEditingOutputId(null);
                                      }
                                      if (e.key === 'Escape') setEditingOutputId(null);
                                    }}
                                    className="w-24 bg-white border-2 border-blue-600 rounded-xl px-3 py-1.5 text-xs font-black text-[#0F172A] focus:outline-none"
                                  />
                                ) : (
                                  <div 
                                    className={`cursor-pointer group/val text-right p-2 -mr-2 rounded-2xl transition-all ${isChecked ? 'hover:bg-blue-100' : 'hover:bg-blue-50'}`} 
                                    onClick={() => {
                                      setEditingOutputId(item.id);
                                      setEditingValue(String(item.payment || 0));
                                    }}
                                  >
                                    <p className={`text-xl font-black tracking-tighter ${isChecked ? 'text-blue-700' : 'text-slate-300'}`}>
                                      ${item.payment?.toLocaleString() || '0'}
                                    </p>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                  })}
                </div>

                <div className="p-8 bg-slate-50 border-t border-white shrink-0 space-y-6">
                  <div className="bg-white p-8 rounded-[40px] border border-slate-100 shadow-sm space-y-8">
                    <div className="flex items-center justify-between">
                      <div>
                        <h5 className="font-black text-[#0F172A] uppercase italic tracking-wider">Otros Servicios / Extras</h5>
                        <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">Selecciona servicios adicionales o ingresa movilidad</p>
                      </div>
                      <button 
                        onClick={() => setModalExtraServices([...modalExtraServices, { serviceId: services[0]?.id || '', quantity: 1 }])}
                        className="p-2 bg-blue-50 text-blue-600 rounded-xl hover:bg-blue-100 transition-colors"
                      >
                        <Plus size={18} />
                      </button>
                    </div>

                    <div className="space-y-4">
                      {modalExtraServices.map((extra, idx) => (
                        <div key={idx} className="flex items-center gap-4 group">
                          <select 
                            value={extra.serviceId}
                            onChange={(e) => {
                              const newList = [...modalExtraServices];
                              newList[idx].serviceId = e.target.value;
                              setModalExtraServices(newList);
                            }}
                            className="flex-1 bg-slate-50 border border-slate-100 rounded-xl px-4 py-2.5 text-sm font-bold text-[#0F172A] focus:outline-none focus:border-blue-500"
                          >
                            <option value="">Seleccionar Servicio...</option>
                            {services.map(s => <option key={s.id} value={s.id}>{s.name} (${s.basePrice})</option>)}
                          </select>
                          <div className="w-24 relative">
                            <input 
                              type="number"
                              min="1"
                              value={extra.quantity}
                              onChange={(e) => {
                                const newList = [...modalExtraServices];
                                newList[idx].quantity = Number(e.target.value);
                                setModalExtraServices(newList);
                              }}
                              className="w-full bg-slate-50 border border-slate-100 rounded-xl px-4 py-2.5 text-sm font-black text-center focus:outline-none focus:border-blue-500"
                            />
                            <span className="absolute -top-2 left-2 bg-white px-1 text-[8px] font-black text-slate-400 uppercase tracking-widest">Cant.</span>
                          </div>
                          <button 
                            onClick={() => setModalExtraServices(modalExtraServices.filter((_, i) => i !== idx))}
                            className="p-2 text-slate-300 hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-all"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      ))}

                      <div className="flex items-center gap-4 pt-2 border-t border-slate-50">
                        <div className="flex-1">
                          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1 ml-1">Movilidad / Viáticos</p>
                          <div className="relative">
                            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 font-black">$</span>
                            <input 
                              type="number"
                              value={modalMobilityAmount || ''}
                              onChange={(e) => setModalMobilityAmount(Number(e.target.value))}
                              placeholder="Monto movilidad..."
                              className="w-full bg-slate-50 border border-slate-100 rounded-xl pl-8 pr-4 py-2.5 text-sm font-bold text-[#0F172A] focus:outline-none focus:border-blue-500"
                            />
                          </div>
                        </div>
                        <div className="bg-blue-50/50 px-6 py-2.5 rounded-2xl border border-blue-50 min-w-32 text-right">
                          <p className="text-[8px] font-black text-blue-400 uppercase tracking-widest mb-0.5">Subtotal Extras</p>
                          <p className="text-lg font-black text-blue-600 italic tracking-tighter">${localBonusAmount.toLocaleString()}</p>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between bg-[#0F172A] p-8 rounded-[40px] text-white shadow-2xl relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/10 rounded-full -mr-16 -mt-16" />
                    <div className="relative z-10">
                      <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">Total Liquidación Tentativa</p>
                      <p className="text-4xl font-black tracking-tighter italic">${(dynamicModalTotal + localBonusAmount).toLocaleString()}</p>
                    </div>
                    
                    <div className="flex items-center gap-3 relative z-10">
                      {userProduction?.payout.isApproved && (
                        <button 
                          onClick={() => generatePDF(userProduction.payout, user?.name || '', detailedOutputs, groupedByClient)}
                          className="bg-white/10 hover:bg-white/20 text-white p-4 rounded-[24px] transition-all active:scale-95"
                          title="Descargar Comanda PDF"
                        >
                          <Download size={20} />
                        </button>
                      )}
                      
                      <button 
                        onClick={() => {
                          if (userProduction?.payout) {
                            const updatedPayout = { 
                              ...userProduction.payout, 
                              finalAmount: dynamicModalTotal + localBonusAmount, 
                              baseSalary: dynamicModalTotal,
                              bonusAmount: localBonusAmount,
                              extraServices: modalExtraServices,
                              mobilityAmount: modalMobilityAmount,
                              totalDeliverables: outputs.filter(o => o.memberId === selectedPayoutId && o.month === selectedMonth && o.status === 'Pagado').length
                            } as TeamPayout;
                            onApprovePayout(updatedPayout);
                            setSelectedPayoutId(null);
                            setModalClientId('all');
                            setLocalBonusAmount(0);
                            setModalExtraServices([]);
                            setModalMobilityAmount(0);
                          }
                        }}
                        className={`${userProduction?.payout.isApproved ? 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-900/40' : 'bg-blue-600 hover:bg-blue-500 shadow-blue-900/40'} text-white px-10 py-4 rounded-[28px] text-xs font-black uppercase tracking-widest transition-all shadow-xl active:scale-95`}
                      >
                        {userProduction?.payout.isApproved ? 'Actualizar Liquidación' : 'Confirmar Pago'}
                      </button>
                    </div>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          );
        })()}
      </AnimatePresence>
    </div>
  );
};

export default FinanceModule;
