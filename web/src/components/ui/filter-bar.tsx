"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { CheckIcon, ChevronsUpDownIcon, SearchIcon, XIcon } from "lucide-react"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

/** Pill-shaped toolbar above a list: saved views, search, then view options. */
function FilterBar({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="filter-bar"
      role="search"
      className={cn(
        "flex min-h-9 w-full items-center gap-1 rounded-[1.125rem] bg-card p-1 shadow-(--elevation-card)",
        className
      )}
      {...props}
    />
  )
}

function FilterBarViews({
  views,
  value,
  onValueChange,
  label = "Select a view",
}: {
  views: { value: string; label: string }[]
  value: string
  onValueChange: (value: string) => void
  label?: string
}) {
  const current = views.find((view) => view.value === value)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`${label}: ${current?.label ?? value}`}
        className="flex h-7 shrink-0 items-center gap-1 rounded-full pr-1.5 pl-2.5 text-xs font-medium transition-colors outline-none hover:bg-neutral focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-solid data-[state=open]:bg-secondary-active"
      >
        {current?.label ?? value}
        <ChevronsUpDownIcon className="size-3.5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-48">
        <DropdownMenuRadioGroup value={value} onValueChange={onValueChange}>
          {views.map((view) => (
            <DropdownMenuRadioItem key={view.value} value={view.value}>
              {view.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function FilterBarSearch({
  className,
  value,
  onValueChange,
  placeholder = "Search and filter",
  hideClear = false,
  children,
  ...props
}: Omit<React.ComponentProps<"input">, "value" | "onChange" | "children"> & {
  value: string
  onValueChange: (value: string) => void
  /** Leave the clear button out, for a bar that has its own clear-all. */
  hideClear?: boolean
  /** Applied filters, shown as chips between the icon and the text. */
  children?: React.ReactNode
}) {
  const ref = React.useRef<HTMLInputElement>(null)
  return (
    <div className="flex min-h-7 min-w-0 flex-1 flex-wrap items-center gap-1.5 rounded-full px-1.5">
      <SearchIcon className="size-4 shrink-0 text-muted-foreground" />
      {children}
      <input
        ref={ref}
        data-slot="filter-bar-search"
        type="text"
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape" && value) {
            event.stopPropagation()
            onValueChange("")
          }
        }}
        className={cn(
          "h-7 min-w-24 flex-1 bg-transparent text-[1rem] outline-none placeholder:text-placeholder md:text-sm",
          className
        )}
        {...props}
      />
      {value && !hideClear && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => {
            onValueChange("")
            ref.current?.focus()
          }}
          className="grid size-5 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-neutral"
        >
          <XIcon className="size-3.5" />
        </button>
      )}
    </div>
  )
}

/** A removable, toggleable filter shown under or inside the bar. */
function FilterChip({
  className,
  active = false,
  onRemove,
  removeLabel = "Remove filter",
  children,
  ...props
}: React.ComponentProps<"button"> & {
  active?: boolean
  /** Adds a remove button joined to the chip's right edge. */
  onRemove?: () => void
  removeLabel?: string
}) {
  const chip = (
    <button
      type="button"
      data-slot="filter-chip"
      aria-pressed={active}
      className={cn(
        "squircle inline-flex h-6 items-center gap-1 rounded-(--radius-badge) bg-neutral px-2 text-xs font-medium transition-colors outline-none hover:bg-accent-active focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-solid aria-pressed:bg-primary aria-pressed:text-primary-foreground",
        onRemove && "rounded-r-none",
        className
      )}
      {...props}
    >
      {active && <CheckIcon className="size-3" />}
      {children}
    </button>
  )
  if (!onRemove) return chip
  return (
    <span data-slot="filter-chip-group" className="inline-flex items-center gap-px">
      {chip}
      <button
        type="button"
        data-slot="filter-chip-remove"
        aria-label={removeLabel}
        onClick={onRemove}
        className={cn(
          "squircle grid size-6 place-items-center rounded-(--radius-badge) rounded-l-none bg-neutral transition-colors outline-none hover:bg-accent-active focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-solid",
          active && "bg-primary text-primary-foreground hover:bg-primary"
        )}
      >
        <XIcon className="size-3" />
      </button>
    </span>
  )
}

export { FilterBar, FilterBarViews, FilterBarSearch, FilterChip }
