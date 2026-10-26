import re

with open('src/components/CRMModule.tsx', 'r') as f:
    content = f.read()

# 1. Add sortOrder state
old_filters_state = """  const [filters, setFilters] = useState({
    rating: [] as string[],
    clientType: [] as string[],
    origin: [] as string[],
  });"""
new_filters_state = """  const [filters, setFilters] = useState({
    rating: [] as string[],
    clientType: [] as string[],
    origin: [] as string[],
  });
  const [sortOrder, setSortOrder] = useState<"updated_desc" | "updated_asc" | "created_desc" | "az" | "za" | "score_desc" | "score_asc">("updated_desc");"""
content = content.replace(old_filters_state, new_filters_state)

# 2. Update filteredContacts sort
old_filter_sort = """    return matchesSearch && matchesRating && matchesType && matchesOrigin;
  }).sort((a, b) => getContactLastUpdateTime(a) - getContactLastUpdateTime(b));"""

new_filter_sort = """    return matchesSearch && matchesRating && matchesType && matchesOrigin;
  }).sort((a, b) => {
    switch (sortOrder) {
      case "updated_desc": return getContactLastUpdateTime(b) - getContactLastUpdateTime(a);
      case "updated_asc": return getContactLastUpdateTime(a) - getContactLastUpdateTime(b);
      case "created_desc": return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
      case "az": return a.name.localeCompare(b.name);
      case "za": return b.name.localeCompare(a.name);
      case "score_desc": return calculateScore(b) - calculateScore(a);
      case "score_asc": return calculateScore(a) - calculateScore(b);
      default: return getContactLastUpdateTime(b) - getContactLastUpdateTime(a);
    }
  });"""
content = content.replace(old_filter_sort, new_filter_sort)

# 3. Add Sort Select UI
old_search_ui = """          <div className="bg-white p-1 rounded-2xl border border-[#E2E8F0] flex gap-1">"""
new_search_ui = """          <div className="relative">
            <select
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as any)}
              className="pl-4 pr-8 py-3 bg-white border border-[#E2E8F0] rounded-2xl outline-none focus:border-[#2563EB] text-[10px] font-black uppercase tracking-widest text-[#64748B] transition-all cursor-pointer appearance-none"
            >
              <option value="updated_desc">Recientes (Actualizado)</option>
              <option value="updated_asc">Antiguos (Actualizado)</option>
              <option value="created_desc">Recientes (Creado)</option>
              <option value="az">Orden (A-Z)</option>
              <option value="za">Orden (Z-A)</option>
              <option value="score_desc">Mayor Score</option>
              <option value="score_asc">Menor Score</option>
            </select>
          </div>
          <div className="bg-white p-1 rounded-2xl border border-[#E2E8F0] flex gap-1">"""
content = content.replace(old_search_ui, new_search_ui)

# 4. Update getContactLastUpdatedLabel to handle unrefined bulk import
old_label_func = """export const getContactLastUpdatedLabel = (contact: Contact): string => {
  if (contact.notes && contact.notes.length > 0) {"""

new_label_func = """export const getContactLastUpdatedLabel = (contact: Contact): string => {
  if (contact.origin === "Importación Masiva" && contact.notes && contact.notes.length === 1) {
    return "Ingreso masivo";
  }

  if (contact.notes && contact.notes.length > 0) {"""
content = content.replace(old_label_func, new_label_func)

with open('src/components/CRMModule.tsx', 'w') as f:
    f.write(content)

