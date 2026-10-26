import re

with open('src/components/PropertyModule.tsx', 'r') as f:
    content = f.read()

# Replace the closing </div> for metric and doc modal
# For metric:
content = content.replace(
    '</button>\n              </form>\n            </motion.div>\n          </div>\n        )}\n\n        {isDocModalOpen',
    '</button>\n              </form>\n            </motion.div>\n          </motion.div>\n        )}\n\n        {isDocModalOpen'
)
# Wait, metric modal does not have </form>!
