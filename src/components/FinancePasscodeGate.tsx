import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';

interface FinancePasscodeGateProps {
  onUnlock: () => void;
}

export const FinancePasscodeGate: React.FC<FinancePasscodeGateProps> = ({ onUnlock }) => {
  const [financePasscode, setFinancePasscode] = useState('');
  const [financePasscodeError, setFinancePasscodeError] = useState(false);

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] p-3 sm:p-6">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="bg-[#0F172A] text-white p-6 sm:p-10 rounded-3xl sm:rounded-[40px] shadow-2xl max-w-md w-full text-center border border-slate-800 space-y-6 relative overflow-hidden"
      >
        <div className="w-20 h-20 bg-blue-600/20 text-blue-400 border border-blue-500/30 rounded-3xl mx-auto flex items-center justify-center shadow-lg">
          <ShieldCheck size={40} />
        </div>

        <div>
          <span className="text-[9px] font-black uppercase tracking-[0.3em] text-blue-400 bg-blue-500/10 px-3.5 py-1 rounded-full border border-blue-500/20">
            ACCESO PROTEGIDO
          </span>
          <h3 className="text-2xl font-black italic uppercase tracking-tight mt-3">Módulo Contable</h3>
          <p className="text-xs text-slate-400 mt-2 font-medium leading-relaxed">
            Ingresa el código de seguridad de 8 dígitos para acceder a la gestión contable y financiera.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (financePasscode.trim() === '25112605') {
              sessionStorage.setItem('finance_unlocked', 'true');
              setFinancePasscodeError(false);
              setFinancePasscode('');
              onUnlock();
              toast.success('Acceso contable concedido');
            } else {
              setFinancePasscodeError(true);
              toast.error('Código de acceso incorrecto');
            }
          }}
          className="space-y-4 pt-2"
        >
          <div className="relative">
            <input
              type="password"
              maxLength={8}
              value={financePasscode}
              onChange={(e) => {
                setFinancePasscode(e.target.value);
                if (financePasscodeError) setFinancePasscodeError(false);
              }}
              placeholder="••••••••"
              className={`w-full bg-slate-900 border-2 rounded-2xl px-5 py-4 text-center font-mono font-bold text-2xl tracking-[0.4em] text-white outline-none transition-all placeholder:text-slate-600 ${
                financePasscodeError ? 'border-red-500 ring-4 ring-red-500/20' : 'border-slate-800 focus:border-blue-500'
              }`}
              autoFocus
            />
          </div>

          {financePasscodeError && (
            <p className="text-xs text-red-400 font-bold uppercase tracking-wider">Código de acceso incorrecto</p>
          )}

          <button
            type="submit"
            className="w-full py-4 bg-blue-600 hover:bg-blue-500 text-white font-black text-xs uppercase tracking-[0.2em] rounded-2xl transition-all shadow-lg shadow-blue-600/30 italic cursor-pointer"
          >
            Verificar Código
          </button>
        </form>
      </motion.div>
    </div>
  );
};
