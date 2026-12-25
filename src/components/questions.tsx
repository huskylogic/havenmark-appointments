import type { Question } from "@/lib/types";

/** The fields for a service's questions. `optional` lets the owner leave any of them blank. */
export default function Questions({ questions, optional = false }: { questions: Question[]; optional?: boolean }) {
  return questions.map((q) => {
    const name = `q_${q.id}`;
    const text = <span>{q.label}{!q.required && !optional && <span className="meta"> optional</span>}</span>;
    if (q.kind === "short") return <label key={q.id}>{text}<input name={name} maxLength={300} /></label>;
    if (q.kind === "long") return <label key={q.id}>{text}<textarea name={name} maxLength={2000} /></label>;
    return (
      <fieldset key={q.id}>
        <legend>{text}</legend>
        <div className="row" style={{ columnGap: 20 }}>{(q.kind === "yesno" ? ["Yes", "No"] : q.options).map((o) => <label className="c" key={o}><input type="radio" name={name} value={o} />{o}</label>)}</div>
      </fieldset>
    );
  });
}
