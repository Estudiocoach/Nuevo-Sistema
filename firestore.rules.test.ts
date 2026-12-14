/**
 * Security Rules Specification Tests (Dirty Dozen Adversarial Suite)
 * Run against Firebase Emulator Suite (@firebase/rules-unit-testing) when testing locally.
 */
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';

export async function runClientesUnicosSecuritySuite(testEnv: any) {
  const unauthDb = testEnv.unauthenticatedContext().firestore();
  const clientDb = testEnv.authenticatedContext('client-uid', { email: 'client@example.com', email_verified: true }).firestore();
  const financeDb = testEnv.authenticatedContext('admin-uid', {
    email: 'administracion@estudiocoach.com',
    email_verified: true,
  }).firestore();

  const validOrder = {
    id: 'ord-test-001',
    clientId: 'external',
    clientName: 'María López',
    clientCompany: 'López Propiedades',
    clientPhone: '+5491112345678',
    clientEmail: 'maria@lopez.com',
    month: 'Mayo',
    quarter: 'Q2',
    items: [{ serviceId: 'srv-1', serviceName: 'Producción S', unitPrice: 350, quantity: 1 }],
    totalAmount: 350,
    status: 'Pendiente',
    source: 'public_form',
    notes: 'Propiedad en Palermo',
    createdAt: '2026-05-01T10:00:00.000Z',
  };

  // Positive cases
  await assertSucceeds(unauthDb.collection('public_services').get());
  await assertSucceeds(unauthDb.doc('single_client_orders/ord-test-001').set(validOrder));
  await assertSucceeds(financeDb.doc('single_client_orders/ord-test-001').get());

  // 1-2: Unauthenticated PII read/list must fail
  await assertFails(unauthDb.doc('single_client_orders/ord-test-001').get());
  await assertFails(unauthDb.collection('single_client_orders').get());

  // 3: Client account read must fail
  await assertFails(clientDb.doc('single_client_orders/ord-test-001').get());

  // 4: Spoofed status Pagado from public must fail
  await assertFails(
    unauthDb.doc('single_client_orders/ord-spoof-paid').set({ ...validOrder, id: 'ord-spoof-paid', status: 'Pagado' })
  );

  // 5: Spoofed source internal from public must fail
  await assertFails(
    unauthDb.doc('single_client_orders/ord-spoof-src').set({ ...validOrder, id: 'ord-spoof-src', source: 'internal' })
  );

  // 6: Spoofed internal clientId from public must fail
  await assertFails(
    unauthDb.doc('single_client_orders/ord-spoof-cli').set({ ...validOrder, id: 'ord-spoof-cli', clientId: 'cli-real-1' })
  );

  // 7: Shadow field injection must fail
  await assertFails(
    unauthDb.doc('single_client_orders/ord-shadow').set({ ...validOrder, id: 'ord-shadow', ghostField: true })
  );

  // 8: Empty items array must fail
  await assertFails(
    unauthDb.doc('single_client_orders/ord-empty-items').set({ ...validOrder, id: 'ord-empty-items', items: [] })
  );

  // 9: Cost leak in public_services must fail even for admin
  await assertFails(
    financeDb.doc('public_services/srv-1').set({ id: 'srv-1', name: 'Prod S', price: 350, cost: 120 })
  );

  // 10: Non-finance client writing public_services must fail
  await assertFails(
    clientDb.doc('public_services/srv-1').set({ id: 'srv-1', name: 'Hacked', price: 0 })
  );

  // 11: Invalid strict ID poisoning must fail
  await assertFails(
    unauthDb.doc(`single_client_orders/${'a'.repeat(130)}`).set({ ...validOrder, id: 'a'.repeat(130) })
  );

  // 12: Unauthenticated update/delete of existing order must fail
  await assertFails(unauthDb.doc('single_client_orders/ord-test-001').update({ status: 'Pagado' }));
  await assertFails(unauthDb.doc('single_client_orders/ord-test-001').delete());
}
