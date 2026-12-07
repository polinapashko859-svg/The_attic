import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <section className="not-found-page" aria-labelledby="not-found-title">
      <p className="branch-eyebrow">СТРАНИЦА НЕ НАЙДЕНА</p>
      <h1 id="not-found-title">Кажется, этой страницы нет на чердаке</h1>
      <p>Проверьте адрес или вернитесь к публикациям.</p>
      <Link to="/" className="btn-primary">Открыть ленту</Link>
    </section>
  );
}
