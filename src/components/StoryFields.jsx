export function Field({ id, label, children }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children}
    </div>
  );
}

/** The three texts of a stop in one language. `texts` always has all three, empty or not. */
export default function StoryFields({ id, language, texts, text, onChange }) {
  const field = (name) => ({
    id: `${id}-${name}`,
    lang: language,
    value: texts[name],
    onChange: (event) => onChange({ [name]: event.target.value }),
  });
  return (
    <>
      <Field id={`${id}-title`} label={text.storyTitle}>
        <input type="text" maxLength={200} {...field('title')} />
      </Field>
      <Field id={`${id}-whatToLookFor`} label={text.whatToLookFor}>
        <textarea rows={3} maxLength={5000} {...field('whatToLookFor')} />
      </Field>
      <Field id={`${id}-whyItMatters`} label={text.whyItMatters}>
        <textarea rows={3} maxLength={5000} {...field('whyItMatters')} />
      </Field>
    </>
  );
}
