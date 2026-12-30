import type { Selection } from "@heroui/react";
import { ListBox, Select, cn } from "@heroui/react";
import { buttonVariants } from "@heroui/styles";
import { Search } from "lucide-react";
import Link from "next/link";

export default function Navbar({
  page,
  setPage,
}: {
  page: Selection;
  setPage: (s: Selection) => void;
}) {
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
      <div className="col-start-3 justify-self-end text-right">
        <Link
          href="/home/search"
          aria-label="Search"
          className={cn(buttonVariants({ isIconOnly: true, variant: "ghost" }))}
        >
          <Search />
        </Link>
      </div>
    </div>
  );
}
