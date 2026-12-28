export default function AvailableTestsLoading() {
  return (
    <main
      className="min-h-screen bg-[#FAFAFA] px-5 py-8"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="mx-auto max-w-7xl">
        <p className="text-xs font-bold uppercase tracking-[.15em] text-[#3B82F6]">
          Assessments
        </p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#0A1F44] sm:text-3xl">
          Loading available tests
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          Checking test schedules and your attempts...
        </p>
        <span className="sr-only">Loading available assessments.</span>
        <div className="mt-7 space-y-6">
          {[0, 1].map((section) => (
            <section
              key={section}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_10px_rgba(15,23,42,.025)] sm:p-6"
              aria-hidden="true"
            >
              <div className="h-5 w-40 animate-pulse rounded bg-slate-100" />
              <div className="mt-5 space-y-3">
                {[0, 1].map((item) => (
                  <div
                    key={item}
                    className="h-24 animate-pulse rounded-xl border border-slate-100 bg-slate-50"
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}
