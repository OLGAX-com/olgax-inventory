import { useState, type FormEvent } from 'react'
import type { SaveBranchRecord, Workspace } from '../../real/branchApi'
import { messageSubjectLimit, messageTextLimit } from '../../services/branchRules'
import { memberName, staffMembersOf } from '../../services/branchViews'
import { Panel } from '../ui/BranchUI'

export function StaffMessageForm({ data, save }: { data: Workspace; save: SaveBranchRecord }) {
  const [recipient, setRecipient] = useState('')
  const [subject, setSubject] = useState('Branch stock exception follow-up')
  const [body, setBody] = useState(
    'Please review the reported item and advise on the next branch action.',
  )
  const [feedback, setFeedback] = useState('')

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!recipient || !subject.trim() || !body.trim()) return
    setFeedback('')
    const saved = await save('entries', 'POST', {
      kind: 'Message',
      recipientId: recipient,
      note: `${subject.trim()}: ${body.trim()}`,
      skuId: null,
      quantity: 0,
    })
    if (!saved) return
    setFeedback('Private message sent to the selected branch staff member.')
    setBody('')
  }

  return (
    <Panel
      title="Quick staff messages"
      subtitle="Messages are private and stored through the branch messaging API."
    >
      <form className="bp-draft" onSubmit={(event) => void send(event)}>
        <div className="bp-form-grid">
          <label>
            To · Branch staff
            <select
              required
              value={recipient}
              onChange={(event) => setRecipient(event.target.value)}
            >
              <option value="">Choose staff member</option>
              {staffMembersOf(data).map((member) => (
                <option value={member.id} key={member.id}>
                  {member.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Subject
            <input
              value={subject}
              onChange={(event) => setSubject(event.target.value)}
              required
              maxLength={messageSubjectLimit}
            />
          </label>
        </div>
        <label>
          Editable message
          <textarea
            value={body}
            onChange={(event) => setBody(event.target.value)}
            rows={5}
            required
            maxLength={messageTextLimit}
          />
        </label>
        <div className="bp-draft-actions">
          <span>Stored as a private branch message.</span>
          <button className="bp-primary">Send staff message</button>
        </div>
        {feedback && <p role="status">{feedback}</p>}
      </form>
    </Panel>
  )
}

export function StaffMessageHistory({ data }: { data: Workspace }) {
  const messages = data.entries.filter((entry) => entry.kind === 'Message')
  return (
    <Panel
      title="Staff communication history"
      subtitle="Persisted private messages involving this branch."
      action={<span className="bp-pill">{messages.length} messages</span>}
    >
      {messages.map((message) => (
        <div className="bp-sent-message" key={message.id}>
          <span>▤</span>
          <div>
            <b>{message.note}</b>
            <small>
              {memberName(data, message.actorId)} to {memberName(data, message.recipientId)}
            </small>
            <em>{new Date(message.createdUtc).toLocaleString()}</em>
          </div>
          <span className="bp-status bp-status--approved">Stored</span>
        </div>
      ))}
      {!messages.length && <p>No branch messages yet.</p>}
    </Panel>
  )
}
