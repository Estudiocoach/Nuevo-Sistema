import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ShoppingBag,
  Plus,
  ExternalLink,
  Copy,
  Check,
  Eye,
  Trash2,
  X,
  Briefcase,
  CreditCard,
  Loader2,
  AlertTriangle,
} from 'lucide-react';
import { toast } from 'sonner';
import { Client, FinancialService, Quarter, SingleClientOrder } from '../types';
import { PublicServiceOrderView } from './PublicServiceOrderView';

interface ClientesUnicosModuleProps {
  clients: Client[];
  services: FinancialService[];
  orders: SingleClientOrder[];
  activeQuarter: Quarter;
  onAddOrder: (order: Partial<SingleClientOrder>) => Promise<void>;
  onUpdateOrder: (order: SingleClientOrder) => Promise<void>;
  onDeleteOrder: (orderId: string) => Promise<void>;
  onNavigateToTab?: (tab: string) => void;
}

const quarterMonths: Record<Quarter, string[]> = {
  Q1: ['Enero', 'Febrero', 'Marzo'],
  Q2: ['Abril', 'Mayo', 'Junio'],
  Q3: ['Julio', 'Agosto', 'Septiembre'],
  Q4: ['Octubre', 'Noviembre', 'Diciembre'],
};

const ALL_MONTHS = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

