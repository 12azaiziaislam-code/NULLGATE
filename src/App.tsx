export default function App() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-[#05080c] px-6">
      <div className="max-w-md w-full rounded-2xl border border-cyan-500/20 bg-slate-950/80 p-8 text-center shadow-2xl shadow-cyan-950/30">
        <img
          src="/icons/logo.png"
          alt="NULLGATE"
          className="mx-auto mb-5 h-16 w-16 rounded-full"
        />
        <h1 className="text-2xl font-semibold tracking-wider text-white">NULLGATE</h1>
        <p className="mt-2 text-sm text-slate-400">
          Stage 1 infrastructure initialized. Edge API, D1 schema, and automated harvester scaffold ready.
        </p>
      </div>
    </main>
  );
}
