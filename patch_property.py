import re

with open('src/components/PropertyModule.tsx', 'r') as f:
    content = f.read()

# 1. Add docLinkState
state_pattern = r"(const \[docReadyState, setDocReadyState\] = useState\(false\);)"
content = re.sub(state_pattern, r"\1\n  const [docLinkState, setDocLinkState] = useState('');", content)

# 2. Update setDocumentingChecklist to also set docLinkState
click_pattern = r"(setDocumentingChecklist\(typedKey\);\n\s*setDocReadyState\(value\);)"
content = re.sub(click_pattern, r"\1\n                            setDocLinkState(property.checklistLinks?.[typedKey] || '');", content)

# 3. Replace the form content
form_pattern = r"(<form onSubmit=\{\(e\) => \{.*?\n\s*e\.preventDefault\(\);\n\s*onUpdate\(\{.*?\n\s*\.\.\.property,\n\s*checklist: \{.*?\n\s*\.\.\.property\.checklist,\n\s*\[documentingChecklist as keyof Property\['checklist'\]\]: docReadyState\n\s*\}\n\s*\}\);\n\s*setDocumentingChecklist\(null\);\n\s*\}\} className=\"space-y-6 flex-1 overflow-y-auto px-1 custom-scrollbar\">\n\s*<label className=\"flex items-center gap-4 bg-slate-50 p-5 rounded-3xl border-2 border-slate-100 cursor-pointer group hover:bg-slate-100 transition-all\">\n\s*<input\n\s*type=\"checkbox\"\n\s*checked=\{docReadyState\}\n\s*onChange=\{\(e\) => setDocReadyState\(e\.target\.checked\)\}\n\s*className=\"w-6 h-6 rounded-lg border-slate-300 text-blue-600 focus:ring-blue-500\"\n\s*/>\n\s*<span className=\"text-\[11px\] font-black text-\[#0F172A\] uppercase tracking-widest opacity-70 group-hover:opacity-100 italic\">Validar Pieza como Producida</span>\n\s*</label>\n\s*<div className=\"flex gap-4 mt-6\">\n\s*<button type=\"submit\" className=\"flex-1 py-5 bg-\[#0F172A\] text-white rounded-\[24px\] font-black uppercase tracking-widest text-\[10px\] hover:bg-blue-600 transition-all shadow-xl shadow-slate-200 active:scale-95\">\n\s*Guardar Gestión\n\s*</button>\n\s*</div>\n\s*</form>)"

new_form = """<form onSubmit={(e) => {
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
              </form>"""

content = re.sub(form_pattern, new_form, content, flags=re.DOTALL)

with open('src/components/PropertyModule.tsx', 'w') as f:
    f.write(content)
