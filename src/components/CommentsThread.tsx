import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { format } from 'date-fns'
import { Flag, MessageCircle, Send, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { toast } from 'sonner'

interface CommentAuthor {
  name: string
  avatar_url: string | null
  role: string
  username?: string | null
}

interface ThreadComment {
  id: string
  author_id: string
  parent_id?: string | null
  content: string
  created_at: string
  author?: CommentAuthor | null
}

interface MentionCandidate {
  id: string
  name: string
  username: string | null
  avatar_url: string | null
}

export interface CommentsThreadProps {
  table: 'help_request_comments' | 'meeting_comments'
  foreignKey: 'request_id' | 'meeting_id'
  targetId: string
  targetTitle: string
  targetAuthorId?: string | null
  notificationLink: string
  notificationType: 'help_response' | 'meeting_update'
  onReportComment: (commentId: string) => void
  scrollContainerClassName?: string
  i18nPrefix?: 'yardym' | 'meetings'
}

function normalizeAuthor(raw: unknown): CommentAuthor | null {
  if (!raw) return null
  const obj = Array.isArray(raw) ? raw[0] : raw
  if (!obj || typeof obj !== 'object') return null
  const rec = obj as Record<string, unknown>
  return {
    name: typeof rec.name === 'string' && rec.name.trim() ? rec.name : 'Пользователь',
    avatar_url: typeof rec.avatar_url === 'string' ? rec.avatar_url : null,
    role: typeof rec.role === 'string' ? rec.role : 'user',
    username: typeof rec.username === 'string' ? rec.username : null,
  }
}

function normalizeComment(row: Record<string, unknown>): ThreadComment {
  return {
    id: String(row.id),
    author_id: String(row.author_id),
    parent_id: typeof row.parent_id === 'string' ? row.parent_id : null,
    content: String(row.content ?? ''),
    created_at: String(row.created_at),
    author: normalizeAuthor(row.author),
  }
}

export default function CommentsThread({
  table,
  foreignKey,
  targetId,
  targetTitle,
  targetAuthorId,
  notificationLink,
  notificationType,
  onReportComment,
  scrollContainerClassName = 'max-h-[420px] overflow-y-auto',
  i18nPrefix = 'yardym',
}: CommentsThreadProps) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { user } = useAuth()
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)

  const [comments, setComments] = useState<ThreadComment[]>([])
  const [loading, setLoading] = useState(false)
  const [newComment, setNewComment] = useState('')
  const [replyTo, setReplyTo] = useState<string | null>(null)
  const [mentionSearch, setMentionSearch] = useState('')
  const [mentionSuggestions, setMentionSuggestions] = useState<MentionCandidate[]>([])
  const [showMentions, setShowMentions] = useState(false)
  const [mentionIndex, setMentionIndex] = useState(-1)
  const [sending, setSending] = useState(false)

  const selectClause =
    table === 'help_request_comments'
      ? `id, ${foreignKey}, author_id, content, created_at, parent_id, author:profiles!help_request_comments_author_id_fkey(name, avatar_url, role, username)`
      : `id, ${foreignKey}, author_id, content, created_at, parent_id, author:profiles(name, avatar_url, role, username)`

  useEffect(() => {
    let active = true
    const fetchComments = async () => {
      setLoading(true)
      const { data, error } = await supabase
        .from(table)
        .select(selectClause)
        .eq(foreignKey, targetId)
        .order('created_at', { ascending: true })

      if (active && data && !error) {
        setComments((data as unknown as Record<string, unknown>[]).map(normalizeComment))
      }
      if (active) setLoading(false)
    }
    fetchComments()

    const channel = supabase
      .channel(`${table}_${targetId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table,
          filter: `${foreignKey}=eq.${targetId}`,
        },
        async (payload) => {
          const insertedId = (payload.new as { id?: string })?.id
          if (!insertedId) return
          const { data, error } = await supabase
            .from(table)
            .select(selectClause)
            .eq('id', insertedId)
            .maybeSingle()

          if (active && data && !error) {
            const normalized = normalizeComment(data as unknown as Record<string, unknown>)
            setComments((prev) =>
              prev.some((c) => c.id === normalized.id) ? prev : [...prev, normalized]
            )
          }
        }
      )
      .subscribe()

    return () => {
      active = false
      supabase.removeChannel(channel)
    }
  }, [table, foreignKey, targetId, selectClause])

  useEffect(() => {
    const safeQuery = mentionSearch.replace(/[^a-zA-Z0-9_\u0400-\u04FF-]/g, '')
    if (!safeQuery || safeQuery.length < 2) {
      setMentionSuggestions([])
      setShowMentions(false)
      setMentionIndex(-1)
      return
    }

    let cancelled = false
    const timer = window.setTimeout(async () => {
      const { data } = await supabase
        .from('profiles')
        .select('id, name, username, avatar_url')
        .or(`username.ilike.%${safeQuery}%,name.ilike.%${safeQuery}%`)
        .limit(5)

      if (!cancelled && data) {
        const list = data as MentionCandidate[]
        setMentionSuggestions(list)
        setShowMentions(list.length > 0)
        setMentionIndex(list.length > 0 ? 0 : -1)
      }
    }, 300)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [mentionSearch])

  const handleCommentChange = (val: string) => {
    setNewComment(val)
    const cursorPosition = textareaRef.current?.selectionStart ?? val.length
    const textBeforeCursor = val.slice(0, cursorPosition)
    const lastAtSymbol = textBeforeCursor.lastIndexOf('@')

    if (lastAtSymbol !== -1) {
      const query = textBeforeCursor.slice(lastAtSymbol + 1)
      if (!query.includes(' ')) {
        setMentionSearch(query)
        return
      }
    }

    setMentionSearch('')
    setShowMentions(false)
  }

  const insertMention = (candidate: MentionCandidate) => {
    const cursorPosition = textareaRef.current?.selectionStart ?? newComment.length
    const textBeforeCursor = newComment.slice(0, cursorPosition)
    const textAfterCursor = newComment.slice(cursorPosition)
    const lastAtSymbol = textBeforeCursor.lastIndexOf('@')

    const handle = candidate.username || candidate.name.replace(/\s+/g, '_').toLowerCase()
    const updated =
      lastAtSymbol !== -1
        ? `${textBeforeCursor.slice(0, lastAtSymbol)}@${handle} ${textAfterCursor}`
        : `${newComment}@${handle} `

    setNewComment(updated)
    setMentionSearch('')
    setShowMentions(false)
    window.requestAnimationFrame(() => textareaRef.current?.focus())
  }

  const handleMentionClick = (username: string) => {
    supabase
      .from('profiles')
      .select('id')
      .eq('username', username)
      .maybeSingle()
      .then(({ data }) => {
        if (data?.id) navigate(`/user/${data.id}`)
      })
  }

  const handleAddComment = async () => {
    if (!newComment.trim() || !user || sending) return
    setSending(true)
    try {
      const insertPayload: Record<string, unknown> = {
        [foreignKey]: targetId,
        author_id: user.id,
        content: newComment.trim(),
        parent_id: replyTo,
      }

      const { data, error } = await supabase
        .from(table)
        .insert(insertPayload)
        .select(selectClause)
        .single()

      if (error) {
        toast.error(t('common.error'))
      } else if (data) {
        const normalized = normalizeComment(data as unknown as Record<string, unknown>)
        setComments((prev) =>
          prev.some((c) => c.id === normalized.id) ? prev : [...prev, normalized]
        )
        const sentReplyTo = replyTo
        setNewComment('')
        setReplyTo(null)
        setShowMentions(false)

        if (!sentReplyTo && targetAuthorId && targetAuthorId !== user.id) {
          await Promise.resolve(
            supabase.from('user_notifications').insert({
              user_id: targetAuthorId,
              type: notificationType,
              title: t(`${i18nPrefix}.new_comment_notification`),
              body:
                i18nPrefix === 'meetings'
                  ? t('meetings.new_comment_body', { village: targetTitle })
                  : `${t('yardym.new_comment_notification')}: "${targetTitle}"`,
              link: notificationLink,
            })
          ).catch(() => {})
        }

        if (sentReplyTo) {
          const parentComment = comments.find((c) => c.id === sentReplyTo)
          if (parentComment && parentComment.author_id !== user.id) {
            await Promise.resolve(
              supabase.from('user_notifications').insert({
                user_id: parentComment.author_id,
                type: 'comment_reply',
                title: t(`${i18nPrefix}.reply_notification`, {
                  defaultValue: t('yardym.reply_notification_title'),
                }),
                body:
                  i18nPrefix === 'meetings'
                    ? t('meetings.reply_body', { village: targetTitle })
                    : t('yardym.reply_notification_body', { title: targetTitle }),
                link: notificationLink,
              })
            ).catch(() => {})
          }
        }
      }
    } finally {
      setSending(false)
    }
  }

  const renderContent = (content: string, isOwn: boolean) =>
    content.split(/(@[a-zA-Z0-9_]+)/g).map((part, i) =>
      part.startsWith('@') ? (
        <button
          key={i}
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            handleMentionClick(part.slice(1))
          }}
          className={`font-bold hover:underline ${isOwn ? 'text-emerald-100' : 'text-blue-600'}`}
        >
          {part}
        </button>
      ) : (
        part
      )
    )

  const replyLabel =
    i18nPrefix === 'meetings'
      ? t('meetings.reply')
      : t('yardym.reply')

  return (
    <div className="flex flex-col min-h-0 flex-1 bg-gray-50">
      <div className={`p-4 space-y-4 ${scrollContainerClassName}`}>
        {loading ? (
          <div className="flex justify-center py-8">
            <div className="w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : comments.length === 0 ? (
          <div className="text-center py-8">
            <MessageCircle className="w-12 h-12 text-gray-200 mx-auto mb-3" />
            <p className="text-gray-500">{t(`${i18nPrefix}.no_comments`)}</p>
            <p className="text-sm text-gray-400 mt-1">{t(`${i18nPrefix}.no_comments_desc`)}</p>
          </div>
        ) : (
          <div className="space-y-4">
            {comments
              .filter((c) => !c.parent_id)
              .map((comment) => {
                const isOwn = comment.author_id === user?.id
                return (
                  <div key={comment.id} className="space-y-2.5">
                    <div className={`flex gap-3 ${isOwn ? 'flex-row-reverse' : ''}`}>
                      <button
                        type="button"
                        onClick={() => navigate(`/user/${comment.author_id}`)}
                        className="w-8 h-8 rounded-full bg-emerald-100 flex items-center justify-center flex-shrink-0 overflow-hidden hover:opacity-80 transition-opacity"
                      >
                        {comment.author?.avatar_url ? (
                          <img
                            src={comment.author.avatar_url}
                            alt=""
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <span className="text-emerald-700 font-medium text-sm">
                            {(comment.author?.name || 'U')[0].toUpperCase()}
                          </span>
                        )}
                      </button>

                      <div
                        className={`max-w-[82%] rounded-2xl px-4 py-2 relative group ${
                          isOwn
                            ? 'bg-emerald-600 text-white rounded-tr-sm'
                            : 'bg-white border border-gray-100 text-gray-800 rounded-tl-sm shadow-sm'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-0.5 gap-3">
                          <span
                            className={`text-[10px] font-bold truncate ${
                              isOwn ? 'text-emerald-100' : 'text-emerald-600'
                            }`}
                          >
                            {comment.author?.name || 'Пользователь'}
                            {comment.author?.username && (
                              <span className="ml-1 font-normal opacity-75">
                                @{comment.author.username}
                              </span>
                            )}
                          </span>
                          <div className="flex items-center gap-2 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                            <button
                              type="button"
                              onClick={() => {
                                setReplyTo(comment.id)
                                const mention = comment.author?.username || comment.author?.name || ''
                                setNewComment(mention ? `@${mention}, ` : '')
                                window.requestAnimationFrame(() => textareaRef.current?.focus())
                              }}
                              className={`text-[10px] font-medium hover:underline ${
                                isOwn ? 'text-emerald-100' : 'text-emerald-600'
                              }`}
                            >
                              {replyLabel}
                            </button>
                            {!isOwn && (
                              <button
                                type="button"
                                onClick={() => onReportComment(comment.id)}
                                className="text-gray-300 hover:text-rose-500"
                                aria-label={t('meetings.report')}
                              >
                                <Flag className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>

                        <p className="text-sm whitespace-pre-wrap break-words">
                          {renderContent(comment.content, isOwn)}
                        </p>
                        <p
                          className={`text-[9px] mt-0.5 text-right ${
                            isOwn ? 'text-emerald-100' : 'text-gray-400'
                          }`}
                        >
                          {format(new Date(comment.created_at), 'HH:mm')}
                        </p>
                      </div>
                    </div>

                    {/* Replies */}
                    {comments
                      .filter((r) => r.parent_id === comment.id)
                      .map((reply) => {
                        const isOwnReply = reply.author_id === user?.id
                        return (
                          <div
                            key={reply.id}
                            className={`flex gap-2 ml-8 ${isOwnReply ? 'flex-row-reverse' : ''}`}
                          >
                            <button
                              type="button"
                              onClick={() => navigate(`/user/${reply.author_id}`)}
                              className="w-6 h-6 rounded-full bg-emerald-50 flex items-center justify-center flex-shrink-0 overflow-hidden"
                            >
                              {reply.author?.avatar_url ? (
                                <img
                                  src={reply.author.avatar_url}
                                  alt=""
                                  className="w-full h-full object-cover"
                                  referrerPolicy="no-referrer"
                                />
                              ) : (
                                <span className="text-emerald-700 font-medium text-[10px]">
                                  {(reply.author?.name || 'U')[0].toUpperCase()}
                                </span>
                              )}
                            </button>

                            <div
                              className={`max-w-[85%] rounded-2xl px-3 py-1.5 relative group ${
                                isOwnReply
                                  ? 'bg-emerald-500 text-white rounded-tr-sm'
                                  : 'bg-white border border-gray-100 text-gray-800 rounded-tl-sm shadow-sm'
                              }`}
                            >
                              <div
                                className={`mb-1 pl-2 border-l-2 text-[10px] py-0.5 rounded-r bg-black/5 ${
                                  isOwnReply
                                    ? 'border-emerald-200 text-emerald-50'
                                    : 'border-emerald-400 text-gray-500'
                                }`}
                              >
                                <p className="font-bold truncate">{comment.author?.name}</p>
                                <p className="truncate opacity-80">{comment.content}</p>
                              </div>

                              <div className="flex items-center justify-between mb-0.5 gap-3">
                                <span
                                  className={`text-[9px] font-bold truncate ${
                                    isOwnReply ? 'text-emerald-50' : 'text-emerald-600'
                                  }`}
                                >
                                  {reply.author?.name}
                                  {reply.author?.username && (
                                    <span className="ml-1 font-normal opacity-75">
                                      @{reply.author.username}
                                    </span>
                                  )}
                                </span>
                                {!isOwnReply && (
                                  <button
                                    type="button"
                                    onClick={() => onReportComment(reply.id)}
                                    className="text-gray-300 hover:text-rose-500 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                                    aria-label={t('meetings.report')}
                                  >
                                    <Flag className="w-2.5 h-2.5" />
                                  </button>
                                )}
                              </div>

                              <p className="text-xs whitespace-pre-wrap break-words">
                                {renderContent(reply.content, isOwnReply)}
                              </p>
                              <p
                                className={`text-[8px] mt-0.5 text-right ${
                                  isOwnReply ? 'text-emerald-50' : 'text-gray-400'
                                }`}
                              >
                                {format(new Date(reply.created_at), 'HH:mm')}
                              </p>
                            </div>
                          </div>
                        )
                      })}
                  </div>
                )
              })}
          </div>
        )}
      </div>

      {/* Composer */}
      <div className="p-3 sm:p-4 bg-white border-t border-gray-100">
        {user ? (
          <div className="space-y-2 relative">
            {showMentions && mentionSuggestions.length > 0 && (
              <div className="absolute bottom-full left-0 w-full bg-white border border-gray-200 rounded-xl shadow-xl mb-2 overflow-hidden z-[120]">
                {mentionSuggestions.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => insertMention(s)}
                    className={`w-full flex items-center gap-3 px-4 py-2.5 hover:bg-emerald-50 transition-colors text-left ${
                      idx === mentionIndex ? 'bg-emerald-50' : ''
                    }`}
                  >
                    <div className="w-8 h-8 rounded-full bg-emerald-100 flex items-center justify-center overflow-hidden flex-shrink-0">
                      {s.avatar_url ? (
                        <img
                          src={s.avatar_url}
                          alt=""
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <span className="text-emerald-700 text-xs font-bold">
                          {(s.name || 'U')[0].toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-gray-800 truncate">{s.name}</p>
                      {s.username && <p className="text-xs text-gray-500 truncate">@{s.username}</p>}
                    </div>
                  </button>
                ))}
              </div>
            )}

            {replyTo && (
              <div className="flex items-center justify-between bg-gray-50 px-3 py-1 rounded-lg border border-gray-100">
                <p className="text-[11px] text-gray-500 truncate">
                  {t('meetings.reply_to')}{' '}
                  <span className="font-bold text-emerald-600">
                    {comments.find((c) => c.id === replyTo)?.author?.name}
                  </span>
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setReplyTo(null)
                    setNewComment('')
                  }}
                  className="text-gray-400 hover:text-rose-500 flex-shrink-0 ml-2"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="flex items-end gap-2">
              <textarea
                ref={textareaRef}
                value={newComment}
                onChange={(e) => handleCommentChange(e.target.value)}
                placeholder={t(`${i18nPrefix}.comment_placeholder`)}
                className="flex-1 max-h-24 min-h-[40px] bg-gray-50 border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white transition-all resize-none"
                rows={1}
                onKeyDown={(e) => {
                  if (showMentions && mentionSuggestions.length > 0) {
                    if (e.key === 'ArrowDown') {
                      e.preventDefault()
                      setMentionIndex((prev) => (prev + 1) % mentionSuggestions.length)
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault()
                      setMentionIndex(
                        (prev) => (prev - 1 + mentionSuggestions.length) % mentionSuggestions.length
                      )
                    } else if (e.key === 'Enter' || e.key === 'Tab') {
                      e.preventDefault()
                      insertMention(mentionSuggestions[mentionIndex >= 0 ? mentionIndex : 0])
                    } else if (e.key === 'Escape') {
                      setShowMentions(false)
                    }
                  } else if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    handleAddComment()
                  }
                }}
              />
              <button
                type="button"
                onClick={handleAddComment}
                disabled={!newComment.trim() || sending}
                className="w-10 h-10 flex items-center justify-center bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex-shrink-0"
              >
                <Send className="w-4 h-4 ml-0.5" />
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3 py-1">
            <p className="text-xs sm:text-sm text-gray-500">{t(`${i18nPrefix}.login_to_comment`)}</p>
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="bg-emerald-600 text-white text-xs font-semibold px-3.5 py-2 rounded-xl hover:bg-emerald-700 flex-shrink-0"
            >
              {t('auth.login')}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
