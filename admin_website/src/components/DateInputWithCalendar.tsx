import { useRef } from 'react';
import { Calendar } from 'lucide-react';

interface DateInputWithCalendarProps {
  value: string;
  onChange: (nextValue: string) => void;
  placeholder?: string;
}

export function DateInputWithCalendar({
  value,
  onChange,
  placeholder = 'YYYY-MM-DD',
}: DateInputWithCalendarProps) {
  const hiddenPickerRef = useRef<HTMLInputElement>(null);

  const openCalendarPicker = () => {
    const pickerInput = hiddenPickerRef.current;
    if (!pickerInput) {
      return;
    }

    if (typeof pickerInput.showPicker === 'function') {
      pickerInput.showPicker();
    } else {
      pickerInput.focus();
      pickerInput.click();
    }
  };

  return (
    <div className="relative mt-1 flex items-center">
      <input
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        maxLength={10}
        className="w-full rounded-lg border border-slate-300 py-2 pr-10 pl-3 text-sm focus:border-indigo-500 focus:outline-none"
      />
      <button
        type="button"
        onClick={openCalendarPicker}
        className="absolute right-2 rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-indigo-600"
        title="Pick date from calendar"
        aria-label="Pick date from calendar"
      >
        <Calendar className="h-4 w-4" />
      </button>
      <input
        ref={hiddenPickerRef}
        type="date"
        value={/^\d{4}-\d{2}-\d{2}$/.test(value) ? value : ''}
        onChange={(event) => onChange(event.target.value)}
        tabIndex={-1}
        aria-hidden="true"
        className="pointer-events-none absolute right-2 h-0 w-0 opacity-0"
      />
    </div>
  );
}
