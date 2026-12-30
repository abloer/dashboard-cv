import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import {
  getDetectionFeedback,
  removeDetectionFeedback,
  saveDetectionFeedback,
} from "@/lib/detectionFeedback";

const queryKey = ["detection-feedback"];

export function useDetectionFeedback(runId?: string) {
  return useQuery({
    queryKey: [...queryKey, runId ?? "all"],
    queryFn: () => getDetectionFeedback(runId),
  });
}

export function useDetectionFeedbackActions() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const options = {
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
    onError: (error: Error) =>
      toast({
        title: "Validasi tidak tersimpan",
        description: error.message,
        variant: "destructive" as const,
      }),
  };

  return {
    save: useMutation({ mutationFn: saveDetectionFeedback, ...options }),
    remove: useMutation({ mutationFn: removeDetectionFeedback, ...options }),
  };
}
