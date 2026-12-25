export type CatalogueSection = 'proposals' | 'offers'

const sections: [CatalogueSection, string][] = [
  ['proposals', 'Product Proposals'],
  ['offers', 'My Product Offers'],
]

export function SectionTabs({
  selected,
  onChange,
}: {
  selected: CatalogueSection
  onChange: (section: CatalogueSection) => void
}) {
  return (
    <nav className="srm-offer-tabs" aria-label="Supplier catalog and proposals">
      {sections.map(([section, label]) => (
        <button
          key={section}
          type="button"
          aria-current={selected === section ? 'page' : undefined}
          className={selected === section ? 'selected' : ''}
          onClick={() => onChange(section)}
        >
          {label}
        </button>
      ))}
    </nav>
  )
}
