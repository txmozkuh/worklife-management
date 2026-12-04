"use client"

import { useState } from "react"
import { CalendarIcon } from "lucide-react"
import type { DateRange as DayPickerRange } from "react-day-picker"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { RANGE_PRESETS, fmtDate, presetRange, toIso, type DateRange, type RangePreset } from "@/lib/portfolio"

const fromIso = (iso?: string) => (iso ? new Date(`${iso}T00:00:00`) : undefined)

export function TimeFilter({
  preset,
  range,
  minDate,
  onChange,
}: {
  preset: RangePreset
  range: DateRange
  /** first transaction date, used to prefill a custom range */
  minDate?: string
  onChange: (preset: RangePreset, range: DateRange) => void
}) {
  const [open, setOpen] = useState(false)

  const selectPreset = (value: string) => {
    const p = value as RangePreset
    if (p === "custom") {
      onChange(p, { from: range.from ?? minDate, to: range.to ?? toIso(new Date()) })
      // open after the Select has closed and returned focus, otherwise it dismisses the popover
      setTimeout(() => setOpen(true), 150)
    } else {
      onChange(p, presetRange(p, new Date()))
    }
  }

  const selected: DayPickerRange | undefined = range.from
    ? { from: fromIso(range.from), to: fromIso(range.to) }
    : undefined

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select value={preset} onValueChange={selectPreset}>
        <SelectTrigger className="w-40" aria-label="Time range">
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper" align="end" className="p-1">
          {RANGE_PRESETS.map((p) => (
            <SelectItem key={p.value} value={p.value}>
              {p.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {preset === "custom" && (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button variant="outline" className="justify-start font-normal tabular-nums">
              <CalendarIcon />
              {range.from ? `${fmtDate(range.from)} – ${range.to ? fmtDate(range.to) : "…"}` : "Pick dates"}
            </Button>
          </PopoverTrigger>
          <PopoverContent
            className="w-auto p-0"
            align="end"
            // the Select returns focus to its trigger as it closes — don't treat that as "dismiss"
            onFocusOutside={(e) => e.preventDefault()}
          >
            <Calendar
              mode="range"
              numberOfMonths={2}
              defaultMonth={selected?.from}
              selected={selected}
              onSelect={(r) => onChange("custom", { from: r?.from && toIso(r.from), to: r?.to && toIso(r.to) })}
            />
          </PopoverContent>
        </Popover>
      )}
    </div>
  )
}
