import { StaffChatView } from '../../branchStaff/pages/Chat'
import { ManagerChatView } from '../pages/ChatPage'
import type { Conversation } from '../data/portalData'
import type { Workspace } from './branchApi'
export function BranchChat({
  data,
  actor,
  manager,
  send,
}: {
  data: Workspace
  actor: string
  manager: boolean
  send: (id: string, text: string) => Promise<boolean>
}) {
  const chats: Conversation[] = data.members
    .filter((m) => m.id !== actor)
    .map((m) => ({
      id: m.id,
      name: m.name,
      username: m.username,
      role: m.roles.join(', '),
      initials: m.name
        .split(' ')
        .map((w) => w[0])
        .slice(0, 2)
        .join(''),
      messages: data.entries
        .filter((e) => e.kind === 'Message' &&
          ((e.actorId === actor && e.recipientId === m.id) || (e.actorId === m.id && e.recipientId === actor)))
        .reverse()
        .map((e) => ({
          id: e.id,
          from: e.actorId === actor ? 'me' : 'them',
          text: e.note,
          time: new Date(e.createdUtc).toLocaleString(),
        })),
    }))
  if (manager)
    return (
      <ManagerChatView
        chats={chats}
        contacts={chats}
        branch={data.member.name}
        addContact={() => {}}
        sendMessage={send}
      />
    )
  return (
    <StaffChatView
      branch={data.member.name}
      directory={chats}
      addChat={() => {}}
      sendMessage={send}
      chats={chats.map((c) => ({
        ...c,
        snippet: c.messages.at(-1)?.text ?? '',
        messages: c.messages.map((m, index) => ({
          id: index,
          from: m.from === 'me' ? 'me' : 'other',
          body: m.text,
          time: m.time,
        })),
      }))}
    />
  )
}
