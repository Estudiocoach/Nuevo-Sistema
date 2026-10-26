import re

with open('src/components/PropertyModule.tsx', 'r') as f:
    content = f.read()

content = content.replace(
    '              />\n            </motion.div>\n          </div>\n        )}\n        \n        {isDocModalOpen',
    '              />\n            </motion.div>\n          </motion.div>\n        )}\n        \n        {isDocModalOpen'
)

with open('src/components/PropertyModule.tsx', 'w') as f:
    f.write(content)
