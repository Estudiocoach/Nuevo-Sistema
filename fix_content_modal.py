import re

with open('src/components/ContentModal.tsx', 'r') as f:
    content = f.read()

# Match the entire section for Receta de Contenidos
# From: {/* 1.5 Receta de Contenidos (Checklist) */}
# To: {/* 2. Briefing e Instrucciones */}

pattern = r"\{\/\* 1\.5 Receta de Contenidos \(Checklist\) \*\/}.*?(?=\{\/\* 2\. Briefing e Instrucciones \*\/})"

new_content = re.sub(pattern, "", content, flags=re.DOTALL)

with open('src/components/ContentModal.tsx', 'w') as f:
    f.write(new_content)
