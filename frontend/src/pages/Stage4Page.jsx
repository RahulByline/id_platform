import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api, { getDownloadUrl } from '../api/client';
import MockupScreenView from '../components/MockupScreenView';

export default function Stage4Page() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [branding, setBranding] = useState({});
  const [specs, setSpecs] = useState([]);
  const [projectTitle, setProjectTitle] = useState('');
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [openedSpec, setOpenedSpec] = useState(null);

  useEffect(() => {
    Promise.all([
      api.get(`/projects/${id}/branding`).then((r) => r.data || {}).catch(() => ({})),
      api.get(`/projects/${id}/mockup-specs`).then((r) => r.data || {}).catch(() => ({})),
    ])
      .then(([b, data]) => {
        setBranding(b);
        const list = Array.isArray(data.specs) ? data.specs : [];
        const fallback = Array.isArray(data) ? data : [];
        const s = list.length ? list : fallback;
        s.sort((a, b) => {
          const na = a.screen?.screenNo ?? 999;
          const nb = b.screen?.screenNo ?? 999;
          return na - nb;
        });
        setSpecs(s);
        setProjectTitle(data.projectTitle || '');
      })
      .finally(() => setLoading(false));
  }, [id]);

  const saveBranding = async () => {
    try {
      await api.put(`/projects/${id}/branding`, branding);
    } catch (err) {
      alert(err.response?.data?.error || 'Save failed');
    }
  };

  const generateMockups = async () => {
    setGenerating(true);
    try {
      const { data } = await api.post(`/projects/${id}/generate-mockup-specs`, {}, { timeout: 300000 });
      const list = data.specs || [];
      list.sort((a, b) => {
        const na = a.screen?.screenNo ?? 999;
        const nb = b.screen?.screenNo ?? 999;
        return na - nb;
      });
      setSpecs(list);
    } catch (err) {
      alert(err.response?.data?.error || 'Generation failed');
    }
    setGenerating(false);
  };

  const saveMockups = async () => {
    if (specs.length === 0) {
      alert('No mockup screens to save. Generate mockups first.');
      return;
    }
    setSaving(true);
    try {
      const { data } = await api.post(`/projects/${id}/export/mockups-docx`);
      if (data.exportId) {
        window.open(getDownloadUrl(`/projects/${id}/exports/download/${data.exportId}`), '_blank');
      }
      alert(`Saved: ${data.filename}`);
    } catch (err) {
      alert(err.response?.data?.error || 'Save failed');
    }
    setSaving(false);
  };

  const saveMockupsPpt = async () => {
    if (specs.length === 0) {
      alert('No mockup screens to download. Generate mockups first.');
      return;
    }
    setSaving(true);
    try {
      const { data } = await api.post(`/projects/${id}/export/mockups-pptx`);
      if (data.exportId) {
        window.open(getDownloadUrl(`/projects/${id}/exports/download/${data.exportId}`), '_blank');
      }
      alert(`Downloaded: ${data.filename}`);
    } catch (err) {
      alert(err.response?.data?.error || 'PPT export failed');
    }
    setSaving(false);
  };

  if (loading) return <div className="p-12">Loading...</div>;

  return (
    <div>
      <div className="px-12 py-10 border-b border-cream bg-white">
        <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-sage flex items-center gap-2 mb-2">
          <span className="w-6 h-px bg-sage" />
          Stage 4
        </div>
        <h1 className="font-serif text-4xl text-ink mb-2">
          Visual <span className="italic text-sage">Mockups</span>
        </h1>
        <p className="text-mist text-sm max-w-xl">
          Brand configuration and visual mockup specs. Architecture ready for future image generation integration.
        </p>
      </div>
      <div className="p-12">
        <div className="bg-white border border-cream rounded-2xl p-8 mb-8">
          <h3 className="font-serif text-xl mb-6 flex items-center gap-2">
            🎨 Brand Configuration
            <span className="bg-sage text-white font-mono text-[9px] uppercase px-2 py-0.5 rounded-full">
              Placeholder
            </span>
          </h3>
          <div className="grid grid-cols-2 gap-6 mb-6">
            <div>
              <label className="block text-sm font-semibold text-slate mb-1">Primary Color</label>
              <div className="flex gap-2 items-center">
                <input
                  type="color"
                  value={branding.primaryColor || '#3C1053'}
                  onChange={(e) => setBranding((b) => ({ ...b, primaryColor: e.target.value }))}
                  className="w-12 h-12 rounded-lg border-2 border-cream cursor-pointer"
                />
                <input
                  type="text"
                  value={branding.primaryColor || ''}
                  onChange={(e) => setBranding((b) => ({ ...b, primaryColor: e.target.value }))}
                  className="flex-1 px-3 py-2 border border-cream rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate mb-1">Secondary Color</label>
              <div className="flex gap-2 items-center">
                <input
                  type="color"
                  value={branding.secondaryColor || '#44A5B8'}
                  onChange={(e) => setBranding((b) => ({ ...b, secondaryColor: e.target.value }))}
                  className="w-12 h-12 rounded-lg border-2 border-cream cursor-pointer"
                />
                <input
                  type="text"
                  value={branding.secondaryColor || ''}
                  onChange={(e) => setBranding((b) => ({ ...b, secondaryColor: e.target.value }))}
                  className="flex-1 px-3 py-2 border border-cream rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate mb-1">Accent Color</label>
              <div className="flex gap-2 items-center">
                <input
                  type="color"
                  value={branding.accentColor || '#F5A623'}
                  onChange={(e) => setBranding((b) => ({ ...b, accentColor: e.target.value }))}
                  className="w-12 h-12 rounded-lg border-2 border-cream cursor-pointer"
                />
                <input
                  type="text"
                  value={branding.accentColor || ''}
                  onChange={(e) => setBranding((b) => ({ ...b, accentColor: e.target.value }))}
                  placeholder="#F5A623"
                  className="flex-1 px-3 py-2 border border-cream rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate mb-1">Primary Font</label>
              <input
                type="text"
                value={branding.primaryFont || ''}
                onChange={(e) => setBranding((b) => ({ ...b, primaryFont: e.target.value }))}
                placeholder="e.g. Montserrat"
                className="w-full px-3 py-2 border border-cream rounded-lg"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate mb-1">Logo Path</label>
              <input
                type="text"
                value={branding.logoPath || ''}
                onChange={(e) => setBranding((b) => ({ ...b, logoPath: e.target.value }))}
                placeholder="e.g. /assets/logo.png"
                className="w-full px-3 py-2 border border-cream rounded-lg"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate mb-1">Logo Placement</label>
              <select
                value={branding.logoPlacement || 'top-left'}
                onChange={(e) => setBranding((b) => ({ ...b, logoPlacement: e.target.value }))}
                className="w-full px-3 py-2 border border-cream rounded-lg bg-white"
              >
                <option value="top-left">Top Left</option>
                <option value="top-center">Top Center</option>
                <option value="top-right">Top Right</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate mb-1">Text Color</label>
              <div className="flex gap-2 items-center">
                <input
                  type="color"
                  value={branding.textColor || '#1F2937'}
                  onChange={(e) => setBranding((b) => ({ ...b, textColor: e.target.value }))}
                  className="w-12 h-12 rounded-lg border-2 border-cream cursor-pointer"
                />
                <input
                  type="text"
                  value={branding.textColor || ''}
                  onChange={(e) => setBranding((b) => ({ ...b, textColor: e.target.value }))}
                  placeholder="#1F2937"
                  className="flex-1 px-3 py-2 border border-cream rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate mb-1">Header Color</label>
              <div className="flex gap-2 items-center">
                <input
                  type="color"
                  value={branding.headerColor || '#111827'}
                  onChange={(e) => setBranding((b) => ({ ...b, headerColor: e.target.value }))}
                  className="w-12 h-12 rounded-lg border-2 border-cream cursor-pointer"
                />
                <input
                  type="text"
                  value={branding.headerColor || ''}
                  onChange={(e) => setBranding((b) => ({ ...b, headerColor: e.target.value }))}
                  placeholder="#111827"
                  className="flex-1 px-3 py-2 border border-cream rounded-lg"
                />
              </div>
            </div>
          </div>
          <button
            onClick={saveBranding}
            className="px-5 py-2.5 bg-sage text-white font-semibold rounded-lg hover:bg-sage/90"
          >
            Save Branding
          </button>
        </div>

        <div className="flex justify-between items-center mb-4">
          <h3 className="font-semibold text-ink">Mockup Screens</h3>
          <div className="flex gap-3">
            <button
              onClick={saveMockups}
              disabled={saving || specs.length === 0}
              className="px-4 py-2 bg-sage text-white rounded-lg text-sm font-semibold hover:bg-sage/90 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {saving ? 'Saving...' : '↓ Save as DOCX'}
            </button>
            <button
              onClick={saveMockupsPpt}
              disabled={saving || specs.length === 0}
              className="px-4 py-2 bg-sage text-white rounded-lg text-sm font-semibold hover:bg-sage/90 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {saving ? 'Saving...' : '↓ Download as PPT'}
            </button>
            <button
              onClick={generateMockups}
              disabled={generating}
              className="px-4 py-2 border border-sage rounded-lg text-sage text-sm hover:bg-sage hover:text-white disabled:opacity-50"
            >
              {generating ? 'Generating...' : '✦ Generate Mockup Screens'}
            </button>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5">
          {specs.map((s) => (
            <div
              key={s.id}
              onClick={() => setOpenedSpec(s)}
              className="border border-cream rounded-xl overflow-hidden bg-white cursor-pointer hover:shadow-lg hover:border-sage/50 transition-all"
            >
              <div className="h-40 flex items-center justify-center p-2 bg-cream/30">
                {s.screen ? (
                  <MockupScreenView screen={s.screen} branding={branding} compact />
                ) : (
                  <div className="w-full h-full rounded-lg flex items-center justify-center bg-ink/5">
                    <div className="text-mist text-xs">No content</div>
                  </div>
                )}
              </div>
              <div className="p-3 border-t border-cream">
                <div className="font-semibold text-ink text-sm truncate">{s.screenTitle || s.screenType || 'Screen'}</div>
                <div className="font-mono text-[10px] text-mist mt-0.5">{s.screen?.screenNo || s.status}</div>
              </div>
            </div>
          ))}
        </div>
        {specs.length === 0 && (
          <div className="text-center py-12 rounded-xl border-2 border-dashed border-cream">
            <p className="text-mist mb-2">No mockup screens yet.</p>
            <p className="text-sm text-slate mb-4">Generate mockups from your storyboard content. Ensure you have completed Stage 3 first.</p>
            <button
              onClick={generateMockups}
              disabled={generating}
              className="px-5 py-2.5 bg-sage text-white font-semibold rounded-lg hover:bg-sage/90 disabled:opacity-50"
            >
              {generating ? 'Generating...' : 'Generate Mockup Screens'}
            </button>
          </div>
        )}

        {openedSpec && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/60"
            onClick={() => setOpenedSpec(null)}
          >
            <div
              className="bg-white rounded-2xl shadow-2xl w-[95vw] max-w-[1200px] max-h-[95vh] overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex justify-between items-center px-6 py-3 border-b border-cream">
                <h3 className="font-semibold text-ink truncate pr-4">{openedSpec.screenTitle || openedSpec.screenType}</h3>
                <button
                  onClick={() => setOpenedSpec(null)}
                  className="w-8 h-8 rounded-full bg-cream hover:bg-mist flex items-center justify-center text-ink font-bold shrink-0"
                >
                  ×
                </button>
              </div>
              <div className="p-4 overflow-y-auto max-h-[calc(95vh-56px)] space-y-4">
                {/* Branding colors used in this mockup - compact inline */}
                <div className="rounded-lg border border-cream px-4 py-2 bg-cream/20 flex flex-wrap items-center gap-4">
                  <h4 className="text-[10px] font-mono uppercase tracking-wider text-slate/80 shrink-0">Brand Colors</h4>
                  <div className="flex flex-wrap gap-3 items-center">
                    <div className="flex items-center gap-1.5">
                      <div
                        className="w-7 h-7 rounded border border-white shadow-sm shrink-0"
                        style={{ background: branding.primaryColor || '#3C1053' }}
                      />
                      <div>
                        <div className="text-[9px] font-mono text-mist">Primary</div>
                        <div className="text-xs font-medium text-ink">{branding.primaryColor || '#3C1053'}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div
                        className="w-7 h-7 rounded border border-white shadow-sm shrink-0"
                        style={{ background: branding.secondaryColor || '#44A5B8' }}
                      />
                      <div>
                        <div className="text-[9px] font-mono text-mist">Secondary</div>
                        <div className="text-xs font-medium text-ink">{branding.secondaryColor || '#44A5B8'}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div
                        className="w-7 h-7 rounded border border-white shadow-sm shrink-0"
                        style={{ background: branding.accentColor || '#F5A623' }}
                      />
                      <div>
                        <div className="text-[9px] font-mono text-mist">Accent</div>
                        <div className="text-xs font-medium text-ink">{branding.accentColor || '#F5A623'}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div
                        className="w-7 h-7 rounded border border-cream shadow-sm shrink-0"
                        style={{ background: branding.textColor || '#1F2937' }}
                      />
                      <div>
                        <div className="text-[9px] font-mono text-mist">Text</div>
                        <div className="text-xs font-medium text-ink">{branding.textColor || '#1F2937'}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div
                        className="w-7 h-7 rounded border border-cream shadow-sm shrink-0"
                        style={{ background: branding.headerColor || '#111827' }}
                      />
                      <div>
                        <div className="text-[9px] font-mono text-mist">Header</div>
                        <div className="text-xs font-medium text-ink">{branding.headerColor || '#111827'}</div>
                      </div>
                    </div>
                    {(branding.primaryFont || '').trim() && (
                      <div className="flex items-center gap-1.5">
                        <div className="w-7 h-7 rounded border border-cream bg-white flex items-center justify-center text-[10px] font-mono text-slate shrink-0">
                          Aa
                        </div>
                        <div>
                          <div className="text-[9px] font-mono text-mist">Font</div>
                          <div className="text-xs font-medium text-ink">{branding.primaryFont}</div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
                {openedSpec.screen ? (
                  <MockupScreenView
                    screen={openedSpec.screen}
                    spec={(() => {
                      try {
                        const j = openedSpec.specJson;
                        return j ? (typeof j === 'string' ? JSON.parse(j) : j) : null;
                      } catch { return null; }
                    })()}
                    projectTitle={projectTitle}
                    branding={branding}
                    expanded
                    slideFormat
                  />
                ) : (
                  <div className="text-mist py-8 text-center">No screen content available</div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
      <div className="px-12 py-5 bg-white border-t border-cream flex gap-3">
        <button onClick={() => navigate(`/projects/${id}/stage3`)} className="px-5 py-2.5 border border-cream rounded-lg font-semibold hover:border-ink">
          ↩ Back
        </button>
        <button className="px-5 py-2.5 bg-sage text-white font-semibold rounded-lg hover:bg-sage/90">
          ✓ Mark Project Complete
        </button>
      </div>
    </div>
  );
}
