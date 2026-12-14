export type CheckoutScheduleKind = "none" | "match" | "early" | "early_time" | "past";

export type CheckoutScheduleEvaluation = {
  allowed: boolean;
  canOverride: boolean;
  kind: CheckoutScheduleKind;
  message: string | null;
};

export function normalizeCheckoutTime(rawTime: string | null | undefined): {
  time24: string;
  time12: string;
} {
  let h24 = 11;
  let mins = "00";

  if (rawTime && rawTime.trim()) {
    const clean = rawTime.trim();
    const amPmMatch = clean.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
    if (amPmMatch) {
      let hours = Number(amPmMatch[1]);
      mins = amPmMatch[2]!;
      const meridiem = amPmMatch[3]!.toUpperCase();
      if (meridiem === "PM" && hours < 12) hours += 12;
      if (meridiem === "AM" && hours === 12) hours = 0;
      if (Number.isFinite(hours) && hours >= 0 && hours <= 23) h24 = hours;
    } else if (/^\d{1,2}:\d{2}/.test(clean)) {
      const [hRaw, mRaw] = clean.split(":");
      const parsedH = Number(hRaw);
      if (Number.isFinite(parsedH) && parsedH >= 0 && parsedH <= 23) {
        h24 = parsedH;
        mins = (mRaw ?? "00").slice(0, 2).padStart(2, "0");
      }
    }
  }

  const time24 = `${String(h24).padStart(2, "0")}:${mins}`;
  const meridiem = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const time12 = `${h12}:${mins} ${meridiem}`;
  return { time24, time12 };
}

export function formatCheckoutDateShort(isoDate: string): string {
  if (!isoDate) return isoDate;
  const parsed = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function evaluateCheckoutSchedule(params: {
  scheduledCheckOutDate: string;
  hotelCheckOutTime?: string | null;
  today: string;
  nowTime24: string;
}): CheckoutScheduleEvaluation {
  const { scheduledCheckOutDate, hotelCheckOutTime, today, nowTime24 } = params;
  const { time24, time12 } = normalizeCheckoutTime(hotelCheckOutTime);
  const { time12: nowTime12 } = normalizeCheckoutTime(nowTime24);
  const scheduledLabel = formatCheckoutDateShort(scheduledCheckOutDate);
  const todayLabel = formatCheckoutDateShort(today);

  if (today > scheduledCheckOutDate) {
    return {
      allowed: false,
      canOverride: false,
      kind: "past",
      message: `Scheduled checkout date & time was ${scheduledLabel} • ${time12}, while today is ${todayLabel} (${nowTime12}).`,
    };
  }

  if (today < scheduledCheckOutDate) {
    return {
      allowed: false,
      canOverride: true,
      kind: "early",
      message: `Scheduled checkout date & time is ${scheduledLabel} • ${time12}, while today is ${todayLabel} (${nowTime12}). This is not the scheduled checkout time. Are you sure you want to checkout?`,
    };
  }

  if (today === scheduledCheckOutDate && nowTime24 < time24) {
    return {
      allowed: false,
      canOverride: true,
      kind: "early_time",
      message: `Scheduled checkout time is ${time12} on ${scheduledLabel}, while current time is ${nowTime12}. This is not the scheduled checkout time. Are you sure you want to checkout?`,
    };
  }

  return {
    allowed: true,
    canOverride: true,
    kind: "match",
    message: null,
  };
}
