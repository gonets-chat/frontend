import { useEffect, useRef, useState } from 'react'
import type { FormEvent, MouseEvent } from 'react'
import { Link } from 'react-router'
import { Glass, Modal, ModalClose } from 'glisse'
import { ArrowLeft } from 'lucide-react'
import { ChatAvatar } from '../components/ui/chat-avatar'
import { FeedIcon } from '../components/ui/feed-icon'
import { PhotoViewer } from '../components/ui/photo-viewer'
import { CommunityAvatar } from './CommunityAvatar'
import { PostComments } from './PostComments'
import { communityIcon } from './community-list'
import type { FeedPost, PostActivity, ServerReaction } from './home-feed'
import './home-page.css'

export function PostCard({ post, activity = {}, author, viewerId, reaction, saved, onChange, onServerLike, onServerBookmark, showComments = false }: {
  post: FeedPost
  activity?: PostActivity
  author: string
  viewerId?: string
  reaction?: ServerReaction
  saved?: boolean
  onChange?: (update: (activity: PostActivity) => PostActivity) => void
  onServerLike?: (id: string, liked: boolean) => Promise<void>
  onServerBookmark?: (id: string, saved: boolean) => Promise<void>
  showComments?: boolean
}) {
  // The button that opened the photo; focus goes back to it when the photo closes.
  const [photoOpener, setPhotoOpener] = useState<HTMLElement | null>(null)
  // Comments sit under the post on pages that always show them; elsewhere they open in a window with the post.
  const [expanded, setExpanded] = useState(showComments)
  const [windowOpen, setWindowOpen] = useState(false)
  const windowOpener = useRef<HTMLElement | null>(null)
  const windowPost = useRef<HTMLElement>(null)
  const [saving, setSaving] = useState(false)
  const [bookmarkError, setBookmarkError] = useState('')
  const [commentCount, setCommentCount] = useState<number>()
  const [comment, setComment] = useState('')
  const [liking, setLiking] = useState(false)
  const [animateLike, setAnimateLike] = useState(false)
  const comments = activity.comments ?? []
  const liked = post.server ? reaction?.liked ?? Boolean(post.liked) : Boolean(activity.liked)
  const likes = post.server ? reaction?.likes_count ?? post.likes ?? 0 : (post.likes ?? 0) + Number(liked)

  const bookmarked = post.server ? Boolean(saved) : Boolean(activity.saved)

  async function toggleBookmark() {
    if (!post.server) {
      onChange?.((current) => ({ ...current, saved: !current.saved }))
      return
    }
    if (saving || !onServerBookmark) return
    setSaving(true)
    setBookmarkError('')
    try {
      await onServerBookmark(post.id, !bookmarked)
    } catch {
      setBookmarkError('Не удалось изменить закладку. Попробуйте ещё раз.')
    } finally {
      setSaving(false)
    }
  }

  function toggleComments(event: MouseEvent<HTMLButtonElement>) {
    if (showComments) {
      setExpanded(!expanded)
      return
    }
    windowOpener.current = event.currentTarget
    setWindowOpen(true)
  }

  // A dialog focuses its first button, which would light the like button with a focus ring: focus the post instead.
  useEffect(() => {
    if (!windowOpen) return
    const frame = requestAnimationFrame(() => windowPost.current?.focus({ preventScroll: true }))
    return () => cancelAnimationFrame(frame)
  }, [windowOpen])

  function closeWindow() {
    setWindowOpen(false)
    // The window is gone with its dialog, so focus goes back to the button that opened it.
    // Only after the dialog is gone: while it is open, the page behind it can't take focus.
    requestAnimationFrame(() => windowOpener.current?.focus({ preventScroll: true }))
  }

  async function toggleLike() {
    if (post.server && (liking || !onServerLike)) return

    const nextLiked = !liked
    setAnimateLike(nextLiked)
    if (!post.server) {
      onChange?.((current) => ({ ...current, liked: !current.liked }))
      return
    }
    setLiking(true)
    try {
      await onServerLike?.(post.id, nextLiked)
    } finally {
      setLiking(false)
    }
  }

  function reply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = comment.trim()
    if (!text) return
    const item = { id: crypto.randomUUID(), author, text }
    onChange?.((current) => ({ ...current, comments: [...(current.comments ?? []), item] }))
    setComment('')
  }

  const authorHeader = (
    <header className="home__post-author">
      {post.community && !post.avatar ? <CommunityAvatar id={post.community} icon={communityIcon(post.community)} /> : <ChatAvatar name={post.author} src={post.avatar} />}
      <div className="min-w-0">
        <h2 className="m-0 wrap-anywhere">{post.communityName && post.community ? <Link to={`/communities/${encodeURIComponent(post.community)}`}>{post.author}</Link> : post.author}</h2>
      </div>
    </header>
  )

  const reactions = (
    <div className="home__reactions">
      <button className="home__like" type="button" disabled={liking} aria-pressed={liked} aria-label={liked ? 'Снять лайк' : 'Поставить лайк'} onClick={() => void toggleLike()}>
        <span className="home__like-icon" data-animate={liked && animateLike || undefined}>
          <FeedIcon kind="heart" />
        </span>
        {likes}
      </button>
      <button type="button" aria-expanded={showComments ? expanded : windowOpen} aria-haspopup={showComments ? undefined : 'dialog'} aria-label="Комментарии" onClick={toggleComments}><FeedIcon kind="comment" /> {post.server ? commentCount ?? post.commentsCount ?? 0 : comments.length}</button>
      <button className="home__bookmark" type="button" disabled={saving} aria-pressed={bookmarked} aria-label={bookmarked ? 'Убрать из сохранённого' : 'Сохранить пост'} onClick={() => void toggleBookmark()}><FeedIcon kind="bookmark" /></button>
    </div>
  )

  const commentsBlock = post.server ? (viewerId && (
    <PostComments
      postId={post.id}
      viewerId={viewerId}
      legacy={comments}
      onLegacyPublished={(id) => onChange?.((current) => ({
        ...current, comments: current.comments?.filter((item) => item.id !== id),
      }))}
      onCount={setCommentCount}
    />
  )) : (
    <div className="home__comments">
      {comments.length > 0 && <ul className="m-0 list-none p-0" role="list">
        {comments.map((item) => <li key={item.id} className="home__comment wrap-anywhere">
          <ChatAvatar name={item.author} />
          <div className="min-w-0"><strong>{item.author}</strong><p className="m-0">{item.text}</p></div>
        </li>)}
      </ul>}
      <Glass variant="regular" className="home__reply">
        <form className="home__reply-form" onSubmit={reply}>
          <input aria-label="Комментарий" placeholder="Комментарий" value={comment} maxLength={500} onChange={(event) => setComment(event.currentTarget.value)} />
          <button className="home__publish" type="submit" aria-label="Отправить комментарий" disabled={!comment.trim()}><FeedIcon kind="send" /></button>
        </form>
      </Glass>
    </div>
  )

  return (
    <article className="home__post">
      {authorHeader}
      {post.image && (
        <button className="home__post-photo" type="button" aria-label="Открыть фото" onClick={(event) => setPhotoOpener(event.currentTarget)}>
          <img className="home__post-image" src={post.image} alt={post.imageAlt ?? ''} width="1000" height="563" />
        </button>
      )}
      {photoOpener && post.image && <PhotoViewer photo={{ src: post.image, alt: post.imageAlt ?? '', opener: photoOpener }} onClose={() => setPhotoOpener(null)} />}
      <p className="home__post-text m-0 wrap-anywhere whitespace-pre-wrap">{post.text}</p>
      {reactions}
      {bookmarkError && <p className="home__notice" role="alert">{bookmarkError}</p>}
      {showComments && expanded && commentsBlock}
      {windowOpen && (
        <Modal open onOpenChange={(open) => { if (!open) closeWindow() }} aria-label="Публикация" closeButton={false} size="md" className="post-window">
          <article ref={windowPost} tabIndex={-1} className="home__post post-window__post">
            {/* On a phone the window takes the whole screen, with a bar to go back, as VK opens a post. */}
            <div className="post-window__bar">
              <button className="post-window__back" type="button" aria-label="Назад" onClick={closeWindow}>
                <ArrowLeft size={22} aria-hidden="true" />
              </button>
              <span className="post-window__title">Запись</span>
            </div>
            <div className="post-window__top">
              {authorHeader}
              <ModalClose aria-label="Закрыть" />
            </div>
            {post.image && <img className="home__post-image post-window__image" src={post.image} alt={post.imageAlt ?? ''} width="1000" height="563" />}
            <p className="home__post-text m-0 wrap-anywhere whitespace-pre-wrap">{post.text}</p>
            {reactions}
            {bookmarkError && <p className="home__notice" role="alert">{bookmarkError}</p>}
            {commentsBlock}
          </article>
        </Modal>
      )}
    </article>
  )
}
