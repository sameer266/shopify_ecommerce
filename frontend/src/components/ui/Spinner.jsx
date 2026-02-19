export default function Spinner({ size = 'md' }) {
  const sz = { sm: 'w-5 h-5', md: 'w-8 h-8', lg: 'w-12 h-12' }[size];
  return (
    <div className={`${sz} border-2 border-slate-200 border-t-indigo-600 rounded-full animate-spin`} />
  );
}
