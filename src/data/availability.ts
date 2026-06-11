export interface Slot {
  time: string;
  available: boolean;
}

export interface DayAvailability {
  gpId: string;
  date: string;
  slots: Slot[];
}

const START_MINUTES = 9 * 60;       // 09:00
const END_MINUTES = 16 * 60 + 30;   // 16:30
const SLOT_INTERVAL = 30;

// Returns all slots including unavailable ones — callers display the full schedule.
export function generateAvailability(gpId: string): DayAvailability {
  const date = new Date().toISOString().slice(0, 10);

  const slots: Slot[] = [];
  for (let totalMinutes = START_MINUTES; totalMinutes <= END_MINUTES; totalMinutes += SLOT_INTERVAL) {
    const hour = Math.floor(totalMinutes / 60);
    const minute = totalMinutes % 60;
    const time = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
    slots.push({ time, available: Math.random() > 0.5 });
  }

  return { gpId, date, slots };
}
