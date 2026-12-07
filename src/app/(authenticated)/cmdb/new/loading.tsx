export default function CMDBNewLoading() {
  return (
    <div className="min-h-screen bg-background py-8" aria-busy="true" aria-live="polite">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg border border-border bg-surface animate-pulse" />
          <div className="space-y-2">
            <div className="h-7 w-72 bg-surface-elevated rounded-lg animate-pulse" />
            <p className="text-xs font-medium text-muted-foreground">
              Preparando formulário do equipamento...
            </p>
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl p-6 space-y-8 shadow-sm animate-pulse">
          <div className="space-y-4">
            <div className="h-6 w-52 bg-surface-elevated rounded border-b border-border pb-2" />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2 h-10 bg-surface-elevated rounded-md" />
              <div className="h-10 bg-surface-elevated rounded-md" />
              <div className="h-10 bg-surface-elevated rounded-md" />
              <div className="h-10 bg-surface-elevated rounded-md" />
              <div className="h-10 bg-surface-elevated rounded-md" />
            </div>
          </div>

          <div className="space-y-4">
            <div className="h-6 w-60 bg-surface-elevated rounded border-b border-border pb-2" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="h-10 bg-surface-elevated rounded-md" />
              <div className="h-10 bg-surface-elevated rounded-md" />
              <div className="h-10 bg-surface-elevated rounded-md" />
              <div className="h-10 bg-surface-elevated rounded-md" />
            </div>
          </div>

          <div className="flex justify-end gap-4 border-t border-border pt-6">
            <div className="h-9 w-24 bg-surface-elevated rounded-lg" />
            <div className="h-9 w-40 bg-primary/30 rounded-lg" />
          </div>
        </div>
      </div>
    </div>
  );
}
