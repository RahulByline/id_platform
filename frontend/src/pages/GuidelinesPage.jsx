import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api from '../api/client';

const GUIDELINE_ACCEPT_TYPES =
  '.pdf,.doc,.docx,.txt,.ppt,.pptx,.xls,.xlsx,.csv,.md,.rtf,.png,.jpg,.jpeg,.webp';

export default function GuidelinesPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [guidelines, setGuidelines] = useState({
    accessibilityGuidelineName: null,
    contentGuidelineName: null,
    accessibilityGuidelineNames: [],
    contentGuidelineNames: [],
  });

  useEffect(() => {
    api
      .get(`/projects/${id}/guidelines`)
      .then((r) => r.data || {})
      .then((data) => {
        setGuidelines({
          accessibilityGuidelineName: data?.accessibilityGuidelineName || null,
          contentGuidelineName: data?.contentGuidelineName || null,
          accessibilityGuidelineNames: Array.isArray(data?.accessibilityGuidelineNames)
            ? data.accessibilityGuidelineNames
            : data?.accessibilityGuidelineName
              ? [data.accessibilityGuidelineName]
              : [],
          contentGuidelineNames: Array.isArray(data?.contentGuidelineNames)
            ? data.contentGuidelineNames
            : data?.contentGuidelineName
              ? [data.contentGuidelineName]
              : [],
        });
      })
      .finally(() => setLoading(false));
  }, [id]);

  const uploadGuideline = async (kind, file) => {
    const files = Array.from(file || []);
    if (!files.length) return;
    setUploading(true);
    try {
      const form = new FormData();
      for (const f of files) {
        if (kind === 'accessibility') form.append('accessibilityGuideline', f);
        if (kind === 'content') form.append('contentGuideline', f);
      }
      const { data } = await api.post(`/projects/${id}/guidelines`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setGuidelines({
        accessibilityGuidelineName: data?.accessibilityGuidelineName || null,
        contentGuidelineName: data?.contentGuidelineName || null,
        accessibilityGuidelineNames: Array.isArray(data?.accessibilityGuidelineNames)
          ? data.accessibilityGuidelineNames
          : data?.accessibilityGuidelineName
            ? [data.accessibilityGuidelineName]
            : [],
        contentGuidelineNames: Array.isArray(data?.contentGuidelineNames)
          ? data.contentGuidelineNames
          : data?.contentGuidelineName
            ? [data.contentGuidelineName]
            : [],
      });
      alert('Guideline uploaded successfully.');
    } catch (err) {
      alert(err.response?.data?.error || 'Guideline upload failed');
    } finally {
      setUploading(false);
    }
  };

  const downloadGuideline = async (kind) => {
    try {
      const resp = await api.get(`/projects/${id}/guidelines/download/${kind}`, {
        responseType: 'blob',
      });
      const blob = resp.data;
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const fallback =
        kind === 'accessibility'
          ? guidelines.accessibilityGuidelineName || `accessibility_guideline_${id}`
          : guidelines.contentGuidelineName || `design_guideline_${id}`;
      a.href = objectUrl;
      a.download = fallback;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 5000);
    } catch (err) {
      alert(err.response?.data?.error || 'Guideline download failed');
    }
  };

  const removeGuideline = async (kind, index) => {
    try {
      const { data } = await api.delete(`/projects/${id}/guidelines/${kind}/${index}`);
      setGuidelines({
        accessibilityGuidelineName: data?.accessibilityGuidelineName || null,
        contentGuidelineName: data?.contentGuidelineName || null,
        accessibilityGuidelineNames: Array.isArray(data?.accessibilityGuidelineNames)
          ? data.accessibilityGuidelineNames
          : [],
        contentGuidelineNames: Array.isArray(data?.contentGuidelineNames)
          ? data.contentGuidelineNames
          : [],
      });
    } catch (err) {
      alert(err.response?.data?.error || 'Guideline remove failed');
    }
  };

  if (loading) return <div className="p-12">Loading...</div>;

  return (
    <div>
      <div className="px-12 py-10 border-b border-cream bg-white">
        <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-sage flex items-center gap-2 mb-2">
          <span className="w-6 h-px bg-sage" />
          Guidelines
        </div>
        <h1 className="font-serif text-4xl text-ink mb-2">
          Guideline <span className="italic text-sage">Files</span>
        </h1>
        <p className="text-mist text-sm max-w-xl">
          Upload accessibility and design guidelines for this project.
        </p>
      </div>

      <div className="p-12">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="border border-cream rounded-lg p-4 bg-white">
            <div className="text-sm font-semibold text-slate mb-2">Accessibility Guidelines</div>
            <div className="text-xs text-mist mb-3 truncate">
              {guidelines.accessibilityGuidelineName || 'No file uploaded'}
            </div>
            <div className="flex gap-2">
              <label className="px-3 py-1.5 border border-sage text-sage rounded-lg text-xs font-semibold hover:bg-sage/10 cursor-pointer">
                {uploading ? 'Uploading...' : 'Upload'}
                <input
                  type="file"
                  accept={GUIDELINE_ACCEPT_TYPES}
                  multiple
                  className="hidden"
                  disabled={uploading}
                  onChange={(e) => uploadGuideline('accessibility', e.target.files)}
                />
              </label>
              {guidelines.accessibilityGuidelineName && (
                <button
                  type="button"
                  onClick={() => downloadGuideline('accessibility')}
                  className="px-3 py-1.5 border border-cream rounded-lg text-xs font-semibold hover:bg-paper"
                >
                  Download
                </button>
              )}
            </div>
            {guidelines.accessibilityGuidelineNames?.length > 0 && (
              <div className="mt-3 border-t border-cream pt-3 space-y-2">
                {guidelines.accessibilityGuidelineNames.map((name, idx) => (
                  <div key={`${name}-${idx}`} className="flex items-center gap-2">
                    <div className="text-xs text-slate truncate flex-1">{name}</div>
                    <button
                      type="button"
                      onClick={() => removeGuideline('accessibility', idx)}
                      className="w-5 h-5 rounded-full border border-rose-200 text-rose-600 text-xs leading-4 hover:bg-rose-50"
                      title="Remove file"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="border border-cream rounded-lg p-4 bg-white">
            <div className="text-sm font-semibold text-slate mb-2">Design Guidelines</div>
            <div className="text-xs text-mist mb-3 truncate">
              {guidelines.contentGuidelineName || 'No file uploaded'}
            </div>
            <div className="flex gap-2">
              <label className="px-3 py-1.5 border border-sage text-sage rounded-lg text-xs font-semibold hover:bg-sage/10 cursor-pointer">
                {uploading ? 'Uploading...' : 'Upload'}
                <input
                  type="file"
                  accept={GUIDELINE_ACCEPT_TYPES}
                  multiple
                  className="hidden"
                  disabled={uploading}
                  onChange={(e) => uploadGuideline('content', e.target.files)}
                />
              </label>
              {guidelines.contentGuidelineName && (
                <button
                  type="button"
                  onClick={() => downloadGuideline('content')}
                  className="px-3 py-1.5 border border-cream rounded-lg text-xs font-semibold hover:bg-paper"
                >
                  Download
                </button>
              )}
            </div>
            {guidelines.contentGuidelineNames?.length > 0 && (
              <div className="mt-3 border-t border-cream pt-3 space-y-2">
                {guidelines.contentGuidelineNames.map((name, idx) => (
                  <div key={`${name}-${idx}`} className="flex items-center gap-2">
                    <div className="text-xs text-slate truncate flex-1">{name}</div>
                    <button
                      type="button"
                      onClick={() => removeGuideline('content', idx)}
                      className="w-5 h-5 rounded-full border border-rose-200 text-rose-600 text-xs leading-4 hover:bg-rose-50"
                      title="Remove file"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="px-12 py-5 bg-white border-t border-cream flex gap-3">
        <button onClick={() => navigate(`/projects/${id}/stage2`)} className="px-5 py-2.5 border border-cream rounded-lg font-semibold hover:border-ink">
          ↩ Back to IDD
        </button>
        <button
          onClick={() => navigate(`/projects/${id}/stage3`)}
          className="px-5 py-2.5 bg-ink text-paper font-semibold rounded-lg hover:bg-slate"
        >
          Proceed to Storyboard →
        </button>
      </div>
    </div>
  );
}
