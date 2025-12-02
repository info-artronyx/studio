'use client';
import * as React from "react"
import { Check, ChevronsUpDown } from "lucide-react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList
} from "@/components/ui/command"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import type { InventoryItem } from "@/types"

type ProductSearchComboboxProps = {
    inventory: InventoryItem[];
    onSelect: (product: InventoryItem) => void;
    value: string;
    isDropshipOnly?: boolean;
    disabled?: boolean;
}

export function ProductSearchCombobox({ inventory, onSelect, value, isDropshipOnly = false, disabled = false }: ProductSearchComboboxProps) {
  const [open, setOpen] = React.useState(false)

  const handleSelect = (currentValue: string) => {
    const selectedProduct = inventory.find(
      (item) => item.name.toLowerCase() === currentValue.toLowerCase()
    );
    if (selectedProduct) {
        onSelect(selectedProduct);
    }
    setOpen(false)
  }

  const productsToShow = isDropshipOnly
    ? inventory.filter(item => item.isDropship)
    : inventory;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className="w-full justify-between h-9 font-normal"
          disabled={disabled}
        >
          <span className="block truncate">
          {value
            ? productsToShow.find((item) => item.name.toLowerCase() === value.toLowerCase())?.name
            : "Select product..."}
          </span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[300px] p-0">
        <Command>
          <CommandInput placeholder="Search product..." />
          <CommandList>
            <CommandEmpty>No product found.</CommandEmpty>
            <CommandGroup className="max-h-60 overflow-y-auto">
              {productsToShow.map((item) => (
                <CommandItem
                  key={item.id}
                  value={item.name}
                  onSelect={handleSelect}
                >
                  <Check
                    className={cn(
                      "mr-2 h-4 w-4",
                      value && value.toLowerCase() === item.name.toLowerCase() ? "opacity-100" : "opacity-0"
                    )}
                  />
                  {item.name}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
