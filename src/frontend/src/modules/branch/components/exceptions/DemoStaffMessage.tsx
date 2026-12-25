import { useState } from 'react'
import { staffTeams, type staffMessageTemplates } from '../../data/demo/exceptions'
import { messageSubjectLimit, messageTextLimit } from '../../services/branchRules'
import type { StaffMessage } from '../../types/branchTypes'
import { showBranchPopup } from '../branchPopupEvents'

export function DemoStaffMessage({
  template,
  onSend,
}: {
  template: (typeof staffMessageTemplates)[number]
  onSend: (message: StaffMessage) => void
}) {
  const { type } = template
  const [recipient, setRecipient] = useState<string>(template.recipient)
  const [subject, setSubject] = useState<string>(type)
  const [body, setBody] = useState<string>(template.body)
  const [feedback, setFeedback] = useState('')

  const send = () => {
    if (!body.trim() || !subject.trim()) {
      setFeedback('Subject and message are required.')
      return
    }
    setFeedback('')
    onSend({
      id: `SM-${Date.now()}`,
      type,
      subject,
      body,
      recipient,
      date: new Date().toLocaleString(),
    })
    showBranchPopup({ kind: template.popup, recipient, subject })
  }

  return (
    <div className="bp-draft">
      <div className="bp-draft-heading">
        <strong>{type} message</strong>
        <span className="bp-pill">Draft · not sent</span>
      </div>
      <div className="bp-highlight">{template.product}</div>
      <div className="bp-form-grid">
        <label>
          To · Moratuwa Branch staff
          <select value={recipient} onChange={(event) => setRecipient(event.target.value)}>
            {staffTeams.map((team) => (
              <option key={team}>{team}</option>
            ))}
          </select>
        </label>
        <label>
          Template
          <select defaultValue={type}>
            <option>{type}</option>
            <option>General instruction</option>
          </select>
        </label>
      </div>
      <label>
        Subject
        <input
          value={subject}
          maxLength={messageSubjectLimit}
          onChange={(event) => setSubject(event.target.value)}
        />
      </label>
      <label>
        Editable message
        <textarea
          value={body}
          maxLength={messageTextLimit}
          onChange={(event) => setBody(event.target.value)}
          rows={8}
        />
      </label>
      <div className="bp-draft-actions">
        <button
          className="bp-secondary"
          onClick={() =>
            setFeedback('Draft remains on this page. Save/Send to persist it locally.')
          }
        >
          Save draft
        </button>
        <button className="bp-primary" onClick={send}>
          Send staff message
        </button>
      </div>
      {feedback && (
        <p className="bp-feedback" role="status">
          {feedback}
        </p>
      )}
    </div>
  )
}
