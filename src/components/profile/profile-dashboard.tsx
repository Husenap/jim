import ExercisesDrawer from "@/components/exercise-list/exercises-drawer";
import { TypographyH2 } from "@/components/typography";
import { Button } from "@heroui/react";
import { BicepsFlexed, Calendar, ChartLine, Dumbbell } from "lucide-react";
import Link from "next/link";

export default function ProfileDashboard() {
  return (
    <>
      <TypographyH2>Dashboard</TypographyH2>
      <div className="grid grid-cols-2 grid-rows-2 gap-2">
        <Link href="profile/statistics">
          <Button variant="secondary" className="text-foreground w-full">
            <BicepsFlexed />
            Muscles
          </Button>
        </Link>

        <ExercisesDrawer>
          {(onOpen) => (
            <Button
              variant="secondary"
              className="text-foreground w-full"
              onPress={onOpen}
            >
              <Dumbbell />
              Exercises
            </Button>
          )}
        </ExercisesDrawer>

        <Link href="profile/measures">
          <Button variant="secondary" className="text-foreground w-full">
            <ChartLine />
            Bodyweight
          </Button>
        </Link>

        <Link href="profile/calendar">
          <Button variant="secondary" className="text-foreground w-full">
            <Calendar />
            Calendar
          </Button>
        </Link>
      </div>
    </>
  );
}
