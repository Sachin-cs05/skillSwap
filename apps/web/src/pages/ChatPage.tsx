import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Phone,
  Video,
  Search,
  MessageSquare,
  ArrowLeft,
  Loader2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.js';
import { useSocket } from '../context/SocketContext.js';
import { apiService } from '../services/api.js';
import { ConversationItem } from '../components/chat/ConversationItem.js';
import { ChatMessage } from '../components/chat/ChatMessage.js';
import { MessageComposer } from '../components/chat/MessageComposer.js';
import { TypingIndicator } from '../components/chat/TypingIndicator.js';
import { EmptyState, Avatar, Alert, Button } from '../components/ui/index.js';
import { SOCKET_EVENTS } from '@skillswap/shared';
import type {
  ConversationDto,
  MessageDto,
  MessageType,
  MessageMetadata,
} from '@skillswap/shared';

const MESSAGE_PAGE_SIZE = 40;

function mergeMessages(existing: MessageDto[], incoming: MessageDto[]): MessageDto[] {
  const byKey = new Map<string, MessageDto>();
  for (const msg of existing) {
    byKey.set(msg.id, msg);
  }
  for (const next of incoming) {
    // If a server-confirmed message matches an optimistic message by clientTempId, replace it
    if (next.clientTempId) {
      for (const [key, val] of byKey.entries()) {
        if (val.clientTempId === next.clientTempId && key !== next.id) {
          byKey.delete(key);
        }
      }
    }
    const prev = byKey.get(next.id);
    // Do not downgrade a confirmed/read message with a stale copy
    if (prev && prev.isRead && !next.isRead) {
      byKey.set(next.id, { ...next, isRead: true, readAt: prev.readAt, deliveryStatus: 'read' });
    } else {
      byKey.set(next.id, next);
    }
  }
  return Array.from(byKey.values()).sort((a, b) => {
    const timeDiff = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    if (timeDiff !== 0) return timeDiff;
    return a.id.localeCompare(b.id);
  });
}

