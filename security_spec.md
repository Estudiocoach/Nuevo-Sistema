# Security Specification: Clientes Únicos & Public Services Catalog

## 1. Data Invariants
1. Internal agency costs (`services/{serviceId}.cost`) MUST NEVER be exposed publicly. Public customers only read sanitized documents from `public_services/{serviceId}`, which strictly forbids the `cost` key.
2. Only Finance Staff (`admin`, `administrativo`, `director`, or primary admin) can create, update, or delete `public_services/{serviceId}` documents.
3. Public (unauthenticated) submissions to `single_client_orders/{orderId}` can ONLY `create` orders in initial pending state (`status == 'Pendiente'`, `source == 'public_form'`, `clientId == 'external'`), with bounded string/array sizes, valid month/quarter enums, at least 1 item (`<= 25`), and at least one contact method (`clientPhone` or `clientEmail`).
4. Orders in `single_client_orders` contain customer PII (`clientEmail`, `clientPhone`, `clientName`) and financial totals: unauthenticated users and `client` portal accounts are strictly denied `get`, `list`, `update`, and `delete`.
5. Only `isInternalStaff()` can read or update `single_client_orders`, with immutable `id` and `createdAt` enforced on updates.
6. Document IDs on both `public_services` and `single_client_orders` must pass `isValidStrictId()` (`^[a-zA-Z0-9._-]+$`, max 128 chars).

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read of `single_client_orders` (`get`)**: Leaks customer contact PII.
2. **Unauthenticated query of `single_client_orders` (`list`)**: Scraping all orders.
3. **`client` role read of `single_client_orders`**: Portal clients cannot view other on-demand clients' orders.
4. **Unauthenticated create with spoofed `status: 'Pagado'`**: Bypassing payment verification.
5. **Unauthenticated create with spoofed `source: 'internal'`**: Impersonating staff order entry.
6. **Unauthenticated create linking to an internal `clientId` (`clientId != 'external'`)**: Attaching order to a real retainer account.
7. **Shadow field injection on `single_client_orders` (`ghostField: true`)**: Blocked by `keys().hasOnly(...)`.
8. **Empty/oversized `items` array (`items: []` or `items.length > 25`)**: Blocked by array boundary check.
9. **Cost leak in `public_services` write (`cost: 150` even by staff)**: Blocked by `!('cost' in data)` and `keys().hasOnly(...)`.
10. **Non-finance staff creating/editing `public_services`**: Editor/Designer/Client attempting to alter public pricing.
11. **Path ID poisoning (`/single_client_orders/a..b` or > 128 chars or `/` chars)**: Blocked by `isValidStrictId()`.
12. **Unauthenticated or `client` role `update` / `delete` on `single_client_orders` (`status: 'Pagado'`)**: Denied.
