export function CategoryBreakdown({
  displayCategories,
}: {
  displayCategories: { label: string; pct: number; color: string }[]
}) {
  return (
    <section className="wm-card">
      <div>
        <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Stock by category</h3>
        <p>Distribution of stock units</p>
      </div>
      <div className="wm-category-bar-list">
        {displayCategories.map((cat) => (
          <div key={cat.label} className="wm-category-bar-item">
            <div className="wm-category-bar-head">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                <span
                  style={{
                    width: '9px',
                    height: '9px',
                    borderRadius: '3px',
                    backgroundColor: cat.color,
                  }}
                />
                {cat.label}
              </span>
              <strong>{cat.pct}%</strong>
            </div>
            <div className="wm-progress-bar">
              <div
                className="wm-progress-fill"
                style={{ width: `${cat.pct}%`, backgroundColor: cat.color }}
              />
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