export const ChatPage: React.FC = () => {
  const { user } = useAuth();
  const { socket, onlineUsers, initiateCall } = useSocket();
  const [searchParams, setSearchParams] = useSearchParams();

  const [conversations, setConversations] = useState<ConversationDto[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageDto[]>([]);
  const [loadingConversations, setLoadingConversations] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMoreMessages, setHasMoreMessages] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const shouldAutoScrollRef = useRef<boolean>(true);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 1. Load Conversations
  const fetchConversations = useCallback(async () => {
    try {
      const res = await apiService.conversations.list();
      if (res.data) {
        setConversations(res.data);

        // Check if conversationId was passed in URL query param
        const targetId = searchParams.get('conversationId');
        const targetUserId = searchParams.get('userId');

        if (targetId && res.data.some((c) => c.id === targetId)) {
          setActiveConversationId(targetId);
        } else if (targetUserId) {
          // Open or create direct conversation with this target user
          const directRes = await apiService.conversations.getOrCreateDirect(targetUserId);
          if (directRes.error) {
            setErrorBanner(directRes.error);
          } else if (directRes.data) {
            setConversations((prev) => [directRes.data!, ...prev.filter((c) => c.id !== directRes.data!.id)]);
            setActiveConversationId(directRes.data.id);
          }
        } else if (res.data.length > 0 && !activeConversationId) {
          setActiveConversationId(res.data[0].id);
        }
      } else if (res.error) {
        setErrorBanner(res.error);
      }
    } finally {
      setLoadingConversations(false);
    }
  }, [searchParams, activeConversationId]);

  useEffect(() => {
    fetchConversations();
  }, [fetchConversations]);

  // 2. Load Messages for Active Conversation
  const activeConversation = conversations.find((c) => c.id === activeConversationId);

  useEffect(() => {
    if (!activeConversationId) return;

    let isSubscribed = true;
    setLoadingMessages(true);
    setHasMoreMessages(false);
    setPartnerTyping(false);
    setErrorBanner(null);
    shouldAutoScrollRef.current = true;

    // Join Socket conversation room
    if (socket) {
      socket.emit(SOCKET_EVENTS.ROOM_JOIN, activeConversationId);
    }

    // Mark as read in backend
    apiService.conversations.markAsRead(activeConversationId);
    setConversations((prev) =>
      prev.map((c) => (c.id === activeConversationId ? { ...c, unreadCount: 0 } : c))
    );

    apiService.conversations
      .getMessages(activeConversationId, MESSAGE_PAGE_SIZE)
      .then((res) => {
        if (!isSubscribed) return;
        if (res.data) {
          setMessages(res.data);
          setHasMoreMessages(res.data.length === MESSAGE_PAGE_SIZE);
        } else if (res.error) {
          setErrorBanner(res.error);
        }
      })
      .catch((err) => {
        if (isSubscribed) {
          setErrorBanner(err.message || 'Failed to load conversation history');
        }
      })
      .finally(() => {
        if (isSubscribed) setLoadingMessages(false);
      });

    return () => {
      isSubscribed = false;
      if (typingTimerRef.current) {
        clearTimeout(typingTimerRef.current);
        typingTimerRef.current = null;
      }
      if (socket) {
        socket.emit(SOCKET_EVENTS.TYPING_STOP, activeConversationId);
        socket.emit(SOCKET_EVENTS.ROOM_LEAVE, activeConversationId);
      }
    };
  }, [activeConversationId, socket]);

  // Load older messages with scroll position preservation
  const handleLoadOlderMessages = async () => {
    if (!activeConversationId || loadingOlder || messages.length === 0) return;
    const oldestId = messages[0].id;
    const container = scrollContainerRef.current;
    const prevScrollHeight = container?.scrollHeight ?? 0;
    const prevScrollTop = container?.scrollTop ?? 0;

    setLoadingOlder(true);
    try {
      const res = await apiService.conversations.getMessages(
        activeConversationId,
        MESSAGE_PAGE_SIZE,
        oldestId
      );
      if (res.data) {
        shouldAutoScrollRef.current = false;
        setHasMoreMessages(res.data.length === MESSAGE_PAGE_SIZE);
        setMessages((prev) => mergeMessages(prev, res.data!));
        requestAnimationFrame(() => {
          if (container) {
            container.scrollTop = container.scrollHeight - prevScrollHeight + prevScrollTop;
          }
        });
      } else if (res.error) {
        setErrorBanner(res.error);
      }
    } finally {
      setLoadingOlder(false);
    }
  };

  // Scroll to bottom only when near bottom or sending/initial load
  useEffect(() => {
    if (shouldAutoScrollRef.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, partnerTyping]);

  // Socket listeners for incoming messages, read receipts, typing, presence & reconnect recovery
  useEffect(() => {
    if (!socket) return;

    const handleNewMessage = (newMsg: MessageDto) => {
      if (newMsg.conversationId === activeConversationId) {
        const container = scrollContainerRef.current;
        if (container) {
          const distanceFromBottom = container.scrollHeight - container.scrollTop - container.clientHeight;
          shouldAutoScrollRef.current = distanceFromBottom < 140 || newMsg.senderId === user?.id;
        }
        setMessages((prev) => mergeMessages(prev, [newMsg]));
        if (newMsg.senderId !== user?.id) {
          setPartnerTyping(false);
          apiService.conversations.markAsRead(newMsg.conversationId);
        }
      }

      // Update snippet in conversation list
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id === newMsg.conversationId) {
            const isIncomingUnread =
              newMsg.conversationId !== activeConversationId && newMsg.senderId !== user?.id;
            return {
              ...c,
              lastMessage: newMsg,
              unreadCount:
                newMsg.conversationId === activeConversationId
                  ? 0
                  : isIncomingUnread
                    ? c.unreadCount + 1
                    : c.unreadCount,
            };
          }
          return c;
        })
      );
    };

    const handleMessageRead = (data: { conversationId: string; readerId: string; readAt: string }) => {
      if (data.conversationId === activeConversationId && data.readerId !== user?.id) {
        setMessages((prev) =>
          prev.map((m) =>
            m.senderId === user?.id && !m.isRead
              ? { ...m, isRead: true, readAt: data.readAt, deliveryStatus: 'read' }
              : m
          )
        );
      }
      if (data.readerId === user?.id) {
        setConversations((prev) =>
          prev.map((c) => (c.id === data.conversationId ? { ...c, unreadCount: 0 } : c))
        );
      }
    };

    const handleTypingStart = (data: { conversationId: string; userId: string }) => {
      if (data.conversationId === activeConversationId && data.userId !== user?.id) {
        setPartnerTyping(true);

        if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
        typingTimerRef.current = setTimeout(() => {
          setPartnerTyping(false);
        }, 5500);
      }
    };

    const handleTypingStop = (data: { conversationId: string; userId: string }) => {
      if (data.conversationId === activeConversationId && data.userId !== user?.id) {
        setPartnerTyping(false);
        if (typingTimerRef.current) {
          clearTimeout(typingTimerRef.current);
          typingTimerRef.current = null;
        }
      }
    };

    const handlePresenceUpdate = (data: { userId: string; isOnline: boolean }) => {
      setConversations((prev) =>
        prev.map((c) =>
          c.participant.id === data.userId
            ? { ...c, participant: { ...c.participant, isOnline: data.isOnline } }
            : c
        )
      );
    };

    const handleReconnect = () => {
      void fetchConversations();
      if (activeConversationId) {
        socket.emit(SOCKET_EVENTS.ROOM_JOIN, activeConversationId);
        void apiService.conversations.getMessages(activeConversationId, MESSAGE_PAGE_SIZE).then((res) => {
          if (res.data) {
            setMessages((prev) => mergeMessages(prev, res.data!));
          }
        });
      }
    };

    socket.on(SOCKET_EVENTS.MESSAGE_NEW, handleNewMessage);
    socket.on(SOCKET_EVENTS.MESSAGE_READ, handleMessageRead);
    socket.on(SOCKET_EVENTS.TYPING_START, handleTypingStart);
    socket.on(SOCKET_EVENTS.TYPING_STOP, handleTypingStop);
    socket.on(SOCKET_EVENTS.PRESENCE_UPDATE, handlePresenceUpdate);
    socket.on('connect', handleReconnect);

    return () => {
      socket.off(SOCKET_EVENTS.MESSAGE_NEW, handleNewMessage);
      socket.off(SOCKET_EVENTS.MESSAGE_READ, handleMessageRead);
      socket.off(SOCKET_EVENTS.TYPING_START, handleTypingStart);
      socket.off(SOCKET_EVENTS.TYPING_STOP, handleTypingStop);
      socket.off(SOCKET_EVENTS.PRESENCE_UPDATE, handlePresenceUpdate);
      socket.off('connect', handleReconnect);
    };
  }, [socket, activeConversationId, user?.id, fetchConversations]);

  // Send message with optimistic lifecycle + idempotent clientTempId
  const handleSendMessage = async (
    content: string,
    type: MessageType,
    metadata?: MessageMetadata,
    existingClientTempId?: string
  ): Promise<boolean> => {
    if (!activeConversationId || !user) return false;
    setErrorBanner(null);
    shouldAutoScrollRef.current = true;

    const clientTempId =
      existingClientTempId ||
      (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`);

    const optimisticMsg: MessageDto = {
      id: clientTempId,
      conversationId: activeConversationId,
      senderId: user.id,
      senderName: user.fullName || 'You',
      senderAvatar: user.avatarUrl || null,
      type,
      content,
      metadata: metadata || null,
      isRead: false,
      readAt: null,
      clientTempId,
      deliveryStatus: 'sending',
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => mergeMessages(prev, [optimisticMsg]));

    try {
      const res = await apiService.conversations.sendMessage(activeConversationId, {
        content,
        type,
        metadata,
        clientTempId,
      });

      if (res.error || !res.data) {
        setMessages((prev) =>
          prev.map((m) =>
            m.clientTempId === clientTempId ? { ...m, deliveryStatus: 'failed' } : m
          )
        );
        setErrorBanner(res.error || 'Unable to send message. Please retry.');
        return false;
      }

      setMessages((prev) => mergeMessages(prev, [res.data!]));

      // Update conversation list preview
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConversationId ? { ...c, lastMessage: res.data! } : c
        )
      );
      return true;
    } catch (err: unknown) {
      setMessages((prev) =>
        prev.map((m) =>
          m.clientTempId === clientTempId ? { ...m, deliveryStatus: 'failed' } : m
        )
      );
      setErrorBanner(err instanceof Error ? err.message : 'Failed to send message');
      return false;
    }
  };

  const handleRetryMessage = (failedMsg: MessageDto) => {
    void handleSendMessage(
      failedMsg.content,
      failedMsg.type,
      failedMsg.metadata || undefined,
      failedMsg.clientTempId || failedMsg.id
    );
  };

  const filteredConversations = conversations.filter((c) =>
    c.participant.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.participant.college?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="flex-1 flex overflow-hidden h-[calc(100vh-3.5rem)] min-w-0">
      {/* LEFT SIDEBAR: CONVERSATION LIST */}
      <div
        className={`w-full md:w-80 lg:w-88 border-r border-border flex flex-col bg-card ${
          activeConversationId ? 'hidden md:flex' : 'flex'
        }`}
      >
        {/* Search header */}
        <div className="p-3.5 border-b border-border bg-card">
          <h2 className="text-sm font-bold text-foreground mb-2">Direct Messages</h2>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-foreground-muted absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search conversations..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 bg-background border border-border rounded-lg text-xs text-foreground placeholder:text-foreground-muted focus:border-foreground dark:focus:border-white focus:outline-none transition-all"
            />
          </div>
        </div>

        {/* Conversation list */}
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {loadingConversations ? (
            <div className="flex items-center justify-center p-8 text-foreground-muted text-xs">
              <Loader2 className="w-4 h-4 animate-spin mr-2" />
              Loading conversations...
            </div>
          ) : filteredConversations.length === 0 ? (
            <div className="p-4">
              <EmptyState
                icon={<MessageSquare className="w-6 h-6" />}
                title="No conversations yet"
                description="Connect with learning partners in Discover to start collaborating."
                action={{
                  label: 'Find Partners',
                  href: '/discover',
                  variant: 'outline',
                }}
                className="p-4! border-0 shadow-none bg-transparent"
              />
            </div>
          ) : (
            filteredConversations.map((conv) => (
              <ConversationItem
                key={conv.id}
                conversation={conv}
                isSelected={conv.id === activeConversationId}
                isOnline={onlineUsers.has(conv.participant.id) || Boolean(conv.participant.isOnline)}
                onClick={() => {
                  setActiveConversationId(conv.id);
                  setSearchParams({ conversationId: conv.id });
                }}
              />
            ))
          )}
        </div>
      </div>

      {/* RIGHT MAIN CHAT AREA */}
      <div
        className={`flex-1 flex flex-col bg-background ${
          !activeConversationId ? 'hidden md:flex' : 'flex'
        }`}
      >
        {activeConversation ? (
          <>
            {/* Chat Header */}
            <div className="px-4 py-3 border-b border-border flex items-center justify-between bg-surface">
              <div className="flex items-center gap-3 min-w-0">
                {/* Back button on mobile */}
                <button
                  type="button"
                  onClick={() => setActiveConversationId(null)}
                  className="md:hidden min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-foreground-muted hover:text-foreground hover:bg-surface-hover cursor-pointer"
                  aria-label="Back to conversations"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>

                <div className="relative shrink-0">
                  <Avatar
                    src={activeConversation.participant.avatarUrl}
                    name={activeConversation.participant.fullName}
                    size="sm"
                  />
                  <span
                    aria-hidden="true"
                    className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-surface ${
                      onlineUsers.has(activeConversation.participant.id) ||
                      Boolean(activeConversation.participant.isOnline)
                        ? 'bg-success'
                        : 'bg-foreground-muted'
                    }`}
                  />
                </div>

                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-foreground leading-tight truncate">
                    {activeConversation.participant.fullName}
                  </h2>
                  <p className="text-xs text-foreground-muted truncate">
                    {onlineUsers.has(activeConversation.participant.id) ||
                    Boolean(activeConversation.participant.isOnline) ? (
                      <span className="text-success-foreground font-medium">Online</span>
                    ) : (
                      'Offline'
                    )}{' '}
                    · {activeConversation.participant.college || 'SkillSwap Student'}
                  </p>
                </div>
              </div>

              {/* Direct 1:1 Call Actions */}
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => initiateCall(activeConversation.participant.id, 'AUDIO')}
                  title="Start Voice Call"
                  aria-label="Start Voice Call"
                >
                  <Phone className="w-4 h-4" />
                </Button>
                <Button
                  variant="primary"
                  size="icon"
                  onClick={() => initiateCall(activeConversation.participant.id, 'VIDEO')}
                  title="Start Video Call"
                  aria-label="Start Video Call"
                >
                  <Video className="w-4 h-4" />
                </Button>
              </div>
            </div>

            {errorBanner && (
              <div className="px-4 pt-3">
                <Alert variant="error" onClose={() => setErrorBanner(null)}>
                  {errorBanner}
                </Alert>
              </div>
            )}

            {/* Messages Scroll Area */}
            <div ref={scrollContainerRef} className="flex-1 overflow-y-auto p-4 bg-background">
              {loadingMessages ? (
                <div className="flex items-center justify-center h-full text-xs text-foreground-muted">
                  <Loader2 className="w-4 h-4 animate-spin mr-2" />
                  Loading message history...
                </div>
              ) : messages.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-center text-foreground-muted space-y-2 p-6">
                  <div className="w-10 h-10 rounded-full bg-surface-hover border border-border text-foreground flex items-center justify-center">
                    <MessageSquare className="w-5 h-5" />
                  </div>
                  <p className="text-sm font-semibold text-foreground">
                    Conversation with {activeConversation.participant.fullName}
                  </p>
                  <p className="text-xs text-foreground-muted max-w-sm">
                    Exchange questions, share code snippets, schedule study sessions, and study together.
                  </p>
                </div>
              ) : (
                <>
                  {hasMoreMessages && (
                    <div className="flex justify-center mb-3">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleLoadOlderMessages}
                        disabled={loadingOlder}
                      >
                        {loadingOlder ? 'Loading...' : 'Load older messages'}
                      </Button>
                    </div>
                  )}
                  {messages.map((msg) => (
                    <ChatMessage
                      key={msg.id}
                      message={msg}
                      isOwn={msg.senderId === user?.id}
                      onRetry={handleRetryMessage}
                    />
                  ))}
                </>
              )}

              {/* Typing indicator */}
              {partnerTyping && (
                <TypingIndicator userName={activeConversation.participant.fullName} />
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Message Composer */}
            <MessageComposer
              onSendMessage={handleSendMessage}
              onTypingStart={() => {
                if (socket && activeConversationId) {
                  socket.emit(SOCKET_EVENTS.TYPING_START, activeConversationId);
                }
              }}
              onTypingStop={() => {
                if (socket && activeConversationId) {
                  socket.emit(SOCKET_EVENTS.TYPING_STOP, activeConversationId);
                }
              }}
            />
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center p-8">
            <EmptyState
              icon={<MessageSquare className="w-6 h-6" />}
              title="No conversation selected"
              description="Choose a student from the sidebar or find a study partner in Discover to begin chatting."
              action={{
                label: 'Find Study Partners',
                href: '/discover',
              }}
              className="border-0 shadow-none bg-transparent"
            />
          </div>
        )}
      </div>
    </div>
  );
};
