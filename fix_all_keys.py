import re

with open('src/components/PropertyModule.tsx', 'r') as f:
    content = f.read()

content = content.replace(
    '{isMetricModalOpen && (\n          <div className="fixed inset-0',
    '{isMetricModalOpen && (\n          <motion.div key="metric" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} className="fixed inset-0'
)
content = content.replace(
    '</button>\n              </form>\n            </motion.div>\n          </div>\n        )}\n\n        {isDocModalOpen && (',
    '</button>\n              </form>\n            </motion.div>\n          </motion.div>\n        )}\n\n        {isDocModalOpen && ('
)

content = content.replace(
    '{isDocModalOpen && (\n          <div className="fixed inset-0',
    '{isDocModalOpen && (\n          <motion.div key="doc" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} className="fixed inset-0'
)
content = content.replace(
    'Anexar al Legajo\n                </button>\n              </form>\n            </motion.div>\n          </div>\n        )}\n\n        {isEditModalOpen',
    'Anexar al Legajo\n                </button>\n              </form>\n            </motion.div>\n          </motion.div>\n        )}\n\n        {isEditModalOpen'
)

content = content.replace(
    '{isEditModalOpen && (\n          <div className="fixed inset-0',
    '{isEditModalOpen && (\n          <motion.div key="edit" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} className="fixed inset-0'
)
content = content.replace(
    'Guardar Cambios\n                  </button>\n                </div>\n              </form>\n            </motion.div>\n          </div>\n        )}',
    'Guardar Cambios\n                  </button>\n                </div>\n              </form>\n            </motion.div>\n          </motion.div>\n        )}'
)

with open('src/components/PropertyModule.tsx', 'w') as f:
    f.write(content)
