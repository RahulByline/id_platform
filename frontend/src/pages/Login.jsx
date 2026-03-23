import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email, password);
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.error || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-paper flex items-center justify-center p-6">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 font-serif text-2xl mb-2">
            <span className="w-2 h-2 rounded-full bg-rust" />
            LEARN<span className="text-sage2">FORGE</span>
          </div>
          <p className="text-mist text-sm">AI Instructional Design Platform</p>
        </div>
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-cream rounded-2xl p-8 shadow-sm"
        >
          <h1 className="font-serif text-2xl text-ink mb-6">Sign in</h1>
          {error && (
            <div className="mb-4 p-3 bg-rust/10 border border-rust/20 rounded-lg text-rust text-sm">
              {error}
            </div>
          )}
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-semibold text-slate mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-4 py-2.5 border border-cream rounded-lg bg-paper text-ink focus:border-sage focus:bg-white outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate mb-1">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-2.5 border border-cream rounded-lg bg-paper text-ink focus:border-sage focus:bg-white outline-none"
                required
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="mt-6 w-full py-3 bg-ink text-paper font-semibold rounded-lg hover:bg-slate transition disabled:opacity-60"
          >
            {loading ? 'Signing in...' : 'Sign in'}
          </button>
          <p className="mt-4 text-center text-sm text-mist">
            Don't have an account?{' '}
            <Link to="/register" className="text-sage hover:underline">
              Register
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
