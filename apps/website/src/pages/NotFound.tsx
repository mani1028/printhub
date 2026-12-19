import { Link } from "../Link";

export function NotFound() {
  return (
    <main className="section narrow">
      <h1>Page not found</h1>
      <p className="muted">That address is not a PrintHub page.</p>
      <p><Link to="/" className="btn">Back to home</Link></p>
    </main>
  );
}
