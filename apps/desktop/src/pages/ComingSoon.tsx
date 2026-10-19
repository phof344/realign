import { Card, CardContent } from "@/components/ui/card";

/** Placeholder for screens that later phases build (see ROADMAP.md). */
export default function ComingSoon({
  title,
  phase,
  children,
}: {
  title: string;
  phase: string;
  children: string;
}) {
  return (
    <main className="mx-auto grid max-w-3xl gap-4 p-6">
      <h1 className="text-2xl font-bold">{title}</h1>
      <Card>
        <CardContent className="grid gap-1 text-sm">
          <p>{children}</p>
          <p className="text-muted-foreground">Coming in {phase}.</p>
        </CardContent>
      </Card>
    </main>
  );
}
