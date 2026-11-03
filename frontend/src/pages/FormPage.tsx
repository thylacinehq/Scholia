import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import axios from 'axios';

interface FormQuestion {
  id: string;
  label: string;
  type: 'text' | 'long_text' | 'number' | 'email' | 'url' | 'select';
  required: boolean;
  mapsTo: string;
  options?: string[];
}

interface PublicForm {
  id: string;
  title: string;
  description?: string;
  config: {
    questions: FormQuestion[];
  };
}

const publicApi = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:9900',
  timeout: 15000,
});

export default function FormPage() {
  const { slug } = useParams<{ slug: string }>();
  const [form, setForm] = useState<PublicForm | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) return;
    publicApi.get(`/f/${slug}`)
      .then(res => {
        setForm(res.data.data);
        setLoading(false);
      })
      .catch(() => {
        setNotFound(true);
        setLoading(false);
      });
  }, [slug]);

  const handleChange = (qId: string, value: string) => {
    setAnswers(prev => ({ ...prev, [qId]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;

    // Validate required
    for (const q of form.config.questions || []) {
      if (q.required && !answers[q.id]?.trim()) {
        setError(`"${q.label}" is required.`);
        return;
      }
    }

    setSubmitting(true);
    setError(null);
    try {
      await publicApi.post(`/f/${slug}`, { ...answers, _hp: '' });
      setSubmitted(true);
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.data?.error) {
        setError(err.response.data.error);
      } else {
        setError('Submission failed. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-dark-950 flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-2 border-pulse-500 border-t-transparent rounded-full" />
      </div>
    );
  }

  if (notFound || !form) {
    return (
      <div className="min-h-screen bg-dark-950 flex items-center justify-center p-4">
        <div className="text-center space-y-3">
          <div className="text-4xl">404</div>
          <h1 className="text-xl font-semibold text-dark-100">Form not found</h1>
          <p className="text-dark-400 text-sm">This form may have been removed or deactivated.</p>
        </div>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="min-h-screen bg-dark-950 flex items-center justify-center p-4">
        <div className="text-center space-y-4 max-w-sm">
          <div className="w-16 h-16 rounded-full bg-green-500/20 flex items-center justify-center mx-auto">
            <svg className="w-8 h-8 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h1 className="text-xl font-semibold text-dark-100">Thank you!</h1>
          <p className="text-dark-400 text-sm">Your response has been submitted successfully.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-dark-950 py-12 px-4">
      <div className="max-w-lg mx-auto">
        {/* Brand header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 text-pulse-400 font-bold text-lg mb-6">
            <div className="w-7 h-7 rounded-lg bg-pulse-500 flex items-center justify-center text-white text-sm font-bold">P</div>
            Pulse
          </div>
        </div>

        {/* Form card */}
        <div className="bg-dark-900 border border-dark-700 rounded-2xl shadow-xl overflow-hidden">
          {/* Header */}
          <div className="px-6 pt-6 pb-4 border-b border-dark-700">
            <h1 className="text-xl font-bold text-dark-100">{form.title}</h1>
            {form.description && (
              <p className="text-dark-400 text-sm mt-1">{form.description}</p>
            )}
          </div>

          {/* Form body */}
          <form onSubmit={handleSubmit} className="p-6 space-y-5">
            {/* Honeypot - hidden */}
            <input type="text" name="_hp" style={{ display: 'none' }} tabIndex={-1} autoComplete="off" />

            {(form.config.questions || []).map(q => (
              <div key={q.id} className="space-y-1.5">
                <label className="text-sm font-medium text-dark-200">
                  {q.label}
                  {q.required && <span className="text-red-400 ml-1">*</span>}
                </label>

                {q.type === 'long_text' ? (
                  <textarea
                    value={answers[q.id] || ''}
                    onChange={e => handleChange(q.id, e.target.value)}
                    rows={4}
                    required={q.required}
                    className="w-full bg-dark-800 border border-dark-600 rounded-lg px-3 py-2 text-sm text-dark-100 placeholder-dark-500 focus:outline-none focus:border-pulse-500 resize-none"
                    placeholder="Your answer..."
                  />
                ) : q.type === 'select' && q.options?.length ? (
                  <select
                    value={answers[q.id] || ''}
                    onChange={e => handleChange(q.id, e.target.value)}
                    required={q.required}
                    className="w-full bg-dark-800 border border-dark-600 rounded-lg px-3 py-2 text-sm text-dark-100 focus:outline-none focus:border-pulse-500"
                  >
                    <option value="">Select an option...</option>
                    {q.options.map(opt => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    type={q.type === 'email' ? 'email' : q.type === 'url' ? 'url' : q.type === 'number' ? 'number' : 'text'}
                    value={answers[q.id] || ''}
                    onChange={e => handleChange(q.id, e.target.value)}
                    required={q.required}
                    className="w-full bg-dark-800 border border-dark-600 rounded-lg px-3 py-2 text-sm text-dark-100 placeholder-dark-500 focus:outline-none focus:border-pulse-500"
                    placeholder="Your answer..."
                  />
                )}
              </div>
            ))}

            {(form.config.questions || []).length === 0 && (
              <p className="text-dark-500 text-sm text-center py-4">This form has no questions yet.</p>
            )}

            {error && (
              <div className="bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-3 text-sm text-red-400">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || form.config.questions?.length === 0}
              className="w-full bg-pulse-600 hover:bg-pulse-500 text-white font-medium py-2.5 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting ? 'Submitting...' : 'Submit'}
            </button>
          </form>
        </div>

        <p className="text-center text-xs text-dark-600 mt-6">
          Powered by <span className="text-pulse-500">Pulse</span>
        </p>
      </div>
    </div>
  );
}
