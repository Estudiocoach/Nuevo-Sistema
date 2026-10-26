import re

with open('src/components/BulkCommentsModal.tsx', 'r') as f:
    content = f.read()

old_func = re.search(r'  const handleSaveBulkComments = async \(\) => \{.*?\n  \};\n', content, re.DOTALL)

if old_func:
    new_func = """  const handleSaveBulkComments = async () => {
    setStep("saving");
    
    // Add updates sequentially
    let appliedCount = 0;
    for (const row of parsedRows) {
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
    }

    if (appliedCount > 0 && onNotifyBulkNotes) {
      onNotifyBulkNotes(appliedCount);
    }

    // Brief timeout for visual confirmation
    setTimeout(() => {
      alert(`¡Se agregaron con éxito ${appliedCount} comentarios de manera masiva!`);
      onClose();
    }, 1000);
  };
"""
    content = content.replace(old_func.group(0), new_func)
    print("Replaced handleSaveBulkComments")
else:
    print("Could not find handleSaveBulkComments")

with open('src/components/BulkCommentsModal.tsx', 'w') as f:
    f.write(content)

