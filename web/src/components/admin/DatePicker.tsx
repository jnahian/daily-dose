import { useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { dateParamToLocalDate, formatDate, localDateToParam } from '../../utils/adminFormat';

interface DatePickerProps {
  /** The chosen day as `YYYY-MM-DD`, or '' for none. */
  value: string;
  onChange: (value: string) => void;
  /** Names the field for screen readers, e.g. "Date". */
  label: string;
}

/** A single-day field: a button that opens a calendar and closes on a pick. */
export function DatePicker({ value, onChange, label }: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const selected = dateParamToLocalDate(value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          aria-label={value ? `${label}: ${formatDate(value)}` : label}
          className={`w-full justify-start font-normal ${value ? '' : 'text-placeholder'}`}
        >
          <CalendarDays aria-hidden="true" />
          {value ? formatDate(value) : 'Pick a date'}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-0">
        <Calendar
          mode="single"
          selected={selected}
          defaultMonth={selected}
          onSelect={day => {
            if (!day) return;
            onChange(localDateToParam(day));
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