export const ClientesUnicosModule: React.FC<ClientesUnicosModuleProps> = ({
  clients,
  services,
  orders,
  activeQuarter,
  onAddOrder,
  onUpdateOrder,
  onDeleteOrder,
  onNavigateToTab,
}) => {
  const months = quarterMonths[activeQuarter];
  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    const currentMonthName = ALL_MONTHS[new Date().getMonth()];
    return months.includes(currentMonthName) ? currentMonthName : months[0];
  });

  useEffect(() => {
    if (!months.includes(selectedMonth)) {
      const currentMonthName = ALL_MONTHS[new Date().getMonth()];
      setSelectedMonth(months.includes(currentMonthName) ? currentMonthName : months[0]);
    }
  }, [activeQuarter, months, selectedMonth]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [orderToDelete, setOrderToDelete] = useState<SingleClientOrder | null>(null);
  const [isDeletingOrder, setIsDeletingOrder] = useState(false);

  // New order form state (supports existing agency client OR new external on-demand client)
  const [clientMode, setClientMode] = useState<'external' | 'existing'>('external');
  const [formClientId, setFormClientId] = useState('');
  const [formExternalName, setFormExternalName] = useState('');
  const [formExternalCompany, setFormExternalCompany] = useState('');
  const [formExternalPhone, setFormExternalPhone] = useState('');
  const [formExternalEmail, setFormExternalEmail] = useState('');
  const [formStatus, setFormStatus] = useState<'Pendiente' | 'Pagado'>('Pendiente');
  const [formSelectedServices, setFormSelectedServices] = useState<Record<string, number>>({});
  const [formNotes, setFormNotes] = useState('');

  const catalogServices = useMemo(() => {
    return (services || []).filter((s) => s.isPublicActive !== false);
  }, [services]);

  const filteredOrders = useMemo(() => {
    return (orders || [])
      .filter((o) => {
        const matchMonth = (o.month || '').trim().toLowerCase() === selectedMonth.toLowerCase();
        const matchQuarter = !o.quarter || o.quarter === activeQuarter;
        return matchMonth && matchQuarter;
      })
      .sort((a, b) => {
        const tA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const tB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return tB - tA;
      });
  }, [orders, selectedMonth, activeQuarter]);

  const { totalRevenue, paidRevenue, pendingRevenue } = useMemo(() => {
    return filteredOrders.reduce(
      (acc, o) => {
        const amt = Number(o.totalAmount || 0);
        acc.totalRevenue += amt;
        if (o.status === 'Pagado') {
          acc.paidRevenue += amt;
        } else {
          acc.pendingRevenue += amt;
        }
        return acc;
      },
      { totalRevenue: 0, paidRevenue: 0, pendingRevenue: 0 }
    );
  }, [filteredOrders]);

  const handleToggleService = (serviceId: string) => {
    setFormSelectedServices((prev) => {
      const next = { ...prev };
      if (next[serviceId]) {
        delete next[serviceId];
      } else {
        next[serviceId] = 1;
      }
      return next;
    });
  };

  const handleQuantityChange = (serviceId: string, qty: number) => {
    if (qty <= 0 || Number.isNaN(qty)) {
      setFormSelectedServices((prev) => {
        const next = { ...prev };
        delete next[serviceId];
        return next;
      });
    } else {
      setFormSelectedServices((prev) => ({ ...prev, [serviceId]: Math.min(99, qty) }));
    }
  };

  const calculateSubtotal = () => {
    return Object.entries(formSelectedServices).reduce((sum, [servId, qty]) => {
      const s = services.find((x) => x.id === servId);
      if (!s) return sum;
      return sum + Number(s.price ?? s.basePrice ?? 0) * qty;
    }, 0);
  };

  const resetModalForm = () => {
    setFormClientId('');
    setFormExternalName('');
    setFormExternalCompany('');
    setFormExternalPhone('');
    setFormExternalEmail('');
    setFormStatus('Pendiente');
    setFormSelectedServices({});
    setFormNotes('');
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();

    if (clientMode === 'existing' && !formClientId) {
      toast.error('Selecciona un cliente de la lista');
      return;
    }
    if (clientMode === 'external' && !formExternalName.trim()) {
      toast.error('Ingresa el nombre del cliente que realiza el pedido');
      return;
    }
    if (Object.keys(formSelectedServices).length === 0) {
      toast.error('Selecciona al menos un servicio para el pedido');
      return;
    }

    const items = Object.entries(formSelectedServices).map(([serviceId, quantity]) => {
      const s = services.find((x) => x.id === serviceId);
      return {
        serviceId,
        serviceName: s?.name || 'Servicio',
        unitPrice: Number(s?.price ?? s?.basePrice ?? 0),
        quantity,
      };
    });

    const totalAmount = items.reduce((acc, i) => acc + i.unitPrice * i.quantity, 0);
    const clientObj = clientMode === 'existing' ? clients.find((c) => c.id === formClientId) : undefined;

    try {
      await onAddOrder({
        clientId: clientMode === 'existing' ? formClientId : 'external',
        clientName:
          clientMode === 'existing'
            ? clientObj?.name || clientObj?.fantasyName || 'Cliente'
            : formExternalName.trim(),
        clientCompany:
          clientMode === 'existing'
            ? clientObj?.company || clientObj?.fantasyName || ''
            : formExternalCompany.trim(),
        clientPhone: clientMode === 'external' ? formExternalPhone.trim() : '',
        clientEmail: clientMode === 'external' ? formExternalEmail.trim() : '',
        month: selectedMonth,
        quarter: activeQuarter,
        items,
        totalAmount,
        status: formStatus,
        source: 'internal',
        notes: formNotes.trim(),
        createdAt: new Date().toISOString(),
      });
      toast.success('Pedido registrado y sincronizado con Cobranzas');
      setIsModalOpen(false);
      resetModalForm();
    } catch (err) {
      console.error('Error creating single client order:', err);
      toast.error('Error al registrar el pedido');
    }
  };

  const publicFormUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/pedir-servicios` : '/pedir-servicios';

  const copyPublicLink = () => {
    navigator.clipboard.writeText(publicFormUrl);
    setCopiedLink(true);
    toast.success('Enlace de formulario copiado al portapapeles');
    setTimeout(() => setCopiedLink(false), 3000);
  };

  const handleConfirmDeleteOrder = async () => {
    if (!orderToDelete || isDeletingOrder) return;
    setIsDeletingOrder(true);
    try {
      await onDeleteOrder(orderToDelete.id);
      toast.success(`Pedido de ${orderToDelete.clientName} eliminado`);
      setOrderToDelete(null);
    } catch (err) {
      console.error('Error deleting single client order:', err);
      toast.error('No se pudo eliminar el pedido. Intenta nuevamente.');
    } finally {
      setIsDeletingOrder(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300 pb-16">
      {/* Header Banner */}
      <div className="bg-white border border-slate-200/80 p-4 sm:p-6 rounded-3xl sm:rounded-[32px] shadow-sm flex flex-col xl:flex-row xl:items-center justify-between gap-4 sm:gap-6">
        <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
          <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-violet-700 text-white flex items-center justify-center shadow-lg shadow-violet-200/70 shrink-0">
            <ShoppingBag size={24} />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-violet-700 truncate">
              {activeQuarter} · Clientes Únicos · Contratación a Demanda
            </p>
            <h1 className="text-xl sm:text-2xl font-black text-[#0F172A] tracking-tight mt-0.5 truncate">
              Pedidos de Clientes Únicos
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 w-full xl:w-auto">
          {/* Month selector */}
          <div className="flex bg-slate-100 p-1 rounded-2xl border border-slate-200/60 w-full sm:w-auto overflow-x-auto max-w-full">
            {months.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setSelectedMonth(m)}
                className={`flex-1 sm:flex-none px-3 sm:px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all whitespace-nowrap text-center cursor-pointer ${
                  selectedMonth === m
                    ? 'bg-white text-violet-700 shadow-sm'
                    : 'text-slate-600 hover:text-[#0F172A]'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setIsPreviewOpen(true)}
            className="flex items-center justify-center gap-2 px-4 sm:px-5 py-3 bg-slate-100 hover:bg-slate-200 text-[#0F172A] rounded-2xl text-xs font-black uppercase tracking-wider transition-all w-full sm:w-auto cursor-pointer"
          >
            <Eye size={16} />
            Ver Formulario Ejemplo
          </button>

          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="flex items-center justify-center gap-2 px-5 sm:px-6 py-3 bg-violet-700 hover:bg-violet-800 text-white rounded-2xl text-xs font-black uppercase tracking-wider shadow-lg shadow-violet-200 transition-all w-full sm:w-auto cursor-pointer"
          >
            <Plus size={16} />
            Nuevo Pedido
          </button>
        </div>
      </div>

      {/* KPI Summary Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <div className="bg-white p-6 rounded-[28px] border border-slate-200/80 shadow-sm">
          <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
            Pedidos en {selectedMonth}
          </p>
          <p className="text-3xl font-black text-[#0F172A] tracking-tight tabular-nums">
            {filteredOrders.length}
          </p>
          <p className="text-xs text-slate-600 font-medium mt-2">
            Contrataciones puntuales en {activeQuarter}
          </p>
        </div>

        <div className="bg-white p-6 rounded-[28px] border border-slate-200/80 shadow-sm flex flex-col justify-between">
          <div>
            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Monto Total {selectedMonth}
            </p>
            <p className="text-3xl font-black text-[#0F172A] tracking-tight tabular-nums">
              ${totalRevenue.toLocaleString()}
            </p>
            <p className="text-xs text-slate-600 font-medium mt-2 tabular-nums">
              Cobrado: <span className="font-bold text-emerald-700">${paidRevenue.toLocaleString()}</span> · Pendiente:{' '}
              <span className="font-bold text-amber-700">${pendingRevenue.toLocaleString()}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateToTab?.('finance:billing')}
            className="text-xs font-bold text-violet-700 hover:underline flex items-center gap-1.5 mt-3 text-left cursor-pointer whitespace-nowrap"
          >
            <CreditCard size={13} />
            Ver tabla en Cobranzas
          </button>
        </div>

        <div className="bg-white p-6 rounded-[28px] border border-slate-200/80 shadow-sm flex flex-col justify-between">
          <div>
            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Catálogo Público Activo
            </p>
            <p className="text-3xl font-black text-[#0F172A] tracking-tight tabular-nums">
              {catalogServices.length} {catalogServices.length === 1 ? 'Servicio' : 'Servicios'}
            </p>
            <p className="text-xs text-slate-600 font-medium mt-2">
              Sincronizado con Servicios y Acuerdos
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateToTab?.('finance:dashboard')}
            className="text-xs font-bold text-violet-700 hover:underline flex items-center gap-1.5 mt-3 text-left cursor-pointer whitespace-nowrap"
          >
            <Briefcase size={13} />
            Editar precios en Contable
          </button>
        </div>
      </div>

      {/* Orders List for the Selected Month */}
      <div className="bg-white rounded-3xl sm:rounded-[32px] border border-slate-200/80 shadow-sm p-4 sm:p-6 md:p-8 space-y-5 sm:space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-lg font-black text-[#0F172A] tracking-tight">
              Pedidos Ingresados en {selectedMonth}
            </h2>
            <p className="text-xs text-slate-600 font-medium mt-0.5">
              Detalle de quien realizó cada pedido, los servicios elegidos y el importe total para cobranza.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
            <a
              href="/pedir-servicios"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-[#0F172A] rounded-xl text-xs font-bold transition-colors flex-1 sm:flex-initial whitespace-nowrap"
            >
              <ExternalLink size={14} />
              Abrir formulario
            </a>
            <button
              type="button"
              onClick={copyPublicLink}
              className="flex items-center justify-center gap-2 px-4 py-2.5 bg-violet-50 hover:bg-violet-100 text-violet-800 rounded-xl text-xs font-bold transition-all flex-1 sm:flex-initial whitespace-nowrap cursor-pointer"
            >
              {copiedLink ? <Check size={14} /> : <Copy size={14} />}
              {copiedLink ? 'Enlace copiado' : 'Copiar link para compartir'}
            </button>
          </div>
        </div>

        {filteredOrders.length === 0 ? (
          <div className="py-10 sm:py-14 px-4 text-center rounded-3xl sm:rounded-[28px] border-2 border-dashed border-slate-200 bg-slate-50/50 space-y-3">
            <ShoppingBag size={36} className="mx-auto text-slate-300" />
            <p className="text-sm font-black text-[#0F172A]">
              No hay pedidos ingresados en {selectedMonth}
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Comparte el formulario de contratación con tus clientes o registra un pedido manualmente.
            </p>
            <div className="pt-1 flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => setIsModalOpen(true)}
                className="w-full sm:w-auto px-5 py-2.5 bg-violet-700 hover:bg-violet-800 text-white rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer"
              >
                Registrar Pedido Manual
              </button>
              <button
                type="button"
                onClick={copyPublicLink}
                className="w-full sm:w-auto px-5 py-2.5 bg-white border border-slate-300 hover:border-violet-400 text-[#0F172A] rounded-xl text-xs font-bold cursor-pointer"
              >
                Copiar Link
              </button>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-2xl overflow-hidden">
            {filteredOrders.map((order) => (
              <div
                key={order.id}
                className="p-5 md:p-6 hover:bg-slate-50/60 transition-colors bg-white flex flex-col lg:flex-row lg:items-center justify-between gap-5"
              >
                <div className="flex items-start gap-4 min-w-0">
                  <div className="w-11 h-11 rounded-2xl bg-violet-50 text-violet-700 border border-violet-100 flex items-center justify-center font-black text-base shrink-0">
                    {(order.clientName || 'C').charAt(0).toUpperCase()}
                  </div>
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h4 className="font-black text-base text-[#0F172A] tracking-tight">
                        {order.clientName}
                      </h4>
                      {order.clientCompany && (
                        <span className="text-xs font-semibold text-slate-500">
                          · {order.clientCompany}
                        </span>
                      )}
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                          order.status === 'Pagado'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {order.status || 'Pendiente'}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 font-medium">
                      {order.month} ({order.quarter}) · {order.items?.length || 0}{' '}
                      {(order.items?.length || 0) === 1 ? 'servicio' : 'servicios'}
                      {order.createdAt && ` · ${new Date(order.createdAt).toLocaleDateString()}`}
                      {order.clientPhone && ` · ${order.clientPhone}`}
                      {order.clientEmail && ` · ${order.clientEmail}`}
                    </p>

                    <p className="text-xs font-bold text-[#0F172A] tabular-nums">
                      {(order.items || [])
                        .map(
                          (item) =>
                            `${item.quantity}× ${item.serviceName} ($${Number(item.unitPrice || 0).toLocaleString()})`
                        )
                        .join(' · ')}
                    </p>

                    {order.notes && (
                      <p className="text-xs text-slate-500 italic">Nota: &ldquo;{order.notes}&rdquo;</p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3 sm:gap-5 border-t lg:border-t-0 pt-4 lg:pt-0 border-slate-100 shrink-0">
                  <div className="text-left lg:text-right">
                    <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      Monto Total
                    </p>
                    <p className="text-xl sm:text-2xl font-black text-[#0F172A] tabular-nums tracking-tight">
                      ${Number(order.totalAmount || 0).toLocaleString()}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const nextStatus = order.status === 'Pagado' ? 'Pendiente' : 'Pagado';
                        onUpdateOrder({ ...order, status: nextStatus });
                        toast.success(`Pedido marcado como ${nextStatus}`);
                      }}
                      className={`px-3.5 sm:px-4 py-2.5 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all whitespace-nowrap cursor-pointer ${
                        order.status === 'Pagado'
                          ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          : 'bg-emerald-600 text-white hover:bg-emerald-700'
                      }`}
                    >
                      {order.status === 'Pagado' ? 'Marcar Pendiente' : 'Aprobar Pago'}
                    </button>

                    <button
                      type="button"
                      onClick={() => setOrderToDelete(order)}
                      className="p-2.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer"
                      title="Eliminar pedido"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal: Nuevo Pedido */}
      <AnimatePresence>
        {isModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-[#0F172A]/80 backdrop-blur-sm"
            onClick={() => setIsModalOpen(false)}
          >
            <motion.div
              initial={{ scale: 0.95, y: 16 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 16 }}
              className="bg-white w-full max-w-2xl max-h-[92dvh] rounded-3xl sm:rounded-[32px] overflow-hidden shadow-2xl flex flex-col border border-slate-100"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-4 sm:p-6 md:p-8 border-b border-slate-100 flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3 sm:gap-3.5 min-w-0">
                  <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-violet-700 text-white flex items-center justify-center font-black shrink-0">
                    <Plus size={20} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base sm:text-xl font-black text-[#0F172A] tracking-tight truncate">
                      Registrar Pedido de Cliente Único
                    </h3>
                    <p className="text-xs text-slate-500 font-bold uppercase tracking-wider">
                      {selectedMonth} · {activeQuarter}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="p-2 hover:bg-slate-100 rounded-xl text-slate-500 transition-colors cursor-pointer shrink-0"
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleSubmitOrder} className="p-4 sm:p-6 md:p-8 overflow-y-auto flex-1 space-y-5 sm:space-y-6 custom-scrollbar">
                {/* Client mode switcher */}
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <label className="text-xs font-black text-slate-600 uppercase tracking-wider">
                      Quién realiza el pedido
                    </label>
                    <div className="flex bg-slate-100 p-1 rounded-xl w-full sm:w-auto">
                      <button
                        type="button"
                        onClick={() => setClientMode('external')}
                        className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          clientMode === 'external' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-slate-600'
                        }`}
                      >
                        Cliente Nuevo / Externo
                      </button>
                      <button
                        type="button"
                        onClick={() => setClientMode('existing')}
                        className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          clientMode === 'existing' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-slate-600'
                        }`}
                      >
                        Cuenta Existente
                      </button>
                    </div>
                  </div>

                  {clientMode === 'existing' ? (
                    <select
                      value={formClientId}
                      onChange={(e) => setFormClientId(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-sm font-bold text-[#0F172A] focus:outline-none focus:border-violet-600"
                    >
                      <option value="">Seleccionar cliente...</option>
                      {clients.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name || c.fantasyName}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        required={clientMode === 'external'}
                        value={formExternalName}
                        onChange={(e) => setFormExternalName(e.target.value)}
                        placeholder="Nombre completo *"
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm font-semibold text-[#0F172A] focus:outline-none focus:border-violet-600"
                      />
                      <input
                        type="text"
                        value={formExternalCompany}
                        onChange={(e) => setFormExternalCompany(e.target.value)}
                        placeholder="Inmobiliaria / Empresa"
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm font-semibold text-[#0F172A] focus:outline-none focus:border-violet-600"
                      />
                      <input
                        type="tel"
                        value={formExternalPhone}
                        onChange={(e) => setFormExternalPhone(e.target.value)}
                        placeholder="WhatsApp / Teléfono"
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm font-semibold text-[#0F172A] focus:outline-none focus:border-violet-600"
                      />
                      <input
                        type="email"
                        value={formExternalEmail}
                        onChange={(e) => setFormExternalEmail(e.target.value)}
                        placeholder="Email de contacto"
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm font-semibold text-[#0F172A] focus:outline-none focus:border-violet-600"
                      />
                    </div>
                  )}
                </div>

                {/* Service Picker */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-black text-slate-600 uppercase tracking-wider">
                      Servicios de Contable (Servicios y Acuerdos)
                    </label>
                    <span className="text-xs text-violet-700 font-bold tabular-nums">
                      {services.length} disponibles
                    </span>
                  </div>

                  {services.length === 0 ? (
                    <div className="p-6 rounded-2xl border border-dashed border-slate-300 text-center text-xs text-slate-600">
                      Aún no creaste servicios en Contable → Servicios y Acuerdos.
                    </div>
                  ) : (
                    <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                      {services.map((s) => {
                        const isSelected = formSelectedServices[s.id] !== undefined;
                        const qty = formSelectedServices[s.id] || 1;
                        const price = Number(s.price ?? s.basePrice ?? 0);

                        return (
                          <div
                            key={s.id}
                            className={`p-3 sm:p-4 rounded-2xl border transition-all flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 sm:gap-4 ${
                              isSelected ? 'bg-violet-50/50 border-violet-300' : 'bg-white border-slate-200'
                            }`}
                          >
                            <label className="flex items-center gap-3 min-w-0 cursor-pointer flex-1">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => handleToggleService(s.id)}
                                className="w-5 h-5 rounded text-violet-600 focus:ring-violet-500 cursor-pointer shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-[#0F172A] truncate">{s.name}</p>
                                <p className="text-xs font-semibold text-violet-700 tabular-nums">
                                  ${price.toLocaleString()} por unidad
                                </p>
                              </div>
                            </label>

                            {isSelected && (
                              <div className="flex items-center gap-2 shrink-0 ml-auto">
                                <span className="text-[11px] font-bold text-slate-500 uppercase">Cant:</span>
                                <input
                                  type="number"
                                  min="1"
                                  max="99"
                                  value={qty}
                                  onChange={(e) => handleQuantityChange(s.id, Number(e.target.value))}
                                  className="w-16 bg-white border border-slate-300 rounded-xl px-2 py-1 text-xs font-black text-center tabular-nums"
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2 space-y-1.5">
                    <label className="text-xs font-black text-slate-600 uppercase tracking-wider">
                      Notas o requerimientos
                    </label>
                    <textarea
                      rows={2}
                      value={formNotes}
                      onChange={(e) => setFormNotes(e.target.value)}
                      placeholder="Detalles adicionales del pedido..."
                      className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-3.5 text-xs font-semibold text-[#0F172A] focus:outline-none focus:border-violet-600 resize-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-black text-slate-600 uppercase tracking-wider">
                      Estado inicial
                    </label>
                    <select
                      value={formStatus}
                      onChange={(e) => setFormStatus(e.target.value as 'Pendiente' | 'Pagado')}
                      className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-3.5 py-3 text-sm font-bold text-[#0F172A] focus:outline-none focus:border-violet-600"
                    >
                      <option value="Pendiente">Pendiente de cobro</option>
                      <option value="Pagado">Ya Pagado</option>
                    </select>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="text-[10px] font-black text-slate-500 uppercase tracking-wider">
                      Total del Pedido
                    </p>
                    <p className="text-2xl sm:text-3xl font-black text-[#0F172A] tabular-nums tracking-tight">
                      ${calculateSubtotal().toLocaleString()}
                    </p>
                  </div>
                  <button
                    type="submit"
                    className="w-full sm:w-auto px-7 py-3.5 bg-violet-700 hover:bg-violet-800 text-white rounded-2xl text-xs font-black uppercase tracking-wider shadow-lg shadow-violet-200 transition-all cursor-pointer"
                  >
                    Guardar Pedido
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal: Vista de Ejemplo interactiva del Formulario que se comparte */}
      <AnimatePresence>
        {isPreviewOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-[#0F172A]/80 backdrop-blur-sm"
            onClick={() => setIsPreviewOpen(false)}
          >
            <motion.div
              initial={{ scale: 0.95, y: 16 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 16 }}
              className="bg-white w-full max-w-5xl max-h-[92dvh] rounded-3xl sm:rounded-[32px] overflow-hidden shadow-2xl flex flex-col border border-slate-200"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 sm:px-6 py-4 bg-[#0F172A] text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-black tracking-tight">
                    Vista Previa del Formulario Compartido
                  </h3>
                  <p className="text-[11px] sm:text-xs text-slate-300 font-mono truncate max-w-[260px] sm:max-w-md">{publicFormUrl}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
                  <button
                    type="button"
                    onClick={copyPublicLink}
                    className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold transition-colors flex-1 sm:flex-initial whitespace-nowrap cursor-pointer"
                  >
                    {copiedLink ? <Check size={14} /> : <Copy size={14} />}
                    {copiedLink ? 'Enlace copiado' : 'Copiar link'}
                  </button>
                  <a
                    href="/pedir-servicios"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-colors flex-1 sm:flex-initial whitespace-nowrap"
                  >
                    <ExternalLink size={14} />
                    Abrir página real
                  </a>
                  <button
                    type="button"
                    onClick={() => setIsPreviewOpen(false)}
                    className="p-2 hover:bg-white/10 rounded-xl text-slate-300 transition-colors cursor-pointer shrink-0"
                    aria-label="Cerrar vista previa"
                  >
                    <X size={20} />
                  </button>
                </div>
              </div>

              <div className="overflow-y-auto flex-1 custom-scrollbar">
                <PublicServiceOrderView
                  isPreview
                  previewServices={services}
                  defaultQuarter={activeQuarter}
                  defaultMonth={selectedMonth}
                />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal: Confirmación de Eliminación de Pedido */}
      <AnimatePresence>
        {orderToDelete && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/80 backdrop-blur-sm"
            onClick={() => {
              if (!isDeletingOrder) setOrderToDelete(null);
            }}
          >
            <motion.div
              initial={{ scale: 0.95, y: 12 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 12 }}
              className="bg-white w-full max-w-md rounded-3xl p-6 sm:p-7 shadow-2xl border border-slate-100 space-y-5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                  <AlertTriangle size={22} />
                </div>
                <div className="min-w-0 space-y-1">
                  <h3 className="text-lg font-black text-[#0F172A] tracking-tight">
                    Confirmar eliminación
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    ¿Seguro que deseas eliminar el pedido de{' '}
                    <span className="font-bold text-[#0F172A]">{orderToDelete.clientName}</span>? Esta acción también lo quitará de Cobranzas y no se puede deshacer.
                  </p>
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#0F172A] truncate">
                    {orderToDelete.month} · {orderToDelete.quarter || activeQuarter}
                  </p>
                  <p className="text-[11px] text-slate-500 truncate">
                    {orderToDelete.items?.length || 0}{' '}
                    {(orderToDelete.items?.length || 0) === 1 ? 'servicio' : 'servicios'}
                  </p>
                </div>
                <p className="text-lg font-black text-rose-600 tabular-nums shrink-0">
                  ${Number(orderToDelete.totalAmount || 0).toLocaleString()}
                </p>
              </div>

              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={isDeletingOrder}
                  onClick={() => setOrderToDelete(null)}
                  className="px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={isDeletingOrder}
                  onClick={handleConfirmDeleteOrder}
                  className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg shadow-rose-200 cursor-pointer disabled:opacity-50"
                >
                  {isDeletingOrder ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                  Confirmar Eliminación
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
