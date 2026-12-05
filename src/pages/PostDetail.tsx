import { useMemo, useState } from 'react'
import type { Post, Category, Comment, User, Attachment } from '../types'
import { downloadAttachment, formatFileSize, fileUrl, getPreviewKind, groupAttachments, attachmentPath } from '../fileStore'
import FilePreview from '../components/FilePreview'
import {
  IconChevronLeft, IconMessage, IconEye, IconBookmark,
  IconNewspaper, IconCode, IconPaperclip, IconDownload, IconFile,
  IconClose, IconFolder,
} from '../icons'
import './PostDetail.css'
import './PostList.css'
import './Profile.css'
import './Messages.css'

interface PostDetailProps {
  post: Post
  posts: Post[]
  categories: Category[]
  comments: Comment[]
  currentUser: User | null
  isCollected: boolean
  onBack: () => void
  onViewProfile: (userId: string) => void
  onGoToPosts: (category?: string) => void
  onAddComment: (postId: string, content: string, parentId?: string) => void
  onDeletePost: (id: string) => Promise<void>
  onDeleteComment: (commentId: string) => Promise<void>
  onUpdatePost: (id: string, data: { title?: string; summary?: string; category?: string }) => Promise<void>
  onUpdateComment: (commentId: string, content: string) => Promise<void>
  onToggleCollect: (postId: string) => void
}

