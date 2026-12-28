"use client";

import BackButton from "@/components/back-button";
import { InputGroup } from "@heroui/react";
import { Search } from "lucide-react";

export default function Navbar({
  onSearch,
}: {
  onSearch: (search: string) => void;
}) {
  return (
    <div className="flex items-center gap-2 py-3">
      <BackButton />
      <InputGroup variant="secondary" className="flex-1">
        <InputGroup.Prefix>
          <Search size={18} />
        </InputGroup.Prefix>
        <InputGroup.Input
          aria-label="Search users"
          placeholder="Type to search..."
          type="search"
          onChange={(e) => onSearch(e.currentTarget.value)}
        />
      </InputGroup>
    </div>
  );
}
