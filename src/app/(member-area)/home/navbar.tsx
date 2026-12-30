import type { Selection } from "@heroui/react";
import { Button, ListBox, Select } from "@heroui/react";
import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function Navbar({
  page,
  setPage,
}: {
  page: Selection;
  setPage: (s: Selection) => void;
}) {
  const router = useRouter();
  const { push } = router;

  // Restore the prefetch the replaced <Link> provided.
  useEffect(() => {
    router.prefetch("/home/search");
  }, [router]);
  return (
    <div className="grid grid-cols-3 items-center py-3">
      <Select
        variant="secondary"
        value={
          page instanceof Set && page.has("discovery") ? "discovery" : "home"
        }
        onChange={(key) => {
          if (typeof key === "string") {
            setPage(new Set([key]));
          }
        }}
        aria-label="Feed selection"
      >
        <Select.Trigger>
          <Select.Value />
          <Select.Indicator />
        </Select.Trigger>
        <Select.Popover>
          <ListBox>
            <ListBox.Item id="home" textValue="Home">
              Home
              <ListBox.ItemIndicator />
            </ListBox.Item>
            <ListBox.Item id="discovery" textValue="Discover">
              Discover
              <ListBox.ItemIndicator />
            </ListBox.Item>
          </ListBox>
        </Select.Popover>
      </Select>
      <div className="col-start-4 text-right">
        <Button
          onPress={() => push("/home/search")}
          variant="ghost"
          isIconOnly
          aria-label="Search"
        >
          <Search />
        </Button>
      </div>
    </div>
  );
}
