import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { AppointmentStatus } from '../types';

export interface BusySchedule {
  scheduledStart: string;
  scheduledEnd: string;
  status: AppointmentStatus;
}

interface ScheduleCalendarProps {
  month: Date;
  selectedDate: string;
  minDate: string;
  schedule: BusySchedule[];
  onMonthChange: (nextMonth: Date) => void;
  onSelectDate: (date: string) => void;
}

export const formatCalendarDate = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const ScheduleCalendar: React.FC<ScheduleCalendarProps> = ({
  month,
  selectedDate,
  minDate,
  schedule,
  onMonthChange,
  onSelectDate,
}) => {
  const firstOfMonth = new Date(month.getFullYear(), month.getMonth(), 1);
  const gridStart = new Date(
    firstOfMonth.getFullYear(),
    firstOfMonth.getMonth(),
    1 - firstOfMonth.getDay(),
  );
  const days = Array.from({ length: 42 }, (_, index) => {
    const date = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + index);
    return {
      date,
      key: formatCalendarDate(date),
      inMonth: date.getMonth() === month.getMonth(),
      busyCount: schedule.filter((item) => {
        const start = new Date(item.scheduledStart);
        const end = new Date(item.scheduledEnd);
        const dayStart = new Date(date.getFullYear(), date.getMonth(), date.getDate());
        const dayEnd = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);
        return start < dayEnd && end > dayStart;
      }).length,
    };
  });
  const currentMonth = new Date();
  const previousMonth = new Date(month.getFullYear(), month.getMonth() - 1, 1);
  const canGoBack =
    previousMonth.getFullYear() > currentMonth.getFullYear() ||
    (previousMonth.getFullYear() === currentMonth.getFullYear() &&
      previousMonth.getMonth() >= currentMonth.getMonth());

  return (
    <div className="schedule-calendar" aria-label="Appointment calendar">
      <div className="schedule-calendar__header">
        <button
          type="button"
          className="schedule-calendar__month-button"
          aria-label="Previous month"
          disabled={!canGoBack}
          onClick={() => onMonthChange(previousMonth)}
        >
          <ChevronLeft size={19} />
        </button>
        <h4>
          {month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
        </h4>
        <button
          type="button"
          className="schedule-calendar__month-button"
          aria-label="Next month"
          onClick={() => onMonthChange(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
        >
          <ChevronRight size={19} />
        </button>
      </div>
      <div className="schedule-calendar__grid" role="grid">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
          <span className="schedule-calendar__weekday" key={day} role="columnheader">
            {day}
          </span>
        ))}
        {days.map(({ date, key, inMonth, busyCount }) => {
          const disabled = !inMonth || key < minDate;
          return (
            <button
              type="button"
              role="gridcell"
              key={key}
              className={[
                'schedule-calendar__day',
                inMonth ? '' : 'is-outside',
                key === selectedDate ? 'is-selected' : '',
                key === minDate ? 'is-today' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              disabled={disabled}
              aria-label={`${date.toLocaleDateString(undefined, {
                weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
              })}${busyCount ? `, ${busyCount} scheduled appointment${busyCount === 1 ? '' : 's'}` : ', no scheduled appointments'}`}
              aria-pressed={key === selectedDate}
              onClick={() => onSelectDate(key)}
            >
              <span>{date.getDate()}</span>
              {busyCount > 0 && (
                <span className="schedule-calendar__count" aria-hidden="true">
                  {busyCount}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <p className="schedule-calendar__legend">
        <span className="schedule-calendar__legend-mark" /> Scheduled appointments
      </p>
    </div>
  );
};
