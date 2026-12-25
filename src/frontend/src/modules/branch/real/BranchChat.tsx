import { ManagerChatView } from '../pages/ChatPage'
import type { Conversation } from '../data/portalData'
import type { Workspace } from './branchApi'
export function BranchChat({
  data,
  actor,
  send,
}: {
  data: Workspace
  actor: string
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
        .filter(
          (e) =>
            e.kind === 'Message' &&
            ((e.actorId === actor && e.recipientId === m.id) ||
              (e.actorId === m.id && e.recipientId === actor)),
        )
        .reverse()
        .map((e) => ({
          id: e.id,
          from: e.actorId === actor ? 'me' : 'them',
          text: e.note,
          time: new Date(e.createdUtc).toLocaleString(),
        })),
    }))
  return (
    <ManagerChatView
      chats={chats}
      contacts={chats}
      branch={data.member.name}
      deliveryMode="live"
      sendMessage={send}
    />
  )
}
