import { errorId, type DraftErrors } from './fieldErrors'

export function FieldError({ errors, field }: { errors: DraftErrors; field: string }) {
  if (!errors[field]) return null
  return (
    <small className="p-field-error" id={errorId(field)}>
      {errors[field]}
    </small>
  )
}
