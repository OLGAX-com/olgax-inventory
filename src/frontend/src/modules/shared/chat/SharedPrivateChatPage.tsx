import { useCallback, useContext, useMemo, useState } from 'react'
import type { Session } from '../../../services/auth'
import { createPrivateChatService } from '../../purchasing/chat/service'
import type { PrivateChatService } from '../../purchasing/chat/types'
import { ChatPage } from './ChatPage'
import { ChatSessionContext } from './chatSessionContext'
import { contactView, conversationViews } from './conversationViews'
import { DemoChatReset } from './DemoChatReset'
import type { SharedChatRole } from './types'
import { usePrivateChat } from './usePrivateChat'

type SharedPrivateChatPageProps = {
  session: Session
  search: string
  contactSearch?: string
  service?: PrivateChatService
  onReauthenticate?: () => void
  description?: string
  searchHelp?: string
}

/** Connects the chat screen to the chat API (Real mode) or to this browser (Demo mode). */
export function SharedPrivateChatPage({
  session,
  search,
  contactSearch,
  service: suppliedService,
  onReauthenticate,
  description,
  searchHelp,
}: SharedPrivateChatPageProps) {
  const portal = useContext(ChatSessionContext)
  const real = session.mode === 'real'
  const portalService = real ? portal?.service : undefined
  const [expiredSession, setExpiredSession] = useState<Session | null>(null)
  const sessionExpired = expiredSession === session || (real && portal?.expired === true)
  const service = useMemo(
    () =>
      suppliedService ??
      portalService ??
      createPrivateChatService({ session, onSessionExpired: () => setExpiredSession(session) }),
    [suppliedService, portalService, session],
  )
  const chat = usePrivateChat(service, real && !sessionExpired)
  const { snapshot, runAction } = chat

  const searchContacts = useCallback(
    async (query: string, page: number, role?: SharedChatRole, signal?: AbortSignal) => {
      if (!service.searchContactPage) throw new Error('Contact search is unavailable.')
      const result = await service.searchContactPage(query, page, role, signal)
      return { ...result, items: result.items.map(contactView) }
    },
    [service],
  )
  const openConversation = (id: string) => runAction(() => service.open(id), id)
  const { loadOlder, clear } = service

  if (sessionExpired)
    return (
      <div className="sp-chat-error" role="alert">
        Your chat session expired. Sign in again.
        {onReauthenticate && (
          <button type="button" onClick={onReauthenticate}>
            Return to sign in
          </button>
        )}
      </div>
    )

  return (
    <div className="sp-chat-workspace">
      {snapshot?.storageWarning && (
        <p className="p-storage-warning" role="alert">
          {snapshot.storageWarning}
        </p>
      )}
      {chat.pollingWarning && (
        <p className="sp-chat-feedback" role="status">
          {chat.pollingWarning}
        </p>
      )}
      <ChatPage
        conversations={snapshot ? conversationViews(snapshot) : []}
        contacts={snapshot?.contacts.map(contactView) ?? []}
        loading={chat.loading}
        error={chat.error || undefined}
        selectedConversationId={chat.activeContactId}
        onRetry={chat.retry}
        description={description}
        searchHelp={searchHelp}
        initialSearch={search}
        initialContactSearch={contactSearch}
        deliveryMode={real ? 'live' : 'local'}
        service={{
          selectConversation: openConversation,
          addContact: (contact) => openConversation(contact.id),
          searchContacts: real && service.searchContactPage ? searchContacts : undefined,
          loadOlder: loadOlder && ((id) => runAction(() => loadOlder(id))),
          clearConversation: clear && ((id) => runAction(() => clear(id), id)),
          sendMessage: async (id, text) => {
            await runAction(() => service.send(id, text))
            return true
          },
        }}
        actions={
          <>
            <p className="sp-chat-info" role="status">
              {real
                ? 'REAL MODE · Messages are persisted by the authenticated API. Server authorization controls access; this chat does not claim end-to-end encryption.'
                : 'DEMO MODE · Fictional messages stay in this browser and are not delivered to other users.'}
            </p>
            {!real && <DemoChatReset disabled={!snapshot} onReset={chat.resetDemo} />}
          </>
        }
      />
    </div>
  )
}
