import { TestPicker, useLab } from "./ui";
import { useState } from "react";
export function Family({ value, set, people, edit, remember, keep }) {
  const { lab } = useLab();
  const [revision, refresh] = useState(0);
  const key = "tv.family." + (lab?.slug || "default") + "." + value.phone;
  const saved = JSON.parse(localStorage.getItem(key) || "[]");
  function change(i, patch) {
    if (!i) set({ ...value, ...patch });
    edit(people.map((p, index) => (index === i ? { ...p, ...patch } : p)));
  }
  return (
    <section className="stack">
      {saved.length > 0 && (
        <button
          type="button"
          className="textbtn"
          onClick={() => {
            localStorage.removeItem(key);
            refresh(revision + 1);
          }}
        >
          Forget saved profiles on this device
        </button>
      )}
      {people.map((p, i) => (
        <div className="stack" key={i}>
          {people.length > 1 && (
            <h3>
              Member {i + 1} {i === 0 && "· " + value.name}
            </h3>
          )}
          {!!saved.length && (
            <label>
              Saved profile
              <select
                value=""
                onChange={(e) => change(i, saved[e.target.value])}
              >
                <option value="">Choose a member</option>
                {saved.map((profile, index) => (
                  <option key={index} value={index}>
                    {profile.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {i > 0 && (
            <>
              <label>
                Member {i + 1} name
                <input
                  required
                  minLength={2}
                  maxLength={100}
                  value={p.name}
                  onChange={(e) => change(i, { name: e.target.value })}
                />
              </label>
              <div className="pair">
                <label>
                  Member {i + 1} age
                  <input
                    type="number"
                    required
                    min="0"
                    max="120"
                    value={p.age}
                    onChange={(e) => change(i, { age: e.target.value })}
                  />
                </label>
                <label>
                  Member {i + 1} gender
                  <select
                    required
                    value={p.gender}
                    onChange={(e) => change(i, { gender: e.target.value })}
                  >
                    <option value="">Select</option>
                    <option>Male</option>
                    <option>Female</option>
                    <option>Other</option>
                  </select>
                </label>
              </div>
            </>
          )}
          {people.length > 1 && (
            <details>
              <summary className="cursor-pointer kesariya">
                Edit tests ({p.ids.length})
              </summary>
              <TestPicker ids={p.ids} set={(ids) => change(i, { ids })} />
            </details>
          )}
        </div>
      ))}
      <label className="row">
        <input
          type="checkbox"
          checked={remember}
          onChange={(e) => keep(e.target.checked)}
        />
        Remember names, ages and genders on this device
      </label>
    </section>
  );
}
