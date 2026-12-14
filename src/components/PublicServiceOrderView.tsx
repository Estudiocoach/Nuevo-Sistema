import React, { useEffect, useMemo, useState } from 'react';
import { collection, doc, getDocs, setDoc } from 'firebase/firestore';
import {
  ArrowLeft,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  FileText,
  Loader2,
  Mail,
  Minus,
  Phone,
  Plus,
  Send,
  ShoppingBag,
  User,
} from 'lucide-react';
import { toast } from 'sonner';
import Logo from './ui/Logo';
import { db } from '../services/firebase';
import { FinancialService, Quarter, SingleClientOrder } from '../types';

export interface PublicCatalogService {
  id: string;
  name: string;
  price: number;
  description?: string;
  isPublicActive?: boolean;
}

interface PublicServiceOrderViewProps {
  isPreview?: boolean;
  previewServices?: FinancialService[];
  defaultQuarter?: Quarter;
  defaultMonth?: string;
  onOrderCreated?: (order: SingleClientOrder) => void;
}

const QUARTER_MONTHS: Record<Quarter, string[]> = {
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

function resolveQuarterForMonth(monthName: string): Quarter {
  const idx = ALL_MONTHS.indexOf(monthName);
  if (idx >= 0 && idx <= 2) return 'Q1';
  if (idx >= 3 && idx <= 5) return 'Q2';
  if (idx >= 6 && idx <= 8) return 'Q3';
  if (idx >= 9 && idx <= 11) return 'Q4';
  return 'Q1';
}

function getCurrentCalendarMonthAndQuarter(): { month: string; quarter: Quarter } {
  const monthIdx = new Date().getMonth();
  const month = ALL_MONTHS[monthIdx] || 'Enero';
  return { month, quarter: resolveQuarterForMonth(month) };
}

export const PublicServiceOrderView: React.FC<PublicServiceOrderViewProps> = ({
  isPreview = false,
  previewServices,
  defaultQuarter,
  defaultMonth,
  onOrderCreated,
}) => {
  const initialCalendar = getCurrentCalendarMonthAndQuarter();
  const resolvedDefaultMonth = defaultMonth || initialCalendar.month;
  const resolvedDefaultQuarter =
    defaultQuarter || resolveQuarterForMonth(resolvedDefaultMonth);

  const [services, setServices] = useState<PublicCatalogService[]>(() => {
    if (!previewServices) return [];
    return previewServices
      .filter((s) => s.isPublicActive !== false && (Number(s.price ?? s.basePrice ?? 0) > 0 || s.isPublicActive === true))
      .map((s) => ({
        id: s.id,
        name: s.name,
        price: Number(s.price ?? s.basePrice ?? 0),
        description: s.description || '',
        isPublicActive: s.isPublicActive !== false,
      }));
  });
  const [loadingServices, setLoadingServices] = useState<boolean>(!isPreview);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedMonth, setSelectedMonth] = useState<string>(resolvedDefaultMonth);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [clientName, setClientName] = useState('');
  const [clientCompany, setClientCompany] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedOrder, setSubmittedOrder] = useState<SingleClientOrder | null>(null);

  useEffect(() => {
    if (defaultMonth) {
      setSelectedMonth(defaultMonth);
    }
  }, [defaultMonth]);

  useEffect(() => {
    if (isPreview && previewServices) {
      const activePreview = previewServices.filter((s) => s.isPublicActive !== false);
      setServices(
        activePreview.map((s) => ({
          id: s.id,
          name: s.name,
          price: Number(s.price ?? s.basePrice ?? 0),
          description: s.description || '',
          isPublicActive: s.isPublicActive !== false,
        }))
      );
      setLoadingServices(false);
      return;
    }

    let cancelled = false;
    setLoadingServices(true);
    setLoadError(null);

    getDocs(collection(db, 'public_services'))
      .then((snap) => {
        if (cancelled) return;
        const loaded: PublicCatalogService[] = snap.docs
          .map((d) => {
            const data = d.data() as Record<string, unknown>;
            return {
              id: String(data.id || d.id),
              name: String(data.name || 'Servicio'),
              price: Number(data.price ?? 0),
              description: typeof data.description === 'string' ? data.description : '',
              isPublicActive: data.isPublicActive !== false,
            };
          })
          .filter((s) => s.isPublicActive !== false)
          .sort((a, b) => a.name.localeCompare(b.name, 'es'));

        setServices(loaded);
        setLoadingServices(false);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('Error loading public services catalog:', err);
        setLoadError('No pudimos cargar el catálogo en este momento. Intenta nuevamente.');
        setLoadingServices(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isPreview, previewServices]);

  const activeQuarter = resolveQuarterForMonth(selectedMonth);
  const quarterMonths = QUARTER_MONTHS[resolvedDefaultQuarter] || QUARTER_MONTHS[activeQuarter];
  const monthOptions = isPreview ? quarterMonths : ALL_MONTHS;

  const selectedItems = useMemo(() => {
    return services
      .filter((s) => (quantities[s.id] || 0) > 0)
      .map((s) => ({
        serviceId: s.id,
        serviceName: s.name,
        unitPrice: Number(s.price || 0),
        quantity: quantities[s.id] || 0,
      }));
  }, [services, quantities]);

  const totalAmount = useMemo(() => {
    return selectedItems.reduce((acc, item) => acc + item.unitPrice * item.quantity, 0);
  }, [selectedItems]);

  const totalUnits = useMemo(() => {
    return selectedItems.reduce((acc, item) => acc + item.quantity, 0);
  }, [selectedItems]);

  const updateQuantity = (serviceId: string, delta: number) => {
    setQuantities((prev) => {
      const nextVal = Math.max(0, Math.min(99, (prev[serviceId] || 0) + delta));
      const updated = { ...prev };
      if (nextVal === 0) {
        delete updated[serviceId];
      } else {
        updated[serviceId] = nextVal;
      }
      return updated;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (selectedItems.length === 0) {
      toast.error('Selecciona al menos un servicio para continuar');
      return;
    }
    if (!clientName.trim()) {
      toast.error('Ingresa tu nombre completo');
      return;
    }
    if (!clientPhone.trim() && !clientEmail.trim()) {
      toast.error('Ingresa un WhatsApp o email de contacto');
      return;
    }

    const orderId = `ord-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const newOrder: SingleClientOrder = {
      id: orderId,
      clientId: 'external',
      clientName: clientName.trim().slice(0, 160),
      clientCompany: clientCompany.trim().slice(0, 160),
      clientPhone: clientPhone.trim().slice(0, 64),
      clientEmail: clientEmail.trim().slice(0, 200),
      month: selectedMonth,
      quarter: resolveQuarterForMonth(selectedMonth),
      items: selectedItems.slice(0, 25).map((item) => ({
        serviceId: item.serviceId.slice(0, 128),
        serviceName: item.serviceName.slice(0, 160),
        unitPrice: Math.max(0, Number(item.unitPrice || 0)),
        quantity: Math.max(1, Math.min(99, Math.round(Number(item.quantity || 1)))),
      })),
      totalAmount,
      status: 'Pendiente',
      source: 'public_form',
      notes: notes.trim().slice(0, 1000),
      createdAt: new Date().toISOString(),
    };

    if (isPreview) {
      setSubmittedOrder(newOrder);
      toast.success('Vista previa simulada: no se generó un cobro real');
      return;
    }

    try {
      setIsSubmitting(true);
      await setDoc(doc(db, 'single_client_orders', orderId), newOrder);
      setSubmittedOrder(newOrder);
      onOrderCreated?.(newOrder);
      toast.success('¡Pedido enviado correctamente!');
    } catch (err) {
      console.error('Error submitting public service order:', err);
      toast.error('No se pudo registrar el pedido. Por favor intenta nuevamente.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReset = () => {
    setSubmittedOrder(null);
    setQuantities({});
    setClientName('');
    setClientCompany('');
    setClientPhone('');
    setClientEmail('');
    setNotes('');
  };

  if (submittedOrder) {
    return (
      <div className={isPreview ? 'bg-slate-50 p-6 md:p-8' : 'min-h-screen bg-[#F8FAFC] py-12 px-4 sm:px-6'}>
        <div className="max-w-2xl mx-auto bg-white rounded-3xl border border-slate-200/80 shadow-sm p-8 md:p-10 space-y-6">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <CheckCircle2 size={24} />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                {isPreview ? 'Simulación de confirmación' : 'Solicitud recibida'}
              </p>
              <h2 className="text-2xl font-black text-[#0F172A] tracking-tight">
                Pedido registrado para {submittedOrder.month}
              </h2>
            </div>
          </div>

          <p className="text-sm text-slate-600 leading-relaxed">
            Gracias, <strong className="text-[#0F172A]">{submittedOrder.clientName}</strong>. Recibimos tu selección de servicios a demanda para{' '}
            <strong className="text-[#0F172A]">{submittedOrder.month} ({submittedOrder.quarter})</strong>. Nuestro equipo comercial se comunicará contigo para coordinar el inicio y el pago.
          </p>

          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5 space-y-3">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-500">
              <span>Resumen de servicios</span>
              <span className="tabular-nums">Ref. {submittedOrder.id.slice(0, 14)}</span>
            </div>
            <div className="divide-y divide-slate-200/70">
              {submittedOrder.items.map((item) => (
                <div key={item.serviceId} className="py-2.5 flex items-center justify-between gap-4 text-sm">
                  <span className="font-semibold text-[#0F172A]">
                    <span className="tabular-nums">{item.quantity}x</span> {item.serviceName}
                  </span>
                  <span className="font-bold text-[#0F172A] tabular-nums whitespace-nowrap">
                    ${(item.unitPrice * item.quantity).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
            <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Total estimado</span>
              <span className="text-2xl font-black text-[#0F172A] tabular-nums">
                ${submittedOrder.totalAmount.toLocaleString()}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            {!isPreview && (
              <a
                href="/"
                className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 hover:text-[#0F172A] transition-colors"
              >
                <ArrowLeft size={14} />
                Volver al sitio principal
              </a>
            )}
            <button
              type="button"
              onClick={handleReset}
              className="px-5 py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-bold uppercase tracking-wider transition-colors whitespace-nowrap cursor-pointer"
            >
              Realizar otro pedido
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={isPreview ? 'bg-[#F8FAFC] p-3.5 sm:p-5 md:p-8' : 'min-h-screen bg-[#F8FAFC] text-[#0F172A]'}>
      <div className="max-w-5xl mx-auto px-3 sm:px-6 py-6 sm:py-8 md:py-12 space-y-6 sm:space-y-8">
        {/* Top editorial header */}
        <header className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-slate-200 pb-6">
          <div className="space-y-3 min-w-0">
            {!isPreview && (
              <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                <a href="/" className="inline-flex items-center gap-2 hover:opacity-80 transition-opacity">
                  <Logo className="w-9 h-9" showText variant="dark" />
                </a>
                <span className="text-xs font-semibold text-slate-400">·</span>
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Contratación mensual a demanda
                </span>
              </div>
            )}
            {isPreview && (
              <p className="text-xs font-bold uppercase tracking-wider text-violet-700">
                Estudio Coach · Contratación a demanda
              </p>
            )}
            <h1 className="text-2xl md:text-4xl font-black text-[#0F172A] tracking-tight leading-tight">
              Arma tu pedido de servicios para este mes
            </h1>
            <p className="text-sm text-slate-600 max-w-2xl leading-relaxed">
              Elige exactamente las producciones o piezas de diseño que necesitas contratar este período, sin abono mensual obligatorio.
            </p>
          </div>

          <div className="flex flex-col gap-1.5 w-full md:w-auto shrink-0">
            <label htmlFor="order-month-select" className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Calendar size={13} />
              Mes del pedido ({activeQuarter})
            </label>
            <select
              id="order-month-select"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="w-full md:w-auto bg-white border border-slate-300 rounded-xl px-4 py-2.5 text-sm font-bold text-[#0F172A] focus:outline-none focus:border-violet-600 md:min-w-[200px]"
            >
              {monthOptions.map((m) => (
                <option key={m} value={m}>
                  {m} ({resolveQuarterForMonth(m)})
                </option>
              ))}
            </select>
          </div>
        </header>

        {/* Main 2-column workspace: Catalog left + Order Summary & Contact Form right */}
        <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Catalog Column */}
          <section className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black uppercase tracking-wider text-[#0F172A]">
                1. Catálogo de servicios disponibles
              </h2>
              <span className="text-xs font-semibold text-slate-500 tabular-nums">
                {services.length} {services.length === 1 ? 'opción' : 'opciones'}
              </span>
            </div>

            {loadingServices ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
                <Loader2 size={28} className="mx-auto text-violet-600 animate-spin" />
                <p className="text-sm font-semibold text-slate-600">Cargando servicios disponibles...</p>
              </div>
            ) : loadError ? (
              <div className="bg-white rounded-2xl border border-rose-200 p-8 text-center space-y-2">
                <p className="text-sm font-bold text-rose-700">{loadError}</p>
              </div>
            ) : services.length === 0 ? (
              <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center space-y-2">
                <ShoppingBag size={28} className="mx-auto text-slate-400" />
                <p className="text-sm font-bold text-[#0F172A]">
                  Aún no hay servicios públicos activos
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  {isPreview
                    ? 'Activa el interruptor "Visible en formulario" dentro de Contable → Servicios y Acuerdos para que tus servicios aparezcan aquí.'
                    : 'Este catálogo se está actualizando. Vuelve a intentar en unos minutos o escríbenos directamente.'}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                {services.map((service) => {
                  const qty = quantities[service.id] || 0;
                  const isSelected = qty > 0;
                  return (
                    <div
                      key={service.id}
                      className={`p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                        isSelected ? 'bg-violet-50/40' : 'hover:bg-slate-50/60'
                      }`}
                    >
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <h3 className="text-base font-bold text-[#0F172A]">{service.name}</h3>
                          {isSelected && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-violet-700">
                              <Check size={12} /> Seleccionado
                            </span>
                          )}
                        </div>
                        {service.description ? (
                          <p className="text-xs text-slate-600 leading-relaxed">{service.description}</p>
                        ) : (
                          <p className="text-xs text-slate-500">Servicio individual bajo demanda</p>
                        )}
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-5 shrink-0">
                        <div className="text-left sm:text-right">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Valor unitario
                          </p>
                          <p className="text-lg font-black text-[#0F172A] tabular-nums">
                            ${Number(service.price || 0).toLocaleString()}
                          </p>
                        </div>

                        {qty === 0 ? (
                          <button
                            type="button"
                            onClick={() => updateQuantity(service.id, 1)}
                            className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:border-violet-600 hover:text-violet-700 text-xs font-bold text-[#0F172A] transition-colors whitespace-nowrap cursor-pointer"
                          >
                            + Agregar
                          </button>
                        ) : (
                          <div className="inline-flex items-center rounded-xl border border-violet-300 bg-white overflow-hidden">
                            <button
                              type="button"
                              onClick={() => updateQuantity(service.id, -1)}
                              aria-label={`Quitar uno de ${service.name}`}
                              className="p-2 text-slate-600 hover:bg-slate-100 hover:text-[#0F172A] transition-colors cursor-pointer"
                            >
                              <Minus size={14} />
                            </button>
                            <span className="w-8 text-center text-sm font-black text-[#0F172A] tabular-nums">
                              {qty}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateQuantity(service.id, 1)}
                              aria-label={`Agregar uno más de ${service.name}`}
                              className="p-2 text-slate-600 hover:bg-slate-100 hover:text-[#0F172A] transition-colors cursor-pointer"
                            >
                              <Plus size={14} />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Order Summary + Client Details Column */}
          <aside className="lg:col-span-5 space-y-5 lg:sticky lg:top-6">
            {/* Summary box */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-sm font-black uppercase tracking-wider text-[#0F172A]">
                  2. Tu resumen de pedido
                </h2>
                <span className="text-xs font-bold text-slate-500 tabular-nums">
                  {totalUnits} {totalUnits === 1 ? 'unidad' : 'unidades'}
                </span>
              </div>

              {selectedItems.length === 0 ? (
                <p className="text-xs text-slate-500 py-3">
                  Selecciona uno o más servicios del listado para calcular el importe del mes.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {selectedItems.map((item) => (
                    <div key={item.serviceId} className="flex items-center justify-between gap-3 text-sm">
                      <span className="text-slate-700 font-medium truncate">
                        <strong className="text-[#0F172A] tabular-nums">{item.quantity}x</strong> {item.serviceName}
                      </span>
                      <span className="font-bold text-[#0F172A] tabular-nums whitespace-nowrap">
                        ${(item.unitPrice * item.quantity).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-3 border-t border-slate-200 flex items-baseline justify-between">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Total {selectedMonth}
                  </p>
                </div>
                <p className="text-3xl font-black text-[#0F172A] tabular-nums tracking-tight">
                  ${totalAmount.toLocaleString()}
                </p>
              </div>
            </div>

            {/* Client contact fields */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4">
              <h2 className="text-sm font-black uppercase tracking-wider text-[#0F172A]">
                3. Datos de contacto
              </h2>

              <div className="space-y-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 mb-1 flex items-center gap-1.5">
                    <User size={13} className="text-slate-400" />
                    Nombre completo *
                  </label>
                  <input
                    type="text"
                    required
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Ej. Carolina Méndez"
                    maxLength={120}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-violet-600"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 mb-1 flex items-center gap-1.5">
                    <Building2 size={13} className="text-slate-400" />
                    Inmobiliaria / Empresa
                  </label>
                  <input
                    type="text"
                    value={clientCompany}
                    onChange={(e) => setClientCompany(e.target.value)}
                    placeholder="Ej. Méndez Propiedades"
                    maxLength={120}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-violet-600"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold text-slate-700 mb-1 flex items-center gap-1.5">
                      <Phone size={13} className="text-slate-400" />
                      WhatsApp *
                    </label>
                    <input
                      type="tel"
                      value={clientPhone}
                      onChange={(e) => setClientPhone(e.target.value)}
                      placeholder="+54 9 11..."
                      maxLength={40}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-violet-600"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-700 mb-1 flex items-center gap-1.5">
                      <Mail size={13} className="text-slate-400" />
                      Email *
                    </label>
                    <input
                      type="email"
                      value={clientEmail}
                      onChange={(e) => setClientEmail(e.target.value)}
                      placeholder="nombre@empresa.com"
                      maxLength={120}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-violet-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 mb-1 flex items-center gap-1.5">
                    <FileText size={13} className="text-slate-400" />
                    Comentarios o detalles del pedido
                  </label>
                  <textarea
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Indícanos fechas tentativas, propiedad o requerimientos específicos..."
                    maxLength={800}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-violet-600 resize-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting || selectedItems.length === 0}
                className="w-full flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-violet-700 hover:bg-violet-800 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-black uppercase tracking-wider transition-colors whitespace-nowrap cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    Enviando pedido...
                  </>
                ) : (
                  <>
                    <Send size={15} />
                    {isPreview ? 'Probar envío de ejemplo' : 'Confirmar y enviar pedido'}
                  </>
                )}
              </button>
            </div>
          </aside>
        </form>
      </div>
    </div>
  );
};

export default PublicServiceOrderView;
