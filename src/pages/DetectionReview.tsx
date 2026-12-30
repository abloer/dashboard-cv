import { useState } from "react";
import { format } from "date-fns";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Header } from "@/components/layout/Header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useDetectionFeedback, useDetectionFeedbackActions } from "@/hooks/useDetectionFeedback";
import type { DetectionFeedback } from "@/lib/detectionFeedback";

const analysisLabels: Record<string, string> = {
  no_helmet: "No Helmet",
  no_safety_vest: "No Safety Vest",
  no_life_vest: "No Life Vest",
  working_at_height: "Working at Height",
  red_light_violation: "Red Light Violation",
  dump_truck_bed_open: "Dump Truck Bed Open",
};

const filters = [
  { key: "problems", label: "Perlu perbaikan" },
  { key: "all", label: "Semua" },
] as const;

const isProblem = (item: DetectionFeedback) =>
  item.kind === "event"
    ? item.verdict === "false_positive"
    : item.actualCount !== item.reportedCount;

const DetectionReview = () => {
  const { data, isLoading, error } = useDetectionFeedback();
  const { remove } = useDetectionFeedbackActions();
  const [filter, setFilter] = useState<(typeof filters)[number]["key"]>("problems");
  const items = (data?.items ?? []).filter((item) => filter === "all" || isProblem(item));
  const stats = Object.entries(data?.stats ?? {});

  return (
    <DashboardLayout>
      <Header
        title="Validasi Deteksi"
        subtitle="Penilaian operator atas hasil deteksi, sebagai dasar penyesuaian threshold dan model."
      />

      {stats.length > 0 && (
        <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {stats.map(([type, stat]) => (
            <Card key={type}>
              <CardContent className="space-y-1 p-4">
                <p className="text-sm text-muted-foreground">{analysisLabels[type] ?? type}</p>
                <p className="text-2xl font-semibold">
                  {stat.precision === null ? "--" : `${Math.round(stat.precision * 100)}% benar`}
                </p>
                <p className="text-sm text-muted-foreground">
                  {stat.confirmed} benar, {stat.falsePositive} salah dari{" "}
                  {stat.confirmed + stat.falsePositive} event yang dinilai. {stat.countCorrections}{" "}
                  koreksi jumlah orang.
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Card>
        <CardHeader className="flex-row flex-wrap items-start justify-between gap-3 space-y-0">
          <div className="space-y-1.5">
            <CardTitle>Riwayat Validasi</CardTitle>
            <CardDescription>
              Untuk menilai deteksi, buka Dashboard lalu klik Lihat Summary pada source terkait.
            </CardDescription>
          </div>
          <div className="flex gap-2">
            {filters.map((option) => (
              <Button
                key={option.key}
                size="sm"
                variant={filter === option.key ? "default" : "outline"}
                aria-pressed={filter === option.key}
                onClick={() => setFilter(option.key)}
              >
                {option.label}
              </Button>
            ))}
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Memuat validasi...</p>
          ) : error ? (
            <p className="py-8 text-center text-sm text-destructive">{error.message}</p>
          ) : items.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              {data?.items.length
                ? "Tidak ada deteksi yang ditandai salah."
                : "Belum ada deteksi yang dinilai."}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Bukti</TableHead>
                  <TableHead>Source</TableHead>
                  <TableHead>Penilaian</TableHead>
                  <TableHead>Detail</TableHead>
                  <TableHead>Dinilai</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>
                      {item.snapshotUrl ? (
                        <a href={item.snapshotUrl} target="_blank" rel="noreferrer">
                          <img
                            src={item.snapshotUrl}
                            alt={`Snapshot ${item.eventId}`}
                            className="h-14 w-24 rounded object-cover"
                          />
                        </a>
                      ) : (
                        <span className="text-sm text-muted-foreground">--</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <p className="font-medium">{item.sourceName}</p>
                      <p className="text-xs text-muted-foreground">
                        {analysisLabels[item.analysisType] ?? item.analysisType}, {item.runId}
                      </p>
                    </TableCell>
                    <TableCell>
                      <Badge variant={isProblem(item) ? "destructive" : "secondary"}>
                        {item.kind === "person_count"
                          ? "Jumlah orang"
                          : item.verdict === "false_positive"
                            ? "Salah deteksi"
                            : "Benar"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm">
                      {item.kind === "person_count"
                        ? `Sistem ${item.reportedCount}, sebenarnya ${item.actualCount}`
                        : `${item.eventId}, track ${item.event?.trackId ?? "--"}, confidence ${item.event?.maxConfidence.toFixed(2)}`}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {format(new Date(item.updatedAt), "dd MMM yyyy, HH:mm")} ({item.reviewedBy.role})
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={remove.isPending}
                        onClick={() => remove.mutate(item.id)}
                      >
                        Batalkan
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </DashboardLayout>
  );
};

export default DetectionReview;
