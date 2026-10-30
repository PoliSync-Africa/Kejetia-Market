export type EstimatedReadyWindow = {
  startAt: Date;
  endAt: Date;
  timeZone: "Africa/Accra";
  basis: "default_1_to_2_business_days";
};

function addBusinessDays(date: Date, days: number) {
  const result = new Date(date);
  let added = 0;
  while (added < days) {
    result.setUTCDate(result.getUTCDate() + 1);
    const day = result.getUTCDay();
    if (day !== 0 && day !== 6) added += 1;
  }
  return result;
}

function atUtcTime(date: Date, hour: number) {
  const result = new Date(date);
  result.setUTCHours(hour, 0, 0, 0);
  return result;
}

/**
 * Conservative default estimate for in-stock orders when sellers have not
 * configured preparation times. Ghana uses UTC year-round. This is an estimate,
 * not a delivery promise; seller confirmation remains authoritative.
 */
export function estimateOrderReadyWindow(verifiedAt = new Date()): EstimatedReadyWindow {
  const firstBusinessDay = addBusinessDays(verifiedAt, 1);
  const secondBusinessDay = addBusinessDays(verifiedAt, 2);
  return {
    startAt: atUtcTime(firstBusinessDay, 14),
    endAt: atUtcTime(secondBusinessDay, 17),
    timeZone: "Africa/Accra",
    basis: "default_1_to_2_business_days"
  };
}

export function formatReadyWindow(window: { startAt: Date | string; endAt: Date | string }) {
  const formatter = new Intl.DateTimeFormat("en-GH", {
    timeZone: "Africa/Accra",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true
  });
  return `${formatter.format(new Date(window.startAt))} – ${formatter.format(new Date(window.endAt))}`;
}
