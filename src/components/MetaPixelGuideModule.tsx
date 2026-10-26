import React, { useState } from 'react';
import { toast } from 'sonner';
import { 
  Megaphone, Star, Globe, Code, Copy, Check, Terminal, ShieldCheck, 
  CheckCircle2, Sparkles, HelpCircle, ArrowRight, FileText, ExternalLink, Activity
} from 'lucide-react';

export const MetaPixelGuideModule: React.FC = () => {
  const [copiedSection, setCopiedSection] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'pixel' | 'reviews'>('pixel');

  const copyToClipboard = (text: string, sectionKey: string) => {
    navigator.clipboard.writeText(text);
    setCopiedSection(sectionKey);
    toast.success('¡Código copiado al portapapeles!');
    setTimeout(() => setCopiedSection(null), 2500);
  };

  const basePixelCode = `<script>
  !function(f,b,e,v,n,t,s){
    if(f.fbq)return;n=f.fbq=function(){n.callMethod?
    n.callMethod.apply(n,arguments):n.queue.push(arguments)};
    if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
    n.queue=[];t=b.createElement(e);t.async=!0;
    t.src=v;s=b.getElementsByTagName(e)[0];
    s.parentNode.insertBefore(t,s)}(window,document,'script',
    'https://connect.facebook.net/en_US/fbevents.js');
  fbq('init', 'YOUR_PIXEL_ID');   // <<< REEMPLAZA con tu ID
  fbq('track', 'PageView');
</script>`;

  const advancedMatchingCode = `<script>
  fbq('init', 'YOUR_PIXEL_ID', {
    em: 'email@example.com',        // email (hasheado automáticamente)
    ph: '1234567890',              // teléfono
    fn: 'Juan',                     // nombre
    ln: 'Pérez'                     // apellido
  });
</script>`;

  const eventFormCode = `// Ejemplo: al enviar el formulario de calificación
document.querySelector('#leadForm').addEventListener('submit', function(e){
  e.preventDefault();               // si gestionas vía AJAX
  const data = new FormData(this);
  const payload = {
    property_id: 'PROP123',
    budget: data.get('budget'),
    financing: data.get('financing'),
    timeline: data.get('timeline'),
    currency: 'EUR'
  };
  // Evento Lead con parámetros personalizados
  fbq('track', 'Lead', payload);
  
  // Advanced Matching con email/phone
  fbq('init', 'YOUR_PIXEL_ID', {
    em: data.get('email'),
    ph: data.get('whatsapp')
  });
  
  // Enviar datos al backend después (fetch/AJAX)
  fetch('/lead', {method:'POST',body:JSON.stringify(Object.fromEntries(data))});
});`;

  const jsonLdCode = `<script type="application/ld+json">
{
  "@context": "https://schema.org/",
  "@type": "RealEstateAgent",
  "name": "Estudio Inmobiliario",
  "aggregateRating": {
    "@type": "AggregateRating",
    "ratingValue": "4.9",
    "reviewCount": "128"
  }
}
</script>`;

  return (
    <div className="space-y-8 max-w-7xl mx-auto pb-20">
      {/* Header Banner */}
      <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 rounded-[32px] p-8 md:p-12 text-white shadow-xl relative overflow-hidden">
        <div className="absolute right-0 top-0 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 space-y-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 text-[10px] font-black uppercase tracking-widest">
            <Sparkles size={14} /> Guía de Integración Técnica y Publicitaria
          </div>
          <h1 className="text-3xl md:text-5xl font-black uppercase tracking-tight italic">
            Meta Pixel & Reseñas de <span className="text-indigo-400">Google</span>
          </h1>
          <p className="text-slate-300 text-sm md:text-base max-w-3xl leading-relaxed">
            Instrucciones técnicas avanzadas y especificaciones para optimizar tu funnel inmobiliario con Meta Ads, eventos personalizados y autoridad social validada por Google.
          </p>

          <div className="flex flex-wrap gap-3 pt-4">
            <button
              onClick={() => setActiveTab('pixel')}
              className={`px-6 py-3 rounded-2xl text-xs font-black uppercase tracking-widest transition-all flex items-center gap-2 cursor-pointer ${
                activeTab === 'pixel' ? 'bg-indigo-600 text-white shadow-lg' : 'bg-white/10 text-slate-300 hover:bg-white/20'
              }`}
            >
              <Terminal size={16} /> Configuración Meta Pixel
            </button>
            <button
              onClick={() => setActiveTab('reviews')}
              className={`px-6 py-3 rounded-2xl text-xs font-black uppercase tracking-widest transition-all flex items-center gap-2 cursor-pointer ${
                activeTab === 'reviews' ? 'bg-indigo-600 text-white shadow-lg' : 'bg-white/10 text-slate-300 hover:bg-white/20'
              }`}
            >
              <Star size={16} /> Reseñas & Badges de Google
            </button>
          </div>
        </div>
      </div>

      {activeTab === 'pixel' ? (
        <div className="space-y-10">
          {/* Section 1: Intro */}
          <div className="bg-white rounded-[32px] p-8 border border-slate-200 shadow-sm space-y-6">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-indigo-50 text-indigo-600 rounded-2xl">
                <Terminal size={24} />
              </div>
              <div>
                <h2 className="text-xl font-black text-[#0F172A] uppercase italic">
                  Configuración detallada del Meta Pixel para tu Funnel Inmobiliario
                </h2>
                <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">
                  Parámetros y eventos clave para optimizar la entrega de anuncios y medir conversiones
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-black uppercase tracking-wider text-[10px]">
                    <th className="p-4">Evento</th>
                    <th className="p-4">Cuándo dispararlo</th>
                    <th className="p-4">Parámetros recomendados</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  <tr>
                    <td className="p-4 font-black text-indigo-600">PageView</td>
                    <td className="p-4 text-slate-700">Cada carga de cualquier página del funnel</td>
                    <td className="p-4 font-mono text-[11px] text-slate-600 bg-slate-50 rounded-lg">{'{"content_name":"Landing","content_category":"propiedad"}'}</td>
                  </tr>
                  <tr>
                    <td className="p-4 font-black text-indigo-600">ViewContent</td>
                    <td className="p-4 text-slate-700">Cuando el usuario vea la landing page (hero) o la ficha</td>
                    <td className="p-4 font-mono text-[11px] text-slate-600 bg-slate-50 rounded-lg">{'{"property_id":"PROP123","price":250000,"currency":"EUR"}'}</td>
                  </tr>
                  <tr>
                    <td className="p-4 font-black text-indigo-600">Search</td>
                    <td className="p-4 text-slate-700">Al hacer clic en “Quiero más info” → lleva al formulario</td>
                    <td className="p-4 font-mono text-[11px] text-slate-600 bg-slate-50 rounded-lg">{'{"property_id":"PROP123","search_term":"casa centro"}'}</td>
                  </tr>
                  <tr>
                    <td className="p-4 font-black text-indigo-600">AddToCart (simulado)</td>
                    <td className="p-4 text-slate-700">Cuando el usuario muestre interés fuerte (ej. click en “Descargar brochure”)</td>
                    <td className="p-4 font-mono text-[11px] text-slate-600 bg-slate-50 rounded-lg">{'{"property_id":"PROP123","value":250000}'}</td>
                  </tr>
                  <tr>
                    <td className="p-4 font-black text-indigo-600">Lead</td>
                    <td className="p-4 text-slate-700">Al enviar el formulario de calificación</td>
                    <td className="p-4 font-mono text-[11px] text-slate-600 bg-slate-50 rounded-lg">{'{"property_id":"PROP123","budget":"...","financing":"...","timeline":"..."}'}</td>
                  </tr>
                  <tr>
                    <td className="p-4 font-black text-indigo-600">CompleteRegistration</td>
                    <td className="p-4 text-slate-700">Cuando el usuario agenda una visita o confirma su WhatsApp</td>
                    <td className="p-4 font-mono text-[11px] text-slate-600 bg-slate-50 rounded-lg">{'{"property_id":"PROP123","appointment_date":"2026-11-05"}'}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Step 1 & 2 & 3: Code Snippets */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* Snippet 1 */}
            <div className="bg-white rounded-[32px] p-8 border border-slate-200 shadow-sm space-y-4 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="px-3 py-1 bg-indigo-50 text-indigo-700 rounded-full text-[10px] font-black uppercase tracking-wider">Paso 1</span>
                  <button
                    onClick={() => copyToClipboard(basePixelCode, 'base')}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer"
                  >
                    {copiedSection === 'base' ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                    {copiedSection === 'base' ? '¡Copiado!' : 'Copiar Script'}
                  </button>
                </div>
                <h3 className="text-base font-black text-[#0F172A] uppercase italic">Insertar el script base en el &lt;head&gt;</h3>
                <p className="text-xs text-slate-500 font-medium">
                  Debe colocarse una sola vez en el encabezado de todas las páginas de tu embudo de ventas.
                </p>
              </div>
              <div className="bg-slate-900 rounded-2xl p-4 overflow-x-auto text-slate-200 font-mono text-xs">
                <pre>{basePixelCode}</pre>
              </div>
            </div>

            {/* Snippet 2 */}
            <div className="bg-white rounded-[32px] p-8 border border-slate-200 shadow-sm space-y-4 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="px-3 py-1 bg-indigo-50 text-indigo-700 rounded-full text-[10px] font-black uppercase tracking-wider">Paso 2</span>
                  <button
                    onClick={() => copyToClipboard(advancedMatchingCode, 'matching')}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer"
                  >
                    {copiedSection === 'matching' ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                    {copiedSection === 'matching' ? '¡Copiado!' : 'Copiar Script'}
                  </button>
                </div>
                <h3 className="text-base font-black text-[#0F172A] uppercase italic">Configurar Advanced Matching</h3>
                <p className="text-xs text-slate-500 font-medium">
                  Permite a Meta vincular la visita con información del cliente de forma segura (hasheada).
                </p>
              </div>
              <div className="bg-slate-900 rounded-2xl p-4 overflow-x-auto text-slate-200 font-mono text-xs">
                <pre>{advancedMatchingCode}</pre>
              </div>
            </div>
          </div>

          {/* Snippet 3: Event handler */}
          <div className="bg-white rounded-[32px] p-8 border border-slate-200 shadow-sm space-y-6">
            <div className="flex items-center justify-between">
              <div className="space-y-1">
                <span className="px-3 py-1 bg-indigo-50 text-indigo-700 rounded-full text-[10px] font-black uppercase tracking-wider">Paso 3</span>
                <h3 className="text-lg font-black text-[#0F172A] uppercase italic pt-2">Disparar Eventos con Datos Dinámicos del Formulario</h3>
                <p className="text-xs text-slate-500 font-medium">
                  Ejemplo de código JavaScript para capturar datos del formulario de calificación al enviarlo y reportarlo a Meta.
                </p>
              </div>
              <button
                onClick={() => copyToClipboard(eventFormCode, 'event')}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black uppercase tracking-wider transition-all shadow-md cursor-pointer shrink-0"
              >
                {copiedSection === 'event' ? <Check size={16} /> : <Copy size={16} />}
                {copiedSection === 'event' ? '¡Copiado!' : 'Copiar Código JS'}
              </button>
            </div>
            <div className="bg-slate-900 rounded-2xl p-6 overflow-x-auto text-slate-200 font-mono text-xs leading-relaxed">
              <pre>{eventFormCode}</pre>
            </div>
          </div>

          {/* Best Practices */}
          <div className="bg-white rounded-[32px] p-8 border border-slate-200 shadow-sm space-y-6">
            <h3 className="text-lg font-black text-[#0F172A] uppercase italic">Buenas Prácticas & Recomendaciones para Meta Ads</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="p-6 bg-slate-50 rounded-2xl border border-slate-100 space-y-2">
                <div className="w-8 h-8 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center font-black">1</div>
                <h4 className="text-xs font-black uppercase text-slate-800">Nombres consistentes</h4>
                <p className="text-xs text-slate-500 leading-relaxed">Usa siempre <code className="text-indigo-600 font-bold">property_id</code> con el mismo formato (ej. <code className="bg-white px-1.5 py-0.5 rounded border">PROP123</code>).</p>
              </div>
              <div className="p-6 bg-slate-50 rounded-2xl border border-slate-100 space-y-2">
                <div className="w-8 h-8 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center font-black">2</div>
                <h4 className="text-xs font-black uppercase text-slate-800">Moneda obligatoria</h4>
                <p className="text-xs text-slate-500 leading-relaxed">Incluye siempre <code className="text-indigo-600 font-bold">currency</code> (<code className="bg-white px-1.5 py-0.5 rounded border">'EUR'</code> o <code className="bg-white px-1.5 py-0.5 rounded border">'USD'</code>).</p>
              </div>
              <div className="p-6 bg-slate-50 rounded-2xl border border-slate-100 space-y-2">
                <div className="w-8 h-8 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center font-black">3</div>
                <h4 className="text-xs font-black uppercase text-slate-800">No duplicar eventos</h4>
                <p className="text-xs text-slate-500 leading-relaxed">Cada acción del usuario debe disparar un solo evento para evitar sesgos de atribución en el algoritmo.</p>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-10">
          {/* Section 2: Google Reviews */}
          <div className="bg-white rounded-[32px] p-8 border border-slate-200 shadow-sm space-y-6">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-amber-50 text-amber-600 rounded-2xl">
                <Star size={24} />
              </div>
              <div>
                <h2 className="text-xl font-black text-[#0F172A] uppercase italic">
                  ¿Puedo usar “mini-testimonios / badges” con reseñas de Google?
                </h2>
                <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">
                  Autoridad social y contenido fiable reconocido por Meta y Google
                </p>
              </div>
            </div>

            <p className="text-sm font-medium text-slate-600 leading-relaxed">
              <strong>Sí.</strong> Incluir reseñas de Google (Google My Business) o “Google Reviews” dentro de la ficha de la propiedad o landing le da mayor autoridad social y, al estar bajo el dominio de Google, ayuda a que el algoritmo de Meta lo reconozca como contenido fiable.
            </p>

            <div className="overflow-x-auto pt-4">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-black uppercase tracking-wider text-[10px]">
                    <th className="p-4 w-16 text-center">Paso</th>
                    <th className="p-4">Acción</th>
                    <th className="p-4">Comentario técnico</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  <tr>
                    <td className="p-4 text-center font-black text-amber-600">a</td>
                    <td className="p-4 text-slate-800 font-bold">Obtén el widget de reseñas de Google</td>
                    <td className="p-4 text-slate-600">En G-Business → “Sitio web” → “Obtener reseñas” → <strong>HTML embed</strong>.</td>
                  </tr>
                  <tr>
                    <td className="p-4 text-center font-black text-amber-600">b</td>
                    <td className="p-4 text-slate-800 font-bold">Inserta el snippet en la sección social proof</td>
                    <td className="p-4 text-slate-600">Colócalo después de los iconos de atributos (ubicación, metros cuadrados...) para visibilidad óptima.</td>
                  </tr>
                  <tr>
                    <td className="p-4 text-center font-black text-amber-600">c</td>
                    <td className="p-4 text-slate-800 font-bold">Ajusta el estilo (ancho máximo = 100%)</td>
                    <td className="p-4 text-slate-600">Usa CSS personalizado; el HTML de Google es "sandboxed", por lo que no afectará a tu pixel.</td>
                  </tr>
                  <tr>
                    <td className="p-4 text-center font-black text-amber-600">d</td>
                    <td className="p-4 text-slate-800 font-bold">Añade badges de certificación (Opcional)</td>
                    <td className="p-4 text-slate-600">Coloca imágenes PNG/SVG (“Google Partner”, “Verified Listing”) junto a la reseña.</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="p-5 bg-amber-50/70 border border-amber-200 rounded-2xl text-amber-900 text-xs font-bold space-y-2">
              <p className="flex items-center gap-2 font-black text-amber-800 uppercase tracking-wide">
                <Star size={16} /> Importante sobre Pixel & Interacciones
              </p>
              <p className="leading-relaxed">
                El widget de Google no necesita ningún píxel adicional; solo añádelo como contenido estático. Sin embargo, cuando un visitante <strong>hace clic</strong> en la reseña o en el botón “Ver más reseñas”, puedes registrar un evento Meta para medir la interacción (<code className="bg-white px-1.5 py-0.5 rounded border">fbq('track', 'Click', {'{target: "google_review"}'});</code>).
              </p>
            </div>
          </div>

          {/* Structured Data JSON-LD */}
          <div className="bg-white rounded-[32px] p-8 border border-slate-200 shadow-sm space-y-6">
            <div className="flex items-center justify-between">
              <div className="space-y-1">
                <span className="px-3 py-1 bg-amber-50 text-amber-700 rounded-full text-[10px] font-black uppercase tracking-wider">SEO & Rich Snippets</span>
                <h3 className="text-lg font-black text-[#0F172A] uppercase italic pt-2">Datos Estructurados (JSON-LD) para Google Reviews</h3>
                <p className="text-xs text-slate-500 font-medium">
                  El código embebido o la implementación manual incluye marcado Schema.org para que Google indexe las valoraciones de tu negocio.
                </p>
              </div>
              <button
                onClick={() => copyToClipboard(jsonLdCode, 'jsonld')}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black uppercase tracking-wider transition-all shadow-md cursor-pointer shrink-0"
              >
                {copiedSection === 'jsonld' ? <Check size={16} /> : <Copy size={16} />}
                {copiedSection === 'jsonld' ? '¡Copiado!' : 'Copiar JSON-LD'}
              </button>
            </div>
            <div className="bg-slate-900 rounded-2xl p-6 overflow-x-auto text-slate-200 font-mono text-xs leading-relaxed">
              <pre>{jsonLdCode}</pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
