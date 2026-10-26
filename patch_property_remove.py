import re

with open('src/components/PropertyModule.tsx', 'r') as f:
    content = f.read()

pattern_to_remove = r"""\s*<div className="flex items-center gap-2">\s*\{property\.expedienteLink \? \(\s*<>\s*<a\s*href=\{property\.expedienteLink\}\s*target="_blank"\s*rel="noopener noreferrer"\s*className="px-3 py-1\.5 bg-blue-50 text-blue-600 rounded-lg text-\[9px\] font-black uppercase tracking-widest flex items-center gap-1\.5 hover:bg-blue-100 transition-colors"\s*>\s*<ExternalLink size=\{12\} /> Abrir Receta\s*</a>\s*<button\s*onClick=\{\(\) => \{\s*const link = prompt\('Actualizar link de la Receta de Contenidos:', property\.expedienteLink\);\s*if \(link !== null\) onUpdate\(\{ \.\.\.property, expedienteLink: link \}\);\s*\}\}\s*className="p-1\.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"\s*>\s*<Edit2 size=\{12\} />\s*</button>\s*</>\s*\) : \(\s*<button\s*onClick=\{\(\) => \{\s*const link = prompt\('Ingresar link de la Receta de Contenidos:'\);\s*if \(link\) onUpdate\(\{ \.\.\.property, expedienteLink: link \}\);\s*\}\}\s*className="px-3 py-1\.5 bg-slate-50 border-2 border-slate-100 text-slate-500 rounded-lg text-\[9px\] font-black uppercase tracking-widest flex items-center gap-1\.5 hover:bg-slate-100 transition-colors"\s*>\s*<Plus size=\{12\} /> Vincular Receta\s*</button>\s*\)\}\s*</div>"""

content = re.sub(pattern_to_remove, "", content, flags=re.DOTALL)

with open('src/components/PropertyModule.tsx', 'w') as f:
    f.write(content)
