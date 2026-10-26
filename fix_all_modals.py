import re

with open('src/components/PropertyModule.tsx', 'r') as f:
    content = f.read()

content = content.replace(
    '{isMetricModalOpen && (\n          <div className="fixed inset-0',
    '{isMetricModalOpen && (\n          <motion.div key="metric" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} className="fixed inset-0'
)

content = content.replace(
    '</button>\n              </form>\n            </motion.div>\n          </div>\n        )}',
    '</button>\n              </form>\n            </motion.div>\n          </motion.div>\n        )}'
)

# wait, I'd rather just use re to do it reliably.

