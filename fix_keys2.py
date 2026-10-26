import re

with open('src/components/PropertyModule.tsx', 'r') as f:
    content = f.read()

# For documentingChecklist
content = content.replace(
    '        {documentingChecklist && (\n          <div className="fixed inset-0 z-[140] flex items-center justify-center p-0 md:p-6 bg-[#0F172A]/90 backdrop-blur-xl" onClick={() => setDocumentingChecklist(null)}>',
    '        {documentingChecklist && (\n          <motion.div key="doc-checklist-modal" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[140] flex items-center justify-center p-0 md:p-6 bg-[#0F172A]/90 backdrop-blur-xl" onClick={() => setDocumentingChecklist(null)}>'
)

content = content.replace(
    '                    Guardar Link\n                  </button>\n                </div>\n              </form>\n            </motion.div>\n          </div>\n        )}',
    '                    Guardar Link\n                  </button>\n                </div>\n              </form>\n            </motion.div>\n          </motion.div>\n        )}'
)

with open('src/components/PropertyModule.tsx', 'w') as f:
    f.write(content)
