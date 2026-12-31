"use client";

import Navbar from "@/app/(member-area)/profile/(stats)/statistics/navbar";
import ChartWrapper from "@/components/charts/chart-wrapper";
import FullscreenSpinner from "@/components/fullscreen-spinner";
import PageContainer from "@/components/page-container";
import { TypographyH1, TypographyH2 } from "@/components/typography";
import { api } from "@/convex/_generated/api";
import type { MuscleGroup } from "@/convex/schema";
import { useQueryWithStatus } from "@/utils/use-query-with-status";
import { Table } from "@heroui/react";
import { ResponsiveRadar } from "@nivo/radar";
import { DateTime } from "luxon";
import Image, { StaticImageData } from "next/image";
import { useMemo } from "react";
import _ from "underscore";
import AbdominalsImage from "./muscles/muscles_abdominals.png";
import AbductorsImage from "./muscles/muscles_abductors.png";
import AdductorsImage from "./muscles/muscles_adductors.png";
import BicepsImage from "./muscles/muscles_biceps.png";
import BodyImage from "./muscles/muscles_background.png";
import CalvesImage from "./muscles/muscles_calves.png";
import ForearmsImage from "./muscles/muscles_forearms.png";
import FrontDeltsImage from "./muscles/muscles_front_delts.png";
import GlutesImage from "./muscles/muscles_glutes.png";
import HamstringsImage from "./muscles/muscles_hamstrings.png";
import LatsImage from "./muscles/muscles_lats.png";
import LowerBackImage from "./muscles/muscles_lower_back.png";
import LowerChestImage from "./muscles/muscles_lower_chest.png";
import NeckImage from "./muscles/muscles_neck.png";
import QuadricepsImage from "./muscles/muscles_quadriceps.png";
import RearDeltsImage from "./muscles/muscles_rear_delts.png";
import SideDeltsImage from "./muscles/muscles_side_delts.png";
import TrapsImage from "./muscles/muscles_traps.png";
import TricepsImage from "./muscles/muscles_triceps.png";
import UpperBackImage from "./muscles/muscles_upper_back.png";
import UpperChestImage from "./muscles/muscles_upper_chest.png";

