/** The name row at the top of the account settings. */
export function AccountSummary({
  name,
  detail,
  photo = '',
  status,
}: {
  name: string
  detail: string
  photo?: string
  status?: string
}) {
  const initials = name
    .split(/[\s.]+/)
    .map((part) => part.charAt(0))
    .slice(0, 2)
    .join('')
    .toUpperCase()
  return (
    <div className="p10-account-summary">
      <span className="sp-profile-avatar" aria-hidden="true">
        {photo ? <img src={photo} alt="" /> : initials}
      </span>
      <div>
        <strong>{name}</strong>
        <p>{detail}</p>
      </div>
      {status && <span className="p10-account-status">{status}</span>}
    </div>
  )
}