export default function PostDetail({
  post,
  posts,
  categories,
  comments,
  currentUser,
  isCollected,
  onBack,
  onViewProfile,
  onGoToPosts,
  onAddComment,
  onDeletePost,
  onDeleteComment,
  onUpdatePost,
  onUpdateComment,
  onToggleCollect,
}: PostDetailProps) {
  const [draft, setDraft] = useState('')
  const [previewFile, setPreviewFile] = useState<Attachment | null>(null)
  const [openFolders, setOpenFolders] = useState<string[]>([])
  const [replyTarget, setReplyTarget] = useState<Comment | null>(null)

  // 编辑帖子
  const [editingPost, setEditingPost] = useState(false)
  const [editTitle, setEditTitle] = useState(post.title)
  const [editSummary, setEditSummary] = useState(post.summary || post.content || '')
  const [editCategory, setEditCategory] = useState(post.category)
  // 编辑评论
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null)
  const [editCommentContent, setEditCommentContent] = useState('')

  // 当 post 切换时重置编辑态
  const canEditPost = !!currentUser && (
    post.authorId === currentUser.id || currentUser.role === 'admin' ||
    categories.some(c => c.name === post.category && c.moderatorId === currentUser.id)
  )

  const pinnedPosts = useMemo(() => posts.filter(p => p.pinned).slice(0, 5), [posts])

  const attachments = post.attachments || []
  const attachmentGroups = groupAttachments(attachments)
  const imageAttachments = attachmentGroups.loose.filter(a => getPreviewKind(a.name, a.type) === 'image')
  const videoAttachments = attachmentGroups.loose.filter(a => getPreviewKind(a.name, a.type) === 'video')
  const fileAttachments = attachmentGroups.loose.filter(a => {
    const kind = getPreviewKind(a.name, a.type)
    return kind !== 'image' && kind !== 'video'
  })
  const folderFileCount = attachmentGroups.folders.reduce((sum, g) => sum + g.files.length, 0)

  const toggleFolder = (name: string) => {
    setOpenFolders(prev => prev.includes(name) ? prev.filter(n => n !== name) : [...prev, name])
  }

  const commentMap = useMemo(() => {
    const m = new Map<string, Comment>()
    comments.forEach(c => m.set(c.id, c))
    return m
  }, [comments])

  const childrenMap = useMemo(() => {
    const m = new Map<string, Comment[]>()
    comments.forEach(c => {
      if (c.parentId && commentMap.has(c.parentId)) {
        const list = m.get(c.parentId) || []
        list.push(c)
        m.set(c.parentId, list)
      }
    })
    return m
  }, [comments, commentMap])

  const rootComments = comments.filter(c => !c.parentId || !commentMap.has(c.parentId))

  // 全局管理员或本板块管理员均可删除评论
  const isBoardModerator = !!currentUser && categories.some(
    c => c.name === post.category && c.moderatorId === currentUser.id
  )
  const canModerateComments = !!currentUser && (currentUser.role === 'admin' || isBoardModerator)

  const handleDeleteComment = async (c: Comment) => {
    if (!window.confirm('确定删除这条评论及其所有回复吗？')) return
    const ids = new Set<string>()
    const collect = (id: string) => {
      ids.add(id)
      ;(childrenMap.get(id) || []).forEach(ch => collect(ch.id))
    }
    collect(c.id)
    if (replyTarget && ids.has(replyTarget.id)) setReplyTarget(null)
    try {
      await onDeleteComment(c.id)
    } catch (err) {
      window.alert(err instanceof Error ? err.message : '删除评论失败')
    }
  }

  const startEditComment = (c: Comment) => {
    setEditingCommentId(c.id)
    setEditCommentContent(c.content)
  }

  const saveEditComment = async () => {
    if (!editingCommentId) return
    const content = editCommentContent.trim()
    if (!content) { window.alert('评论内容不能为空'); return }
    try {
      await onUpdateComment(editingCommentId, content)
      setEditingCommentId(null)
    } catch (err) {
      window.alert(err instanceof Error ? err.message : '保存失败')
    }
  }

  const saveEditPost = async () => {
    if (!editTitle.trim()) { window.alert('标题不能为空'); return }
    try {
      await onUpdatePost(post.id, {
        title: editTitle.trim(),
        summary: editSummary.trim(),
        category: editCategory,
      })
      setEditingPost(false)
    } catch (err) {
      window.alert(err instanceof Error ? err.message : '保存失败')
    }
  }

  const handleDeletePost = async () => {
    if (!window.confirm('确定删除这篇帖子吗？帖子下所有评论和附件也会一起删除。')) return
    try {
      await onDeletePost(post.id)
      onBack()
    } catch (err) {
      window.alert(err instanceof Error ? err.message : '删除失败')
    }
  }

  const renderComment = (c: Comment, depth: number) => {
    const children = childrenMap.get(c.id) || []
    const parentAuthor = c.parentId ? commentMap.get(c.parentId)?.author : undefined
    const canEditComment = !!currentUser && (canModerateComments || c.authorId === currentUser.id)
    const isEditing = editingCommentId === c.id
    return (
      <div key={c.id} className={`post-comment ${depth > 0 ? 'is-reply' : ''}`}>
        <div className="post-comment-head">
          <span className="post-comment-avatar">{c.author.slice(0, 1)}</span>
          <span className="post-comment-author-name">{c.author}</span>
          {parentAuthor && <span className="post-comment-reply-to">回复 @{parentAuthor}</span>}
          <span className="post-comment-date">{c.date}</span>
          {currentUser && (
            <button
              className="post-comment-reply-btn"
              onClick={() => setReplyTarget(c)}
            >回复</button>
          )}
          {canEditComment && !isEditing && (
            <button
              className="post-comment-edit-btn"
              onClick={() => startEditComment(c)}
            >编辑</button>
          )}
          {currentUser && (canModerateComments || c.authorId === currentUser.id) && (
            <button
              className="post-comment-delete-btn"
              onClick={() => handleDeleteComment(c)}
            >删除</button>
          )}
        </div>
        {isEditing ? (
          <div className="post-comment-edit-form">
            <textarea
              className="messages-input post-comment-edit-textarea"
              value={editCommentContent}
              onChange={e => setEditCommentContent(e.target.value)}
              rows={3}
              autoFocus
            />
            <div className="post-comment-edit-actions">
              <button className="messages-send-btn" onClick={saveEditComment}>保存</button>
              <button
                className="post-comment-edit-cancel"
                onClick={() => setEditingCommentId(null)}
              >取消</button>
            </div>
          </div>
        ) : (
          <div className="post-comment-content">{c.content}</div>
        )}
        {children.length > 0 && (
          <div className="post-comment-replies">
            {children.map(ch => renderComment(ch, depth + 1))}
          </div>
        )}
      </div>
    )
  }

  const handleComment = () => {
    const content = draft.trim()
    if (!content) return
    onAddComment(post.id, content, replyTarget?.id)
    setDraft('')
    setReplyTarget(null)
  }

  return (
    <div className="content-row">
      <section className="post-detail-center">
        <button className="post-back-btn" onClick={onBack}>
          <IconChevronLeft /> 返回
        </button>

        <article className="post-detail-card">
          <div className="post-detail-meta">
            <span
              className="item-tag"
              onClick={() => onGoToPosts(post.category)}
            >{post.category}</span>
            {post.pinned && <span className="item-tag pin-tag">置顶</span>}
            <span className="post-detail-date">{post.date}</span>
            {canEditPost && !editingPost && (
              <button className="post-detail-edit-btn" onClick={() => setEditingPost(true)}>
                ✏️ 编辑
              </button>
            )}
          </div>

          {editingPost ? (
            <div className="post-edit-form">
              <input
                className="post-edit-title"
                value={editTitle}
                onChange={e => setEditTitle(e.target.value)}
                placeholder="帖子标题"
                autoFocus
              />
              <select
                className="post-edit-category"
                value={editCategory}
                onChange={e => setEditCategory(e.target.value)}
              >
                {categories.map(c => (
                  <option key={c.id} value={c.name}>{c.name}</option>
                ))}
              </select>
              <textarea
                className="post-edit-summary"
                value={editSummary}
                onChange={e => setEditSummary(e.target.value)}
                rows={6}
                placeholder="帖子正文 / 摘要"
              />
              <div className="post-edit-actions">
                <button className="messages-send-btn" onClick={saveEditPost}>💾 保存</button>
                <button
                  className="post-edit-cancel"
                  onClick={() => {
                    setEditingPost(false)
                    setEditTitle(post.title)
                    setEditSummary(post.summary || post.content || '')
                    setEditCategory(post.category)
                  }}
                >取消</button>
              </div>
            </div>
          ) : (
            <>
              <h1 className="post-detail-title">{post.title}</h1>
              <div className="post-detail-body">{post.content || post.summary}</div>
            </>
          )}

          {videoAttachments.length > 0 && (
            <div className="post-media-block">
              {videoAttachments.map(v => (
                <video
                  key={v.id}
                  className="post-media-video"
                  src={fileUrl(v.id)}
                  controls
                  preload="metadata"
                  playsInline
                />
              ))}
            </div>
          )}

          {imageAttachments.length > 0 && (
            <div className="post-media-block">
              <div className={`post-media-grid ${imageAttachments.length === 1 ? 'single' : ''}`}>
                {imageAttachments.map(a => (
                  <button
                    key={a.id}
                    className={`post-media-item ${imageAttachments.length === 1 ? 'single' : ''}`}
                    onClick={() => setPreviewFile(a)}
                    aria-label={`查看图片 ${a.name}`}
                  >
                    <img src={fileUrl(a.id)} alt={a.name} loading="lazy" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {fileAttachments.length > 0 && (
            <div className="post-attachments">
              <div className="post-attachments-head">
                <IconPaperclip />
                <span>附件 {fileAttachments.length} 个 · 已存入仓库</span>
              </div>
              {fileAttachments.map(a => (
                <div key={a.id} className="post-attachment-item">
                  <span className="post-attachment-icon"><IconFile /></span>
                  <button
                    className="post-attachment-name post-attachment-preview-link"
                    onClick={() => setPreviewFile(a)}
                    title={`在线预览 ${a.name}`}
                  >
                    {a.name}
                  </button>
                  <span className="post-attachment-size">{formatFileSize(a.size)}</span>
                  <button
                    className="post-attachment-download"
                    onClick={() => setPreviewFile(a)}
                    aria-label={`预览 ${a.name}`}
                  >
                    <IconEye /> 查看
                  </button>
                  <button
                    className="post-attachment-download"
                    onClick={() => downloadAttachment(a.id, a.name)}
                    aria-label={`下载 ${a.name}`}
                  >
                    <IconDownload /> 下载
                  </button>
                </div>
              ))}
            </div>
          )}

          {attachmentGroups.folders.length > 0 && (
            <div className="post-attachments">
              <div className="post-attachments-head">
                <IconFolder />
                <span>文件夹 {attachmentGroups.folders.length} 个 · 共 {folderFileCount} 个文件 · 已存入仓库</span>
              </div>
              <div className="post-folder-list">
                {attachmentGroups.folders.map(g => {
                  const open = openFolders.includes(g.name)
                  const totalSize = g.files.reduce((sum, f) => sum + f.size, 0)
                  return (
                    <div key={g.name} className="post-folder-entry">
                      <button
                        type="button"
                        className="post-folder-entry-head"
                        onClick={() => toggleFolder(g.name)}
                        aria-expanded={open}
                      >
                        <span className={`post-folder-entry-chevron ${open ? 'open' : ''}`}><IconChevronLeft /></span>
                        <IconFolder />
                        <span className="post-folder-entry-name">{g.name}</span>
                        <span className="post-folder-entry-meta">{g.files.length} 个文件 · {formatFileSize(totalSize)}</span>
                      </button>
                      {open && (
                        <div className="post-folder-entry-files">
                          {g.files.map(a => (
                            <div key={a.id} className="post-attachment-item post-folder-entry-file">
                              <span className="post-attachment-icon"><IconFile /></span>
                              <button
                                className="post-attachment-name post-attachment-preview-link"
                                onClick={() => setPreviewFile(a)}
                                title={`在线预览 ${a.name}`}
                              >
                                {attachmentPath(a, g.name)}
                              </button>
                              <span className="post-attachment-size">{formatFileSize(a.size)}</span>
                              <button
                                className="post-attachment-download"
                                onClick={() => setPreviewFile(a)}
                                aria-label={`预览 ${a.name}`}
                              >
                                <IconEye /> 查看
                              </button>
                              <button
                                className="post-attachment-download"
                                onClick={() => downloadAttachment(a.id, a.name)}
                                aria-label={`下载 ${a.name}`}
                              >
                                <IconDownload /> 下载
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          <div className="post-detail-actions">
            <span
              className="post-detail-author"
              onClick={() => post.authorId && onViewProfile(post.authorId)}
            >{post.author}</span>
            <span className="stat-item"><IconEye /> {post.views}</span>
            <span className="stat-item"><IconMessage /> {comments.length}</span>
            <button
              className={`post-collect-btn ${isCollected ? 'active' : ''}`}
              onClick={() => onToggleCollect(post.id)}
              aria-label={isCollected ? '取消收藏' : '收藏帖子'}
            >
              <IconBookmark /> {isCollected ? '已收藏' : '收藏'}
            </button>
            {canEditPost && (
              <button
                className="post-delete-btn"
                onClick={handleDeletePost}
                aria-label="删除帖子"
              >🗑️ 删除帖子</button>
            )}
          </div>
        </article>

        <div className="post-comments">
          <div className="profile-section-head">
            <IconMessage />
            <h2>评论 {comments.length}</h2>
            <span className="accent-dot" />
          </div>

          <div className="post-comment-list">
            {rootComments.map(c => renderComment(c, 0))}
            {comments.length === 0 && (
              <div className="post-empty">暂无评论，来发表第一条吧</div>
            )}
          </div>

          {replyTarget && (
            <div className="post-comment-reply-banner">
              <span>正在回复 <b>@{replyTarget.author}</b></span>
              <button
                className="post-comment-reply-cancel"
                onClick={() => setReplyTarget(null)}
                aria-label="取消回复"
              ><IconClose /> 取消</button>
            </div>
          )}

          {currentUser ? (
            <div className="post-comment-input-bar">
              <input
                type="text"
                className="messages-input"
                placeholder={replyTarget ? `回复 @${replyTarget.author}…` : '发表评论…'}
                value={draft}
                onChange={e => setDraft(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleComment()}
              />
              <button
                className="messages-send-btn"
                onClick={handleComment}
                aria-label="发表评论"
              >
                <IconMessage />
              </button>
            </div>
          ) : (
            <div className="post-comment-login-hint">登录后即可发表评论</div>
          )}
        </div>
      </section>

      <aside className="right-modules">
        <section className="module-card" aria-label="新闻">
          <div className="module-head">
            <IconNewspaper />
            <h2>新闻</h2>
            <span className="accent-dot" />
          </div>
          <div className="module-body">
            {pinnedPosts.map(p => (
              <article key={p.id} className="item" onClick={() => onGoToPosts(p.category)}>
                <div className="item-meta">
                  <span className="item-tag pin-tag">置顶</span>
                  <span className="item-date">{p.date}</span>
                </div>
                <div className="item-title">{p.title}</div>
              </article>
            ))}
            {pinnedPosts.length === 0 && (
              <div className="item empty-hint">暂无置顶新闻</div>
            )}
          </div>
        </section>

        <section className="module-card" aria-label="板块分类">
          <div className="module-head">
            <IconCode />
            <h2>板块分类</h2>
            <span className="accent-dot" />
          </div>
          <div className="module-body">
            {categories.map(c => (
              <article
                key={c.id}
                className="item category-item"
                onClick={() => onGoToPosts(c.name)}
              >
                <div className="item-meta">
                  <span className="item-tag">{c.name}</span>
                  <span className="item-date">
                    {c.count} 帖{c.moderatorName ? ` · 管理员 ${c.moderatorName}` : ''}
                  </span>
                </div>
                <div className="item-title">进入 {c.name} 板块</div>
              </article>
            ))}
          </div>
        </section>
      </aside>

      {previewFile && (
        <FilePreview file={previewFile} onClose={() => setPreviewFile(null)} />
      )}
    </div>
  )
}
