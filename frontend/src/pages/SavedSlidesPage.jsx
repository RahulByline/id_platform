import { useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../api/client';

function triggerBrowserDownload(blob, filename) {
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = filename || 'download.pptx';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 5000);
}

export default function SavedSlidesPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const projectId = useMemo(() => Number(id), [id]);
  const hasValidProjectId = Number.isInteger(projectId) && projectId > 0;

  const [loading, setLoading] = useState(true);
  const [savedSlides, setSavedSlides] = useState({ folders: [] });
  const [error, setError] = useState('');
  const [downloading, setDownloading] = useState(false);

  const load = async () => {
    if (!hasValidProjectId) {
      setError('Invalid project selected.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get(`/projects/${projectId}/export/saved-slides`);
      setSavedSlides(data || { folders: [] });
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load saved slides');
      setSavedSlides({ folders: [] });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  const downloadPpt = async (folderName, filename) => {
    if (!folderName || !filename) return;
    setDownloading(true);
    try {
      const resp = await api.get(`/projects/${projectId}/exports/saved-slides/download`, {
        params: { folderName, filename },
        responseType: 'blob',
      });
      triggerBrowserDownload(resp.data, filename);
    } catch (err) {
      setError(err.response?.data?.error || 'Download failed');
    } finally {
      setDownloading(false);
    }
  };

  const previewPpt = () => {
    // Reuse the existing Stage4 PPT preview modal (preview is based on current project mockup specs).
    navigate(`/projects/${projectId}/stage4?pptPreview=1`);
  };

  return (
    <div className="px-12 py-10">
      <div className="border-b border-cream pb-5 mb-5">
        <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-sage flex items-center gap-2 mb-2">
          <span className="w-6 h-px bg-sage" />
          Saved Slides
        </div>
        <h1 className="font-serif text-4xl text-ink">Saved Slides</h1>
        <p className="text-mist text-sm max-w-2xl mt-2">
          Download PPT files saved from the Mockups stage. Folders are created per save action.
        </p>
      </div>

      {loading ? (
        <div className="text-mist">Loading...</div>
      ) : error ? (
        <div className="mb-4 p-4 bg-rust/10 border border-rust/20 rounded-lg text-rust text-sm">{error}</div>
      ) : savedSlides?.folders?.length ? (
        <div className="space-y-4">
          {savedSlides.folders.map((folder) => (
            <div key={folder.name} className="bg-white border border-cream rounded-xl p-4">
              <div className="flex items-center justify-between gap-3 mb-3">
                <div className="font-mono text-sm text-slate-700 truncate">{folder.name}</div>
                <div className="text-xs px-2 py-1 rounded-full border border-cream bg-paper text-slate-500">
                  {(folder.files || []).length} PPTs
                </div>
              </div>

              {(folder.files || []).length ? (
                <div className="space-y-2">
                  {folder.files.map((f) => (
                    <div key={f.filename} className="flex items-center justify-between gap-3">
                      <div className="text-sm text-slate-700 truncate pr-2">{f.filename}</div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={previewPpt}
                          className="px-3 py-1.5 text-sm border border-cream rounded-lg text-ink hover:bg-paper disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          Preview
                        </button>
                        <button
                          type="button"
                          disabled={downloading}
                          onClick={() => downloadPpt(folder.name, f.filename)}
                          className="px-3 py-1.5 text-sm border border-cream rounded-lg text-sage hover:bg-sage/10 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {downloading ? 'Downloading...' : 'Download'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-sm text-slate-500">No PPT found.</div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-white border border-cream rounded-xl p-8 text-center">
          <div className="text-slate-600 font-semibold mb-2">No saved PPT files yet.</div>
          <div className="text-mist text-sm">Go to Mockups stage and click “↓ Save PPT”.</div>
        </div>
      )}
    </div>
  );
}

