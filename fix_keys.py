import re

with open('src/components/PropertyModule.tsx', 'r') as f:
    content = f.read()

# Replace AnimatePresence children with motion.divs directly to ensure they animate in/out properly
def add_key_to_modal(pattern, key_name, content):
    return re.sub(
        r"(\{\s*" + pattern + r"\s*&&\s*\(\s*)<div className=\"fixed inset-0", 
        r"\1<motion.div key=\"" + key_name + r"\" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className=\"fixed inset-0", 
        content
    )

def close_motion_div(pattern, content):
    # This is a bit tricky, let's just do a manual replace for the closing tags.
    # Actually, it's easier to replace `<div className="fixed inset-0` with `<motion.div className="fixed inset-0`
    pass

# We can just change the <div className="fixed inset-0 ..."> to <motion.div ...> and change </div> to </motion.div>
# Let's do it carefully with sed or just by replacing the exact strings.

