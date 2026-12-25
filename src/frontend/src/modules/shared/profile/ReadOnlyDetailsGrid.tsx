export type ReadOnlyDetail = { label: string; value: string }

export function ReadOnlyDetailsGrid({
  fields,
  columns = 4,
}: {
  fields: ReadOnlyDetail[]
  columns?: 2 | 3 | 4
}) {
  return (
    <div className={`sp-details-grid sp-details-grid--${columns}`}>
      {fields.map(({ label, value }) => (
        <label key={label}>
          {label}
          <input readOnly value={value} />
        </label>
      ))}
    </div>
  )
}
