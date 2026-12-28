"use client";

import Navbar from "@/app/(member-area)/profile/(stats)/measures/navbar";
import ChartWrapper from "@/components/charts/chart-wrapper";
import FullscreenSpinner from "@/components/fullscreen-spinner";
import PageContainer from "@/components/page-container";
import { TypographyH1 } from "@/components/typography";
import { api } from "@/convex/_generated/api";
import { dedupeConsecutiveBodyweights } from "@/utils/bodyweight";
import { useQueryWithStatus } from "@/utils/use-query-with-status";
import { Link, Separator } from "@heroui/react";
import { ResponsiveLine } from "@nivo/line";
import { PersonStanding } from "lucide-react";
import { DateTime } from "luxon";
import { useMemo } from "react";
import _ from "underscore";

export default function PageClient() {
  const { data, isPending, isSuccess } = useQueryWithStatus(
    api.measurements.bodyweight,
  );

  // Oldest first, so the chart's leftmost point of each run is the
  // earliest one; dedupe before reversing to newest-first display.
  const sortedPoints = useMemo(
    () =>
      _.chain(data)
        .filter(({ bodyweight }) => bodyweight !== undefined)
        .map(({ date, bodyweight }) => ({
          x: new Date(date),
          y: bodyweight!,
        }))
        .sortBy("x")
        .value(),
    [data],
  );

  // Chart and history list share this filtering: first and last
  // untouched, interior runs keep only their leftmost point.
  const dedupedPoints = useMemo(
    () => dedupeConsecutiveBodyweights(sortedPoints, ({ y }) => y),
    [sortedPoints],
  );

  const chartData = useMemo(
    () => [
      {
        id: "bodyweight",
        data: [...dedupedPoints].reverse(),
      },
    ],
    [dedupedPoints],
  );

  // The history list below shows the same entries as the chart,
  // newest first.
  const historyData = useMemo(
    () => [...dedupedPoints].reverse(),
    [dedupedPoints],
  );

  return (
    <>
      <PageContainer topNavbar={<Navbar />}>
        {isPending && <FullscreenSpinner />}
        {isSuccess && chartData[0].data.length == 0 && (
          <>
            <div className="flex flex-col items-center gap-2 py-8">
              <span className="text-center">
                You don&apos;t have any bodyweight measurements yet.
              </span>
              <PersonStanding size={32} />
              <span className="text-center text-balance">
                Get started by adding your bodyweight to your profile{" "}
                <Link href={"/profile/edit"}>here</Link>, finish workouts and
                then come back here to see your progress.
              </span>
            </div>
          </>
        )}
        {isSuccess && chartData[0].data.length > 0 && (
          <>
            <ChartWrapper>
              {(_theme, nivoTheme, colors) => (
                <>
                  <div className="h-64 w-full">
                    <ResponsiveLine
                      theme={nivoTheme}
                      colors={colors}
                      data={chartData}
                      margin={{
                        bottom: 40,
                        left: 40,
                        right: 20,
                        top: 20,
                      }}
                      yScale={{
                        type: "linear",
                        min: "auto",
                        max: "auto",
                        nice: true,
                      }}
                      xFormat="time:%Y-%m-%d"
                      xScale={{
                        format: "%Y-%m-%d",
                        precision: "day",
                        type: "time",
                        nice: true,
                      }}
                      axisBottom={{
                        format: "%Y %b %d",
                        tickRotation: 25,
                        tickValues: 5,
                      }}
                      enableGridX={false}
                      pointSize={5}
                      curve="monotoneX"
                    />
                  </div>
                </>
              )}
            </ChartWrapper>
            <TypographyH1>Bodyweight history</TypographyH1>
            <div className="flex flex-col gap-1">
              {historyData.map(({ x: date, y: bodyweight }, i) => (
                <div key={i} className="flex flex-col gap-1">
                  <div className="flex flex-row">
                    <div className="flex-1 text-left">
                      {DateTime.fromJSDate(date).toLocaleString(
                        DateTime.DATE_MED,
                      )}
                    </div>
                    <div className="text-right">{bodyweight}</div>
                  </div>
                  <Separator />
                </div>
              ))}
            </div>
          </>
        )}
      </PageContainer>
    </>
  );
}
