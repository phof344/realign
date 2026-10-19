import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

/** Shown in place of a page that crashed; the sidebar and monitoring keep working. */
export default function PageError({ retry }: { retry: () => void }) {
  return (
    <main className="mx-auto grid max-w-xl gap-4 p-6">
      <Card>
        <CardContent className="grid gap-3">
          <p className="text-lg font-bold">This page hit a problem</p>
          <p className="text-sm text-muted-foreground">
            Posture monitoring is still running. Try the page again, or tell us what happened so we
            can fix it.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={retry}>Try again</Button>
            <Button variant="outline" asChild>
              <Link to="/feedback?kind=bug">Report a bug</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
