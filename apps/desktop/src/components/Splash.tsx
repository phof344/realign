/** Full-window message shown before the app is ready (or if it can't start). */
export default function Splash({ children }: { children: React.ReactNode }) {
  return (
    <main className="grid min-h-screen place-content-center gap-2 px-6 text-center">
      <p className="text-2xl font-extrabold tracking-tight">
        Re<span className="text-primary">:</span>Align
      </p>
      <p className="max-w-md text-sm text-muted-foreground">{children}</p>
    </main>
  );
}
