import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { fetchSketches, deleteSketch, addSketch } from '../api';
import useDebounce from '../hooks/useDebounce'; 
import { normalizeSketchBranch, SKETCH_BRANCHES } from '../constants/sketchBranches';
import UserAvatar from './UserAvatar';
import LikeButton from './LikeButton';
import BookInspiration from './BookInspiration';
import {
  CONTENT_MAX_LENGTH,
  CONTENT_MIN_LENGTH,
  IMAGE_URL_MAX_LENGTH,
  TITLE_MAX_LENGTH,
  TITLE_MIN_LENGTH
} from '../constants/sketchLimits';

export default function SketchList({ user }) {
  const [sketches, setSketches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [toastMessage, setToastMessage] = useState(null);
  
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery, 500); 
  const [filterPaper, setFilterPaper] = useState('all');
  const [sortBy, setSortBy] = useState('newest');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState(null);
  
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [openMenuId, setOpenMenuId] = useState(null);
  
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newPaper, setNewPaper] = useState('parchment');
  const [newImage, setNewImage] = useState('');
  const [selectedBook, setSelectedBook] = useState(null);
  const [formError, setFormError] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  const menuRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setOpenMenuId(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const query = { page, limit: 12, sort: sortBy };
        if (debouncedSearch) query.search = debouncedSearch;
        if (filterPaper !== 'all') query.paperType = filterPaper;

        const response = await fetchSketches({ signal: controller.signal, params: query });
        setSketches(response.data.items);
        setPagination(response.data.pagination);
      } catch (err) {
        if (err.name !== 'CanceledError' && err.name !== 'AbortError') {
          setError("Сервер недоступен или произошла ошибка.");
        }
      } finally {
        setLoading(false);
      }
    };

    load();

    return () => {
      controller.abort();
    };
  }, [debouncedSearch, filterPaper, page, sortBy]);

  const showToast = (message) => {
    setToastMessage(message);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const confirmDelete = async () => {
    if (!deleteTarget || isDeleting) return;
    const sketchToDelete = deleteTarget;
    setIsDeleting(true);
    setDeleteError('');
    try {
      await deleteSketch(sketchToDelete.id);
      setSketches((prev) => prev.filter((item) => String(item.id) !== String(sketchToDelete.id)));
      setDeleteTarget(null);
      setOpenMenuId(null);
      showToast("Набросок удален");
    } catch (requestError) {
      setDeleteError(requestError.response?.data?.error || "Не удалось удалить публикацию. Попробуйте ещё раз.");
    } finally {
      setIsDeleting(false);
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    const title = newTitle.trim();
    const content = newContent.trim();
    const imageUrl = newImage.trim() || null;

    if (title.length < TITLE_MIN_LENGTH || title.length > TITLE_MAX_LENGTH) {
      setFormError(`Заголовок должен содержать от ${TITLE_MIN_LENGTH} до ${TITLE_MAX_LENGTH} символов.`);
      return;
    }
    if (content.length < CONTENT_MIN_LENGTH || content.length > CONTENT_MAX_LENGTH) {
      setFormError(`Текст должен содержать от ${CONTENT_MIN_LENGTH} до ${CONTENT_MAX_LENGTH} символов.`);
      return;
    }

    const words = content.split(/\s+/).length;
    const readingTime = Math.ceil(words / 150) || 1;
    const tempId = `temp-${Date.now()}`;

    const optimisticSketch = {
      id: tempId,
      title,
      content,
      author: user.name || "Аноним",
      paperType: newPaper,
      readingTime,
      imageUrl,
      inspirationBook: selectedBook,
      createdAt: new Date().toISOString(),
      userId: user.id
    };

    setSketches((prev) => [optimisticSketch, ...prev]);
    setIsCreating(true);
    setFormError('');

    try {
      const response = await addSketch({
        title: optimisticSketch.title,
        content: optimisticSketch.content,
        paperType: optimisticSketch.paperType,
        readingTime: optimisticSketch.readingTime,
        imageUrl: optimisticSketch.imageUrl,
        inspirationBook: optimisticSketch.inspirationBook
      });

      setSketches((prev) => 
        prev.map(item => item.id === tempId ? response.data : item)
      );
      setPage(1);
      setIsCreateOpen(false);
      setNewTitle('');
      setNewContent('');
      setNewImage('');
      setNewPaper('parchment');
      setSelectedBook(null);
      showToast("Набросок успешно создан!");
    } catch (err) {
      setSketches((prev) => prev.filter(item => item.id !== tempId));
      setFormError(err.response?.data?.error || "Не удалось создать публикацию. Попробуйте ещё раз.");
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="sketch-manager">
      {toastMessage && <div className="toast-rollback-notification">{toastMessage}</div>}

      {deleteTarget && (
        <div className="modal-overlay">
          <div className="modal-content" role="alertdialog" aria-modal="true" aria-labelledby="delete-sketch-title">
            <h3 id="delete-sketch-title">Удалить набросок?</h3>
            <p>Вы уверены, что хотите навсегда удалить "{deleteTarget.title}"?</p>
            {deleteError && <p className="form-error" role="alert">{deleteError}</p>}
            <div className="modal-actions">
              <button type="button" className="btn-primary" onClick={confirmDelete} disabled={isDeleting} style={{ background: '#731924' }}>
                {isDeleting ? 'Удаляем...' : 'Удалить'}
              </button>
              <button type="button" className="btn-cancel" onClick={() => { setDeleteTarget(null); setDeleteError(''); }} disabled={isDeleting}>
                Отмена
              </button>
            </div>
          </div>
        </div>
      )}

      {isCreateOpen && (
        <div className="modal-overlay">
          <form className="modal-content create-sketch-form" onSubmit={handleCreate}>
            <h3 style={{ textAlign: 'center' }}>Новый набросок</h3>
            {formError && <p className="form-error" role="alert">{formError}</p>}
            <div className="form-group">
              <label>Заголовок:</label>
              <input
                className="form-control"
                value={newTitle}
                onChange={e => { setNewTitle(e.target.value); setFormError(''); }}
                minLength={TITLE_MIN_LENGTH}
                maxLength={TITLE_MAX_LENGTH}
                required
              />
              <span className="field-hint">{newTitle.length}/{TITLE_MAX_LENGTH} символов</span>
            </div>
            <div className="form-group">
              <label>Ветка:</label>
              <select className="form-control" value={newPaper} onChange={e => setNewPaper(e.target.value)}>
                {SKETCH_BRANCHES.map(branch => (
                  <option key={branch.value} value={branch.value}>{branch.icon} {branch.label}</option>
                ))}
              </select>
              <p className="branch-hint">
                {SKETCH_BRANCHES.find(branch => branch.value === newPaper)?.hint}
              </p>
            </div>
            <div className="form-group">
              <label>Ссылка на фото:</label>
              <input
                type="url"
                className="form-control"
                value={newImage}
                onChange={e => { setNewImage(e.target.value); setFormError(''); }}
                maxLength={IMAGE_URL_MAX_LENGTH}
                placeholder="https://..."
              />
            </div>
            <BookInspiration selectedBook={selectedBook} onSelect={setSelectedBook} />
            <div className="form-group">
              <label>Текст:</label>
              <textarea
                className="form-control"
                rows="5"
                value={newContent}
                onChange={e => { setNewContent(e.target.value); setFormError(''); }}
                minLength={CONTENT_MIN_LENGTH}
                maxLength={CONTENT_MAX_LENGTH}
                required
              />
              <span className="field-hint">{newContent.length}/{CONTENT_MAX_LENGTH} символов</span>
            </div>
            <div className="modal-actions">
              <button type="submit" className="btn-primary" disabled={isCreating}>
                {isCreating ? 'Публикуем...' : 'Опубликовать'}
              </button>
              <button type="button" className="btn-cancel" onClick={() => setIsCreateOpen(false)} disabled={isCreating}>Отмена</button>
            </div>
          </form>
        </div>
      )}

      <div className="feed-toolbar">
        <div>
          <h1>Лента чердака</h1>
          <p>Истории, мысли и воспоминания из разных уголков чердака.</p>
        </div>
        {user && (
          <button className="btn-primary feed-create-button" onClick={() => { setFormError(''); setSelectedBook(null); setIsCreateOpen(true); }}>
            + Написать
          </button>
        )}
      </div>

      <section className="branch-browser">
        <div className="branch-browser-heading">
          <div>
            <span className="branch-eyebrow">АРХИВ ЧЕРДАКА</span>
            <h2>Выберите свою ветку</h2>
            <p>У каждой истории — своя бумага, настроение и глава.</p>
          </div>
          <button
            type="button"
            className={`branch-all-button ${filterPaper === 'all' ? 'active' : ''}`}
            aria-pressed={filterPaper === 'all'}
            onClick={() => { setFilterPaper('all'); setPage(1); }}
          >
            Все истории <span aria-hidden="true">↗</span>
          </button>
        </div>
        <div className="branches-nav" role="group" aria-label="Фильтр по веткам">
          {SKETCH_BRANCHES.map((branch, index) => (
            <button
              key={branch.value}
              type="button"
              className={`branch-card branch-${branch.value} ${filterPaper === branch.value ? 'active' : ''}`}
              data-index={`0${index + 1}`}
              aria-pressed={filterPaper === branch.value}
              onClick={() => { setFilterPaper(branch.value); setPage(1); }}
            >
              <span className="branch-card-top">
                <span className="branch-card-index">ГЛАВА 0{index + 1}</span>
                <span className="branch-card-mark" aria-hidden="true">{branch.icon}</span>
              </span>
              <span className="branch-card-title">{branch.shortLabel}</span>
              <span className="branch-card-description">{branch.hint}</span>
              <span className="branch-card-open">Открыть ветку <span aria-hidden="true">↗</span></span>
            </button>
          ))}
        </div>
      </section>

      <div className="filter-panel">
        <div className="filter-group">
          <input
            type="text"
            className="form-control"
            placeholder="Поиск на сервере (по тексту, автору)..."
            maxLength={100}
            value={searchQuery}
            onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
          />
        </div>
        <div className="filter-group">
          <select className="form-control" value={sortBy} onChange={(e) => { setSortBy(e.target.value); setPage(1); }}>
            <option value="newest">Сначала новые</option>
            <option value="oldest">Сначала старые</option>
            <option value="readingTime">По времени чтения</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="loader-box"><div className="candle-flicker">🕯️</div></div>
      ) : error ? (
        <div className="empty-message-full">
          <p>{error}</p>
        </div>
      ) : (
        <div className="card-grid-pinterest">
          {sketches.map((sketch) => {
            const isOwner = user && String(sketch.userId) === String(user.id);
            const canEdit = isOwner || (user && user.role === 'admin');
            const profileId = sketch.userId || sketch.user?.id;
            const author = sketch.user?.name || sketch.author || 'Аноним';

            return (
              <article 
                key={sketch.id} 
                className={`sketch-card paper-card-${normalizeSketchBranch(sketch.paperType)}${openMenuId === sketch.id ? ' is-menu-open' : ''}`}
                onClick={() => !sketch.id.toString().startsWith('temp-') && navigate(`/sketch/${sketch.id}`)}
              >
                <div className="card-header-user" onClick={(e) => e.stopPropagation()}>
                  {profileId ? (
                    <Link to={`/users/${profileId}`} className="author-profile-link" aria-label={`Профиль автора ${author}`}>
                      <UserAvatar user={{ name: author, avatarUrl: sketch.user?.avatarUrl }} className="author-avatar" />
                      <span className="author-info">
                        <span className="author-name">{author}</span>
                        <span className="post-time">{new Date(sketch.createdAt).toLocaleString('ru-RU')}</span>
                      </span>
                    </Link>
                  ) : (
                    <>
                      <UserAvatar user={{ name: author }} className="author-avatar" />
                      <div className="author-info">
                        <span className="author-name">{author}</span>
                        <span className="post-time">{new Date(sketch.createdAt).toLocaleString('ru-RU')}</span>
                      </div>
                    </>
                  )}
                  
                  {canEdit && !sketch.id.toString().startsWith('temp-') && (
                    <div className="card-menu-wrapper" ref={openMenuId === sketch.id ? menuRef : null}>
                      <button type="button" className="menu-dots-btn" aria-label={`Действия для публикации ${sketch.title}`} onClick={(e) => { e.stopPropagation(); setOpenMenuId(openMenuId === sketch.id ? null : sketch.id); }}>
                        ⋮
                      </button>
                      {openMenuId === sketch.id && (
                        <div className="card-dropdown-menu">
                          <button type="button" onClick={(e) => { e.stopPropagation(); navigate(`/sketch/${sketch.id}`); }}>Открыть</button>
                          <button type="button" className="text-danger" onClick={(e) => { e.stopPropagation(); setDeleteTarget(sketch); }}>Удалить</button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <h2 className="sketch-title">{sketch.title}</h2>
                <p className="sketch-content truncated-text">{sketch.content}</p>

                {sketch.inspirationBook && (
                  <a
                    className="sketch-inspiration-link"
                    href={sketch.inspirationBook.url}
                    target="_blank"
                    rel="noreferrer"
                    onClick={(event) => event.stopPropagation()}
                  >
                    Вдохновлено книгой: {sketch.inspirationBook.title} ↗
                  </a>
                )}

                {sketch.imageUrl && (
                  <div className="sketch-image-wrapper">
                    <img src={sketch.imageUrl} alt={sketch.title} loading="lazy" />
                  </div>
                )}

                <div className="card-actions-bar">
                  <span className="action-time">⏳ {sketch.readingTime || 2} мин</span>
                  <LikeButton
                    key={`${sketch.id}:${sketch.likesCount}:${sketch.likedByMe}`}
                    sketchId={sketch.id}
                    likesCount={sketch.likesCount}
                    likedByMe={sketch.likedByMe}
                    user={user}
                  />
                </div>
              </article>
            );
          })}
          {sketches.length === 0 && (
            <p className="empty-message-full">По заданным условиям публикаций пока нет.</p>
          )}
        </div>
      )}
      {!loading && !error && pagination && pagination.totalPages > 1 && (
        <nav className="pagination-controls" aria-label="Страницы ленты">
          <button
            type="button"
            className="btn-cancel"
            disabled={page <= 1}
            onClick={() => setPage((current) => current - 1)}
          >
            Назад
          </button>
          <span>Страница {pagination.page} из {pagination.totalPages}</span>
          <button
            type="button"
            className="btn-cancel"
            disabled={page >= pagination.totalPages}
            onClick={() => setPage((current) => current + 1)}
          >
            Вперёд
          </button>
        </nav>
      )}
    </div>
  );
}