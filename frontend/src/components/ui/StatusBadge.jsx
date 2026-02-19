// Status badge for orders
const map = {
  paid:                { label: 'Paid',              cls: 'bg-green-100 text-green-800' },
  pending:             { label: 'Pending',           cls: 'bg-amber-100 text-amber-800' },
  refunded:            { label: 'Refunded',          cls: 'bg-red-100 text-red-700' },
  partially_refunded:  { label: 'Partial Refund',   cls: 'bg-orange-100 text-orange-700' },
  voided:              { label: 'Voided',            cls: 'bg-slate-100 text-slate-500' },
  fulfilled:           { label: 'Fulfilled',         cls: 'bg-blue-100 text-blue-800' },
  unfulfilled:         { label: 'Unfulfilled',       cls: 'bg-slate-100 text-slate-600' },
  partial:             { label: 'Partial',           cls: 'bg-amber-100 text-amber-700' },
};

export default function StatusBadge({ status }) {
  const { label, cls } = map[status] || { label: status, cls: 'bg-slate-100 text-slate-600' };
  return (
    <span className={`inline-block text-xs font-semibold px-2.5 py-0.5 rounded-full ${cls}`}>
      {label}
    </span>
  );
}
