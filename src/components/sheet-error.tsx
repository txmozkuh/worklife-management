export function SheetError({ error }: { error: string }) {
  return (
    <div className="rounded-lg border border-destructive/50 p-4 text-sm">
      <p className="font-medium text-destructive">Could not read the Google Sheet</p>
      <p className="mt-1 text-muted-foreground">{error}</p>
      <p className="mt-2 text-muted-foreground">
        Check the env vars and that the sheet is shared with the service account (Editor).
      </p>
    </div>
  )
}
