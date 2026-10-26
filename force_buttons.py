import re

with open('src/components/PropertyModule.tsx', 'r') as f:
    content = f.read()

pattern = r"(<button \s*key=\{typedKey\}\s*onClick=\{\(\) => \{\s*setDocumentingChecklist\(typedKey\);\s*setDocReadyState\(value\);\s*setDocLinkState\(property\.checklistLinks\?\.\[typedKey\] \|\| \'\'\);\s*\}\})"

replacement = """<button 
                          key={typedKey}
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setDocumentingChecklist(typedKey);
                            setDocReadyState(value);
                            setDocLinkState(property.checklistLinks?.[typedKey] || '');
                          }}"""

content = re.sub(pattern, replacement, content)

with open('src/components/PropertyModule.tsx', 'w') as f:
    f.write(content)

