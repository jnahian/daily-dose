import * as React from "react"
import {
  endOfMonth,
  format,
  isSameDay,
  startOfMonth,
  startOfYear,
  subDays,
  subMonths,
} from "date-fns"
import { cn } from "@/lib/utils"
import { CalendarIcon, ChevronDownIcon } from "lucide-react"
import type { DateRange } from "react-day-picker"

import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"

type Range = { from: Date; to: Date }
type DateRangePreset = { label: string; range: (today: Date) => Range }

const defaultPresets: DateRangePreset[] = [
  { label: "Today", range: (d) => ({ from: d, to: d }) },
  {
    label: "Yesterday",
    range: (d) => ({ from: subDays(d, 1), to: subDays(d, 1) }),
  },
  { label: "Last 7 days", range: (d) => ({ from: subDays(d, 6), to: d }) },
  { label: "Last 30 days", range: (d) => ({ from: subDays(d, 29), to: d }) },
  { label: "Last 90 days", range: (d) => ({ from: subDays(d, 89), to: d }) },
  { label: "Month to date", range: (d) => ({ from: startOfMonth(d), to: d }) },
  {
    label: "Last month",
    range: (d) => ({
      from: startOfMonth(subMonths(d, 1)),
      to: endOfMonth(subMonths(d, 1)),
    }),
  },
  { label: "Year to date", range: (d) => ({ from: startOfYear(d), to: d }) },
]

const sameRange = (a?: DateRange, b?: Range) =>
  !!a?.from &&
  !!a.to &&
  !!b &&
  isSameDay(a.from, b.from) &&
  isSameDay(a.to, b.to)

function DateRangePicker({
  className,
  value,
  onValueChange,
  presets = defaultPresets,
  today: todayProp,
  align = "start",
}: {
  className?: string
  value?: Range
  onValueChange?: (range: Range) => void
  presets?: DateRangePreset[]
  /** Reference date for presets; days after it can't be picked. */
  today?: Date
  align?: "start" | "center" | "end"
}) {
  const [open, setOpen] = React.useState(false)
  const [draft, setDraft] = React.useState<DateRange | undefined>(value)
  const [today, setToday] = React.useState<Date | undefined>(todayProp)
  const [month, setMonth] = React.useState<Date | undefined>()

  const handleOpenChange = (next: boolean) => {
    if (next) {
      // Read the clock on open, not on render, so server HTML stays stable.
      const now = todayProp ?? new Date()
      setToday(now)
      setDraft(value)
      setMonth(subMonths(value?.to ?? now, 1))
    }
    setOpen(next)
  }

  const activePreset =
    today && presets.find((preset) => sameRange(value, preset.range(today)))
  const label = activePreset
    ? activePreset.label
    : value
      ? isSameDay(value.from, value.to)
        ? format(value.from, "MMM d, yyyy")
        : `${format(value.from, "MMM d")} – ${format(value.to, "MMM d, yyyy")}`
      : "Select dates"

  const ready = !!draft?.from && !!draft.to && !sameRange(draft, value)

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button variant="secondary" className={className}>
          <CalendarIcon />
          {label}
          <ChevronDownIcon
            className={cn(
              "transition-transform duration-200",
              open && "rotate-180"
            )}
          />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align={align}
        className="w-auto max-w-[calc(100vw-1rem)] flex-row gap-0 overflow-hidden p-0"
      >
        <ul className="hidden w-40 shrink-0 flex-col gap-0.5 bg-muted p-2 sm:flex">
          {today &&
            presets.map((preset) => {
              const range = preset.range(today)
              return (
                <li key={preset.label}>
                  <button
                    type="button"
                    aria-pressed={sameRange(draft, range)}
                    onClick={() => {
                      setDraft(range)
                      setMonth(subMonths(range.to, 1))
                    }}
                    className="h-6 w-full rounded-(--radius-inner) px-2 text-left text-xs outline-none hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-solid aria-pressed:bg-secondary aria-pressed:font-medium"
                  >
                    {preset.label}
                  </button>
                </li>
              )
            })}
        </ul>
        <div className="flex min-w-0 flex-col">
          <Calendar
            mode="range"
            numberOfMonths={2}
            month={month}
            onMonthChange={setMonth}
            selected={draft}
            onSelect={setDraft}
            disabled={today ? { after: today } : undefined}
          />
          <div className="flex items-center justify-end gap-2 border-t border-divider p-3">
            <span className="mr-auto pl-1 text-xs text-muted-foreground">
              {draft?.from
                ? `${format(draft.from, "MMM d, yyyy")} → ${
                    draft.to ? format(draft.to, "MMM d, yyyy") : "…"
                  }`
                : "Pick a start date"}
            </span>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={!ready}
              onClick={() => {
                if (draft?.from && draft.to)
                  onValueChange?.({ from: draft.from, to: draft.to })
                setOpen(false)
              }}
            >
              Apply
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}

export { DateRangePicker, type DateRangePreset }
