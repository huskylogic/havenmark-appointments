import DaysOff from "@/components/days-off";
import { SaveForm } from "@/components/save-form";
import { getSession } from "@/lib/session";
import { ZONES, zoneName } from "@/lib/when";
import { saveHours } from "../actions";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const Pick = ({ name, label, value, options }: { name: string; label: string; value: number; options: [number, string][] }) => (
  <label>{label}<select name={name} defaultValue={value}>{(options.some(([v]) => v === value) ? options : [...options, [value, String(value)] as [number, string]]).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
);

export default async function HoursPage() {
  const { page: p } = await getSession();
  return (
    <>
      <div className="head"><h1>Working hours</h1><p className="meta">Clients only see times that fit these rules.</p></div>
      <SaveForm action={saveHours}>
        <section className="card pad">
          {[1, 2, 3, 4, 5, 6, 0].map((i) => (
            <div className="h" key={i}>
              <label className="c"><input type="checkbox" name={`on${i}`} defaultChecked={p.hours[i].on} />{DAYS[i]}</label>
              <input type="time" name={`from${i}`} aria-label={`${DAYS[i]} start`} defaultValue={p.hours[i].from} />
              <span className="meta">to</span>
              <input type="time" name={`to${i}`} aria-label={`${DAYS[i]} end`} defaultValue={p.hours[i].to} />
            </div>
          ))}
        </section>
        <section className="card pad stack">
          <h2>Booking rules</h2>
          <div className="grid">
            <Pick name="buffer_min" label="Gap between appointments" value={p.buffer_min} options={[[0, "None"], [10, "10 min"], [15, "15 min"], [30, "30 min"], [45, "45 min"], [60, "1 hour"]]} />
            <Pick name="notice_hours" label="Earliest someone can book" value={p.notice_hours} options={[[0, "Right away"], [4, "4 hours ahead"], [12, "12 hours ahead"], [24, "1 day ahead"], [48, "2 days ahead"]]} />
            <Pick name="ahead_days" label="How far ahead" value={p.ahead_days} options={[[14, "2 weeks"], [30, "30 days"], [60, "60 days"], [90, "90 days"]]} />
            <Pick name="max_per_day" label="Most per day" value={p.max_per_day} options={[[0, "No limit"], [2, "2"], [3, "3"], [4, "4"], [6, "6"], [8, "8"]]} />
            <label>Time zone<select name="tz" defaultValue={p.tz}>{[...new Set([p.tz, ...ZONES])].map((z) => <option key={z} value={z}>{zoneName(z)}</option>)}</select></label>
          </div>
        </section>
        <section className="card pad stack"><h2>Days off</h2><DaysOff initial={p.days_off} /></section>
      </SaveForm>
    </>
  );
}
