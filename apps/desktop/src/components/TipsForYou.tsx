import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { answerTip, dismissTip, useRecommendations } from "@/recommendations/use-recommendations";

/** 1–3 personal tips from the last week of data (Phase 22). Hidden when there's nothing to say. */
export default function TipsForYou() {
  const tips = useRecommendations(3);
  if (!tips.length) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Tips for you</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        {tips.map((t) => (
          <div
            key={t.id}
            className="grid gap-2 rounded-lg bg-secondary p-4 text-secondary-foreground"
          >
            <div className="flex items-start justify-between gap-3">
              <p className="font-semibold">{t.title}</p>
              <button
                className="-mt-1 rounded px-1.5 text-lg leading-none text-muted-foreground hover:text-foreground"
                aria-label={`Dismiss "${t.title}" for a week`}
                onClick={() => dismissTip(t.id)}
              >
                ×
              </button>
            </div>
            <p className="text-sm">{t.body}</p>
            <p className="text-xs text-muted-foreground">{t.evidence}</p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {t.action && (
                <Button size="sm" asChild>
                  <Link to={t.action.route}>{t.action.label}</Link>
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={() => answerTip(t.id, "helped")}>
                👍 Helped
              </Button>
              <Button size="sm" variant="ghost" onClick={() => answerTip(t.id, "not")}>
                Not for me
              </Button>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
