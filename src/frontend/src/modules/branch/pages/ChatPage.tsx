import { ChatPage as SharedChatPage } from '../../shared'
import { useBranchDemo } from '../data/branchDemoStore'
import { seedChats } from '../data/portalData'
import type { ChatMessage } from '../types/branchTypes'

export function ChatPage() {
  const { chats, setChats } = useBranchDemo()
  async function sendMessage(chatId: string, text: string) {
    const message: ChatMessage = {
      id: 'm-' + Date.now(),
      from: 'me',
      text,
      time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
    }
    setChats((all) =>
      all.map((chat) =>
        chat.id === chatId ? { ...chat, messages: [...chat.messages, message] } : chat,
      ),
    )
    return true
  }
  return (
    <SharedChatPage
      conversations={chats}
      contacts={seedChats}
      service={{
        sendMessage,
        addContact: (contact) =>
          setChats((all) =>
            all.some((chat) => chat.id === contact.id)
              ? all
              : [...all, { ...contact, messages: [] }],
          ),
      }}
    />
  )
}
