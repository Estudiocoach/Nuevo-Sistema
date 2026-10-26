import re

with open('src/components/BulkCommentsModal.tsx', 'r') as f:
    content = f.read()

# 1. Update interface
content = content.replace("  onUpdateContact: (contact: Contact, silent?: boolean) => void;", "  onUpdateContact: (contact: Contact, silent?: boolean) => void;\n  onAddContact?: (contact: Contact) => void;")

# 2. Add onAddContact to props
content = content.replace("  onUpdateContact,\n  currentUser", "  onUpdateContact,\n  onAddContact,\n  currentUser")

# 3. Update handleSaveBulkComments
old_save = """    for (const row of parsedRows) {
      if (row.matchedContactId === "none" || !row.importedNote.trim()) continue;

      const targetContact = contacts.find(c => c.id === row.matchedContactId);
      if (!targetContact) continue;

      const newNote: ContactNote = {
        id: Math.random().toString(36).substr(2, 9),
        text: row.importedNote,
        timestamp: new Date().toLocaleString(),
        author: currentUser?.name || "Importación Masiva"
      };

      const updatedContact: Contact = {
        ...targetContact,
        notes: [newNote, ...(targetContact.notes || [])]
      };
      
      onUpdateContact(updatedContact, true);
      appliedCount++;
    }"""

new_save = """    for (const row of parsedRows) {
      if (row.matchedContactId === "none" || !row.importedNote.trim()) continue;

      if (row.matchedContactId === "create_new") {
        if (onAddContact) {
          const newNote: ContactNote = {
            id: Math.random().toString(36).substr(2, 9),
            text: row.importedNote,
            timestamp: new Date().toLocaleString(),
            author: currentUser?.name || "Importación Masiva"
          };
          const newContact: Contact = {
            id: Math.random().toString(36).substr(2, 9),
            name: row.importedName || "Sin Nombre",
            status: "Lead",
            type: "Comprador",
            createdAt: new Date().toISOString(),
            lastContact: new Date().toISOString(),
            origin: "Importación Masiva",
            notes: [newNote],
          };
          onAddContact(newContact);
          appliedCount++;
        }
        continue;
      }

      const targetContact = contacts.find(c => c.id === row.matchedContactId);
      if (!targetContact) continue;

      const newNote: ContactNote = {
        id: Math.random().toString(36).substr(2, 9),
        text: row.importedNote,
        timestamp: new Date().toLocaleString(),
        author: currentUser?.name || "Importación Masiva"
      };

      const updatedContact: Contact = {
        ...targetContact,
        notes: [newNote, ...(targetContact.notes || [])]
      };
      
      onUpdateContact(updatedContact, true);
      appliedCount++;
    }"""

content = content.replace(old_save, new_save)

# 4. Update badge logic
old_badge = """                    if (row.matchType === "exact") {
                      badgeColor = "bg-emerald-50 text-emerald-750 border-emerald-100";
                      badgeLabel = "Exacto 🟢";
                    } else if (row.matchType === "suggested") {
                      badgeColor = "bg-amber-50 text-amber-700 border-amber-100";
                      badgeLabel = "Sugerido 🟡";
                    }
                    if (row.matchedContactId === "none") {
                      badgeColor = "bg-slate-50 text-slate-500 border-slate-200";
                      badgeLabel = "Omitir fila ⚪";
                    }"""

new_badge = """                    if (row.matchType === "exact") {
                      badgeColor = "bg-emerald-50 text-emerald-750 border-emerald-100";
                      badgeLabel = "Exacto 🟢";
                    } else if (row.matchType === "suggested") {
                      badgeColor = "bg-amber-50 text-amber-700 border-amber-100";
                      badgeLabel = "Sugerido 🟡";
                    }
                    if (row.matchedContactId === "none") {
                      badgeColor = "bg-slate-50 text-slate-500 border-slate-200";
                      badgeLabel = "Omitir fila ⚪";
                    } else if (row.matchedContactId === "create_new") {
                      badgeColor = "bg-blue-50 text-blue-700 border-blue-100";
                      badgeLabel = "Crear Nuevo 🔵";
                    }"""

content = content.replace(old_badge, new_badge)

# 5. Add option to select
old_option = """<option value="none">⚠️ Omitir registro (No asociar)</option>"""
new_option = """<option value="none">⚠️ Omitir registro (No asociar)</option>
                              <option value="create_new">➕ Crear nuevo contacto</option>"""

content = content.replace(old_option, new_option)

with open('src/components/BulkCommentsModal.tsx', 'w') as f:
    f.write(content)