export default function PageClient() {
  const muscles: Partial<Record<MuscleGroup, StaticImageData>> = {
    abdominals: AbdominalsImage,
    abductors: AbductorsImage,
    adductors: AdductorsImage,
    biceps: BicepsImage,
    calves: CalvesImage,
    "lower chest": LowerChestImage,
    "upper chest": UpperChestImage,
    forearms: ForearmsImage,
    glutes: GlutesImage,
    hamstrings: HamstringsImage,
    lats: LatsImage,
    "lower back": LowerBackImage,
    "upper back": UpperBackImage,
    neck: NeckImage,
    quadriceps: QuadricepsImage,
    "front delts": FrontDeltsImage,
    "side delts": SideDeltsImage,
    "rear delts": RearDeltsImage,
    traps: TrapsImage,
    triceps: TricepsImage,
  };

  const tableRows: MuscleGroup[] = [
    "abdominals",
    "abductors",
    "adductors",
    "biceps",
    "lower back",
    "upper back",
    "calves",
    "lower chest",
    "upper chest",
    "forearms",
    "glutes",
    "hamstrings",
    "lats",
    "neck",
    "quadriceps",
    "front delts",
    "side delts",
    "rear delts",
    "traps",
    "triceps",
  ];

  const { data, isPending, isSuccess } = useQueryWithStatus(
    api.measurements.setsPerMuscle,
  );

  const setsPerMuscle = useMemo(() => {
    const muscles: Partial<Record<MuscleGroup, number>> = {};

    if (!data) return muscles;

    const fromDate = DateTime.local().startOf("day").minus({ weeks: 1 });

    for (const workout of data) {
      if (DateTime.fromMillis(workout.date).startOf("day") <= fromDate)
        continue;
      for (const exercise of workout.exercises) {
        const muscleGroups = exercise.muscleGroups;
        const sets = exercise.numSets;
        for (const muscle of muscleGroups) {
          let mgs = [muscle.muscleGroup];
          switch (muscle.muscleGroup) {
            case "shoulders":
              mgs = ["front delts", "side delts", "rear delts"];
              break;
            case "chest":
              mgs = ["lower chest", "upper chest"];
              break;
          }
          for (const mg of mgs) {
            if (muscles[mg] === undefined) {
              muscles[mg] = 0;
            }
            muscles[mg] += sets * muscle.weight;
          }
        }
      }
    }
    return muscles;
  }, [data]);

  const muscleDistribution = useMemo(() => {
    const maxSets = _(setsPerMuscle).max();
    // Guard the empty/zero case: denominator 1 keeps every ratio at 0
    // instead of producing NaN/Infinity via 0/0.
    const setsDenom = Math.max(1, Math.min(maxSets ?? 0, 10));
    return _(setsPerMuscle).mapObject((sets) =>
      Math.min(sets / setsDenom, 1.0),
    );
  }, [setsPerMuscle]);

  const muscleGroupDistribution = useMemo(
    () => [
      {
        value: _(setsPerMuscle)
          .filter(
            (sets, mg) =>
              mg === "front delts" ||
              mg === "side delts" ||
              mg === "rear delts",
          )
          .reduce((a, b) => a + b, 0),
        muscleGroup: "shoulders",
      },
      {
        value: _(setsPerMuscle)
          .filter(
            (sets, mg) =>
              mg === "biceps" || mg === "triceps" || mg === "forearms",
          )
          .reduce((a, b) => a + b, 0),
        muscleGroup: "arms",
      },
      {
        value: _(setsPerMuscle)
          .filter((sets, mg) => mg === "abdominals")
          .reduce((a, b) => a + b, 0),
        muscleGroup: "core",
      },
      {
        value: _(setsPerMuscle)
          .filter(
            (sets, mg) =>
              mg === "abductors" ||
              mg === "adductors" ||
              mg === "calves" ||
              mg === "glutes" ||
              mg === "hamstrings" ||
              mg === "quadriceps",
          )
          .reduce((a, b) => a + b, 0),
        muscleGroup: "legs",
      },
      {
        value: _(setsPerMuscle)
          .filter(
            (sets, mg) =>
              mg === "lats" ||
              mg === "lower back" ||
              mg === "upper back" ||
              mg === "neck" ||
              mg === "traps",
          )
          .reduce((a, b) => a + b, 0),
        muscleGroup: "back",
      },
      {
        value: _(setsPerMuscle)
          .filter((sets, mg) => mg === "lower chest" || mg === "upper chest")
          .reduce((a, b) => a + b, 0),
        muscleGroup: "chest",
      },
    ],
    [setsPerMuscle],
  );

  return (
    <>
      <PageContainer topNavbar={<Navbar />}>
        {isPending && <FullscreenSpinner />}
        {isSuccess && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2">
              <div>
                <TypographyH1 className="text-center">
                  Body Distribution
                </TypographyH1>
                <div className="w-full">
                  <div className="relative mx-auto aspect-square max-h-64 w-auto">
                    <Image
                      className="absolute inset-0"
                      alt="Human body"
                      src={BodyImage}
                      loading="lazy"
                    />
                    {_(muscles).map((muscleImage, muscle) => (
                      <Image
                        key={muscle}
                        className="absolute inset-0"
                        alt={muscle}
                        src={muscleImage}
                        style={{
                          opacity:
                            muscleDistribution[muscle as MuscleGroup] ?? 0.0,
                        }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <TypographyH2 className="text-center text-xl">
                  Muscle Distribution
                </TypographyH2>
                <ChartWrapper>
                  {(theme, nivoTheme, colors) => (
                    <div className="h-64 w-full">
                      <ResponsiveRadar
                        curve="linearClosed"
                        data={muscleGroupDistribution}
                        indexBy="muscleGroup"
                        keys={["value"]}
                        margin={{
                          bottom: 10,
                          left: 50,
                          right: 50,
                          top: 10,
                        }}
                        isInteractive={false}
                        rotation={-30}
                        theme={nivoTheme}
                        colors={colors}
                      />
                    </div>
                  )}
                </ChartWrapper>
              </div>
            </div>

            <Table variant="secondary" className="w-full">
              <Table.ScrollContainer>
                <Table.Content
                  className="w-full table-fixed"
                  aria-label="Sets per muscle"
                >
                  <Table.Header>
                    <Table.Column
                      id="muscle"
                      isRowHeader
                      className="rounded-s-none rounded-e-none"
                    >
                      Muscle
                    </Table.Column>
                    <Table.Column
                      id="sets"
                      className="rounded-s-none rounded-e-none text-right"
                    >
                      Sets
                    </Table.Column>
                  </Table.Header>
                  <Table.Body
                    items={[
                      {
                        id: "__total",
                        muscle: "Total",
                        sets:
                          Math.round(
                            10.0 *
                              _(setsPerMuscle)
                                .values()
                                .reduce((a, b) => a + b, 0),
                          ) / 10.0,
                      },
                      ..._.chain(tableRows)
                        .sortBy((a) => -(setsPerMuscle[a] ?? 0))
                        .map((mg) => ({
                          id: mg,
                          muscle: mg[0].toUpperCase() + mg.slice(1),
                          sets:
                            Math.round(10.0 * (setsPerMuscle[mg] ?? 0)) / 10.0,
                        }))
                        .value(),
                    ]}
                  >
                    {(row) => (
                      <Table.Row key={row.id} id={row.id}>
                        <Table.Cell>{row.muscle}</Table.Cell>
                        <Table.Cell className="text-right">
                          {row.sets}
                        </Table.Cell>
                      </Table.Row>
                    )}
                  </Table.Body>
                </Table.Content>
              </Table.ScrollContainer>
            </Table>
          </>
        )}
      </PageContainer>
    </>
  );
}
