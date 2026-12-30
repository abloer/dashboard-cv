import { useState, type FormEvent } from "react";
import { Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useDetectionFeedback, useDetectionFeedbackActions } from "@/hooks/useDetectionFeedback";

export function EventFeedbackControls({ runId, eventId }: { runId: string; eventId: string }) {
  const { data, isSuccess } = useDetectionFeedback(runId);
  const { save, remove } = useDetectionFeedbackActions();
  const current = data?.items.find((item) => item.kind === "event" && item.eventId === eventId);
  const disabled = !isSuccess || save.isPending || remove.isPending;

  // Pressing the active verdict again withdraws it.
  const choose = (verdict: "confirmed" | "false_positive") => {
    if (current?.verdict === verdict) {
      remove.mutate(current.id);
    } else {
      save.mutate({ kind: "event", runId, eventId, verdict });
    }
  };

  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={`Validasi ${eventId}`}>
      <Button
        size="sm"
        variant={current?.verdict === "confirmed" ? "default" : "outline"}
        aria-pressed={current?.verdict === "confirmed"}
        disabled={disabled}
        onClick={() => choose("confirmed")}
      >
        <Check className="mr-1 h-4 w-4" />
        Benar
      </Button>
      <Button
        size="sm"
        variant={current?.verdict === "false_positive" ? "destructive" : "outline"}
        aria-pressed={current?.verdict === "false_positive"}
        disabled={disabled}
        onClick={() => choose("false_positive")}
      >
        <X className="mr-1 h-4 w-4" />
        Salah deteksi
      </Button>
    </div>
  );
}

export function PersonCountCorrection({ runId, reported }: { runId: string; reported: number }) {
  const { data, isSuccess } = useDetectionFeedback(runId);
  const { save, remove } = useDetectionFeedbackActions();
  const [isEditing, setIsEditing] = useState(false);
  const [value, setValue] = useState("");
  const current = data?.items.find((item) => item.kind === "person_count");
  const isPending = save.isPending || remove.isPending;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(
      { kind: "person_count", runId, actualCount: Number(value) },
      { onSuccess: () => setIsEditing(false) }
    );
  };

  if (isEditing) {
    return (
      <form onSubmit={submit} className="flex items-center gap-2 pt-1">
        <Input
          type="number"
          min={0}
          max={1000}
          step={1}
          required
          autoFocus
          aria-label="Jumlah orang sebenarnya"
          className="h-8 w-20"
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
        <Button type="submit" size="sm" disabled={isPending}>
          Simpan
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setIsEditing(false)}>
          Batal
        </Button>
      </form>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 text-sm">
      {current && <span className="text-foreground">Menurut operator: {current.actualCount}</span>}
      <Button
        variant="link"
        size="sm"
        className="h-auto p-0"
        disabled={!isSuccess || isPending}
        onClick={() => {
          setValue(String(current?.actualCount ?? reported));
          setIsEditing(true);
        }}
      >
        {current ? "Ubah" : "Koreksi jumlah"}
      </Button>
      {current && (
        <Button
          variant="link"
          size="sm"
          className="h-auto p-0"
          disabled={isPending}
          onClick={() => remove.mutate(current.id)}
        >
          Hapus
        </Button>
      )}
    </div>
  );
}
