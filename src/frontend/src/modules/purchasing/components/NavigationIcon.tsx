/** A menu icon in the text colour of its menu item, so the current page has a blue icon. */
export function NavigationIcon({ name }: { name: string }) {
  const src = new URL(`../assets/light-${name}.svg`, import.meta.url).href
  return (
    <span
      className="p01-nav-icon"
      aria-hidden="true"
      style={{ maskImage: `url(${JSON.stringify(src)})` }}
    />
  )
}
