// Which reminders to send today. Same rules and texts as api/_dates.js (Supabase).

export const TIME_ZONE = 'Asia/Ho_Chi_Minh';
const DAY = 86_400_000;

/** Today in Vietnam, as a UTC-midnight Date. */
const todayIn = (timeZone: string, now: Date) =>
  new Date(
    new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now),
  );

const ordinal = (n: number) => {
  const endings = ['th', 'st', 'nd', 'rd'];
  const rest = n % 100;
  return n + (endings[(rest - 20) % 10] || endings[rest] || endings[0]);
};

/** The date `years` after `start`, keeping Feb 29 on Feb 28 in other years. */
function addYears(start: Date, years: number) {
  const [y, m] = [start.getUTCFullYear() + years, start.getUTCMonth()];
  const date = new Date(Date.UTC(y, m, start.getUTCDate()));
  return date.getUTCMonth() === m ? date : new Date(Date.UTC(y, m + 1, 0));
}

/** `startDate` is "YYYY-MM-DD". */
export function occasions(startDate: string, now = new Date()) {
  const start = new Date(startDate);
  const today = todayIn(TIME_ZONE, now);
  const days = Math.round((today.getTime() - start.getTime()) / DAY);
  const out: { title: string; body: string }[] = [];
  if (!(days >= 0)) return out;

  // Anniversaries: on the day, the day before, a week before.
  for (const ahead of [0, 1, 7]) {
    const target = new Date(today.getTime() + ahead * DAY);
    const years = target.getUTCFullYear() - start.getUTCFullYear();
    if (years <= 0 || addYears(start, years).getTime() !== target.getTime())
      continue;
    if (ahead === 0)
      out.push({
        title: `💕 Happy ${ordinal(years)} anniversary!`,
        body: `${years} ${years === 1 ? 'year' : 'years'} of us today. Go celebrate 🥂`,
      });
    else if (ahead === 1)
      out.push({
        title: `🗓 Your ${ordinal(years)} anniversary is tomorrow`,
        body: 'Got a plan (or a gift)? 🎁',
      });
    else
      out.push({
        title: `🗓 Your ${ordinal(years)} anniversary is in a week`,
        body: 'Time to plan something special ✨',
      });
  }

  // Every 100 days.
  if (days > 0 && days % 100 === 0)
    out.push({
      title: `🎉 ${days.toLocaleString('en-US')} days together today!`,
      body: 'Another hundred days of us 💖',
    });
  else if ((days + 1) % 100 === 0)
    out.push({
      title: `✨ Tomorrow is day ${(days + 1).toLocaleString('en-US')}`,
      body: 'A little milestone is coming 💌',
    });

  // Every month (not on the anniversary itself).
  const months =
    (today.getUTCFullYear() - start.getUTCFullYear()) * 12 +
    today.getUTCMonth() -
    start.getUTCMonth();
  if (
    today.getUTCDate() === start.getUTCDate() &&
    months > 0 &&
    months % 12 !== 0
  )
    out.push({
      title: `💗 ${months} months together today`,
      body: 'Say something sweet to each other 🥰',
    });
  return out;
}
