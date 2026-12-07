import { useState } from 'react';
import { likeSketch, unlikeSketch } from '../api';

export default function LikeButton({ sketchId, likesCount = 0, likedByMe = false, user }) {
  const [count, setCount] = useState(likesCount);
  const [liked, setLiked] = useState(likedByMe);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  const handleClick = async (event) => {
    event.stopPropagation();
    if (!user || pending) return;

    const previousCount = count;
    const previousLiked = liked;
    const nextLiked = !liked;
    setLiked(nextLiked);
    setCount(Math.max(0, count + (nextLiked ? 1 : -1)));
    setPending(true);
    setError('');

    try {
      const response = nextLiked
        ? await likeSketch(sketchId)
        : await unlikeSketch(sketchId);
      setLiked(response.data.likedByMe);
      setCount(response.data.likesCount);
    } catch (requestError) {
      setLiked(previousLiked);
      setCount(previousCount);
      setError(requestError.response?.data?.error || 'Не удалось сохранить реакцию.');
    } finally {
      setPending(false);
    }
  };

  return (
    <span className="like-control">
      <button
        type="button"
        className={`like-button ${liked ? 'is-liked' : ''}`}
        onClick={handleClick}
        disabled={!user || pending}
        aria-label={liked ? 'Убрать отметку «Нравится»' : 'Поставить отметку «Нравится»'}
        aria-pressed={liked}
        title={user ? undefined : 'Войдите, чтобы поставить отметку «Нравится»'}
      >
        <span aria-hidden="true">{liked ? '♥' : '♡'}</span>
        <span>{count}</span>
      </button>
      {error && <span className="like-error" role="alert">{error}</span>}
    </span>
  );
}
