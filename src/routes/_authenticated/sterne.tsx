import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { supabase } from "@/integrations/supabase/client";
import { EmptyState, ErrorState, LoadingState } from "@/components/States";
import { friendlyError, useBalance, useInvalidate } from "@/lib/data";
import { useFamily } from "@/lib/family-context";
import { showKittenClip } from "@/components/StarKitten";
import { REDEEM_CLIP } from "@/lib/kitten-video";

export const Route = createFileRoute("/_authenticated/sterne")({
  head: () => ({
    meta: [
      { title: "Sterne & Belohnungen – Daheim" },
      { name: "description", content: "Sianas Sternestand und die Belohnungen, auf die sie hinarbeitet." },
      { property: "og:title", content: "Sterne & Belohnungen – Daheim" },
      { property: "og:description", content: "Sternestand und Belohnungen." },
    ],
  }),
  component: StarsPage,
});

function StarsPage() {
  const fam = useFamily();
  const inv = useInvalidate();
  const balance = useBalance(fam.id);
  const rewards = useQuery({
    queryKey: ["rewards", fam.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("rewards").select("*").eq("family_id", fam.id).order("stars_required");
      if (error) throw error;
      return data;
    },
  });
  const redeem = useMutation({
    mutationFn: async (r: { name: string; stars_required: number }) => {
      const { error } = await supabase.from("reward_redemptions").insert({ family_id: fam.id, reward_name: r.name, stars: r.stars_required });
      if (error) throw error;
    },
    onSuccess: (_d, r) => { inv("balance", "history"); toast.success(`«${r.name}» eingelöst 🎉`); showKittenClip(REDEEM_CLIP); },
    onError: (e) => toast.error("Nicht eingelöst", { description: friendlyError(e) }),
  });

  const bal = balance.data ?? 0;

  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-star-soft p-6 text-center shadow-card">
        <p className="text-muted-foreground">Sianas Sterne</p>
        <p className="font-display text-6xl font-semibold">⭐ {balance.isPending ? "…" : balance.isError ? "–" : bal}</p>
      </section>

      <section className="space-y-3">
        <h2 className="text-2xl font-semibold">Belohnungen</h2>
        {rewards.isPending ? <LoadingState /> : rewards.isError ? <ErrorState error={rewards.error} onRetry={() => rewards.refetch()} /> : rewards.data.length === 0 ? (
          <EmptyState>Noch keine Belohnungen. Eltern legen sie im Eltern-Bereich fest.</EmptyState>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {rewards.data.map((r) => {
              const enough = bal >= r.stars_required;
              return (
                <article key={r.id} className="space-y-3 rounded-3xl bg-card p-5 shadow-card">
                  <div>
                    <h3 className="text-xl font-semibold">{r.name}</h3>
                    <p className="text-muted-foreground">{r.stars_required} ⭐ benötigt</p>
                  </div>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button size="lg" variant={enough ? "default" : "outline"} disabled={!enough || redeem.isPending} className="h-13 w-full rounded-2xl">
                        {enough ? "Einlösen (Eltern)" : `Noch ${r.stars_required - bal} ⭐`}
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>«{r.name}» einlösen?</AlertDialogTitle>
                        <AlertDialogDescription>Es werden {r.stars_required} Sterne abgezogen.</AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel className="h-12">Abbrechen</AlertDialogCancel>
                        <AlertDialogAction className="h-12" onClick={() => redeem.mutate(r)}>Einlösen</AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <Button asChild variant="ghost" size="lg" className="h-12 w-full rounded-2xl text-muted-foreground">
        <Link to="/eltern"><Settings className="size-5" /> Eltern-Bereich: Sterne-Regeln, Belohnungen, Verlauf</Link>
      </Button>
    </div>
  );
}
