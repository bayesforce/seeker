import type { EntryGenerator } from './$types';
export const entries: EntryGenerator = () =>
  [
    'sales-orders',
    'launch-analysis',
    'all-customers',
    'active-subscriptions',
    'monthly-spending',
    'order-categories',
    'unsubscribed-users',
    'customer-feedback'
  ].map((slug) => ({ slug }));
