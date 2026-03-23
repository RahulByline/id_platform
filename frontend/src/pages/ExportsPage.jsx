import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import api, { getDownloadUrl } from '../api/client';

export default function ExportsPage() {
  const { id } = useParams();
  const [exports, setExports] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get(`/projects/${id}/exports`)
      .then(({ data }) => setExports(data || []))
      .catch(() => setExports([]))
      .finally(() => setLoading(false));
  }, [id]);

  const download = (exp) => {
    window.open(getDownloadUrl(`/projects/${id}/exports/download/${exp.id}`), '_blank');
  };

  if (loading) return <div className="p-12">Loading...</div>;

  return (
    <div>
      <div className="px-12 py-10 border-b border-cream bg-white">
        <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-sage flex items-center gap-2 mb-2">
          <span className="w-6 h-px bg-sage" />
          Exports
        </div>
        <h1 className="font-serif text-4xl text-ink mb-2">Generated Exports</h1>
        <p className="text-mist text-sm max-w-xl">Download your exported IDD, Storyboard, and Mockup documents.</p>
      </div>
      <div className="p-12">
        {exports.length === 0 ? (
          <p className="text-mist">No exports yet. Generate IDD or Storyboard and export from their pages.</p>
        ) : (
          <div className="space-y-3">
            {exports.map((exp) => (
              <div
                key={exp.id}
                className="flex items-center justify-between bg-white border border-cream rounded-xl p-4"
              >
                <div>
                  <span className="font-semibold text-ink">
                    {exp.exportType === 'mockups_docx' ? 'Mockup Screens (DOCX)' : exp.exportType === 'mockups_pptx' ? 'Mockup Screens (PPT)' : exp.exportType === 'storyboard_docx' ? 'Storyboard' : exp.exportType === 'idd_docx' ? 'IDD Document' : exp.exportType}
                  </span>
                  <span className="text-sm text-mist ml-2">v{exp.versionNo}</span>
                  {exp.creator && (
                    <span className="text-xs text-mist block mt-0.5">by {exp.creator.fullName}</span>
                  )}
                </div>
                <button
                  onClick={() => download(exp)}
                  className="px-4 py-2 border border-sage text-sage rounded-lg text-sm hover:bg-sage hover:text-white"
                >
                  Download
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
