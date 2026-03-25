import { useState, useEffect, useMemo, useRef } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import api, { getDownloadUrl } from '../api/client';
import MockupScreenView from '../components/MockupScreenView';

function getFilenameFromDisposition(disposition, fallbackName) {
  if (!disposition) return fallbackName;
  const starMatch = disposition.match(/filename\*=UTF-8''([^;]+)/i);
  if (starMatch?.[1]) {
    try {
      return decodeURIComponent(starMatch[1]);
    } catch {
      return starMatch[1];
    }
  }
  const normalMatch = disposition.match(/filename="?([^"]+)"?/i);
  return normalMatch?.[1] || fallbackName;
}

function triggerBrowserDownload(blob, filename) {
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = filename || 'download';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 5000);
}

function resolveDisplayTitle(apiProjectTitle, specs = []) {
  const raw = (apiProjectTitle || '').trim();
  const looksUntitled = !raw || /^untitled project$/i.test(raw);
  if (!looksUntitled) return raw;

  // Prefer the intro/title screen with screenNo ending in ".0" (e.g. 1.0, 2.0)
  const dotZero =
    specs?.find((s) => String(s?.screen?.screenNo || '').trim().endsWith('.0')) ||
    specs?.find((s) => String(s?.screenNo || '').trim().endsWith('.0')) ||
    null;

  const dotZeroTitle =
    (dotZero?.screen?.screenTitle || dotZero?.screenTitle || '').trim();
  if (dotZeroTitle) return dotZeroTitle;

  const fallbackTitle =
    specs?.find((s) => (s?.screen?.screenTitle || s?.screenTitle || '').trim())?.screen?.screenTitle ||
    specs?.find((s) => (s?.screenTitle || '').trim())?.screenTitle ||
    '';
  return (fallbackTitle || raw || 'Project').trim();
}

const PRIMARY_FONT_OPTIONS = [
  'Montserrat',
  'Open Sans',
  'Roboto',
  'Lato',
  'Poppins',
  'Inter',
  'Arial',
  'Helvetica',
  'Calibri',
  'Georgia',
  'Times New Roman',
  'Verdana',
  'Trebuchet MS',
  'Tahoma',
];

function toBrandingExportPayload(branding = {}) {
  return {
    logoPath: branding.logoPath,
    logoPlacement: branding.logoPlacement,
    primaryColor: branding.primaryColor,
    secondaryColor: branding.secondaryColor,
    accentColor: branding.accentColor,
    textColor: branding.textColor,
    headerColor: branding.headerColor,
    backgroundPreference: branding.backgroundPreference,
    primaryFont: branding.primaryFont,
    secondaryFont: branding.secondaryFont,
    headingFontSize: branding.headingFontSize,
    subheadingFontSize: branding.subheadingFontSize,
    bodyFontSize: branding.bodyFontSize,
    designPhilosophy: branding.designPhilosophy,
    imageryStyle: branding.imageryStyle,
    characterStyle: branding.characterStyle,
    brandGuidelinesPath: branding.brandGuidelinesPath,
  };
}

export default function Stage4Page() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const projectId = Number(id);
  const hasValidProjectId = Number.isInteger(projectId) && projectId > 0;
  const [branding, setBranding] = useState({});
  const [specs, setSpecs] = useState([]);
  const [projectTitle, setProjectTitle] = useState('');
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [openedSpec, setOpenedSpec] = useState(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewIndex, setPreviewIndex] = useState(0);
  const [downloadingFromPreview, setDownloadingFromPreview] = useState(false);
  const [pptEditMode, setPptEditMode] = useState(false);
  const [pptEditSaving, setPptEditSaving] = useState(false);
  const [pptEditError, setPptEditError] = useState('');
  const [pptEditForm, setPptEditForm] = useState({ screenTitle: '', ostText: '' });
  const [toast, setToast] = useState(null);
  const [completingProject, setCompletingProject] = useState(false);
  const [logoUploading, setLogoUploading] = useState(false);
  const [fontUploading, setFontUploading] = useState(false);
  const [logoPreviewUrl, setLogoPreviewUrl] = useState('');
  const [primaryFontPreviewUrl, setPrimaryFontPreviewUrl] = useState('');
  const [savingMockupState, setSavingMockupState] = useState(false);
  const [savedSlidesSaving, setSavedSlidesSaving] = useState(false);

  const [saveToFolderModalOpen, setSaveToFolderModalOpen] = useState(false);
  const [saveToFolderLoading, setSaveToFolderLoading] = useState(false);
  const [savedSlideFolderList, setSavedSlideFolderList] = useState([]);
  const [saveFolderCreateNew, setSaveFolderCreateNew] = useState(false);
  const [saveFolderNameInput, setSaveFolderNameInput] = useState('');

  const hasAutoOpenedPptPreviewRef = useRef(false);
  const autoOpenPptPreview = useMemo(() => {
    const params = new URLSearchParams(location.search || '');
    return params.get('pptPreview') === '1';
  }, [location.search]);

  useEffect(() => {
    if (!autoOpenPptPreview) return;
    if (!specs.length) return;
    if (hasAutoOpenedPptPreviewRef.current) return;
    if (previewOpen) return;
    hasAutoOpenedPptPreviewRef.current = true;
    setPreviewIndex(0);
    setPreviewOpen(true);
  }, [autoOpenPptPreview, specs.length, previewOpen]);

  useEffect(() => {
    // Reset auto-open behavior when switching projects.
    hasAutoOpenedPptPreviewRef.current = false;
    setPreviewOpen(false);
    setPreviewIndex(0);
  }, [projectId]);

  const showToast = (message, type = 'info', timeoutMs = 3200) => {
    const id = Date.now();
    setToast({ id, message, type });
    if (timeoutMs > 0) {
      setTimeout(() => {
        setToast((curr) => (curr?.id === id ? null : curr));
      }, timeoutMs);
    }
  };

  useEffect(() => {
    if (!hasValidProjectId) {
      setLoading(false);
      showToast('Invalid project selected. Please open a saved project.', 'error');
      navigate('/projects/new');
      return;
    }
    Promise.all([
      api.get(`/projects/${projectId}/branding`).then((r) => r.data || {}).catch(() => ({})),
      api.get(`/projects/${projectId}/mockup-specs`).then((r) => r.data || {}).catch(() => ({})),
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
        setProjectTitle(resolveDisplayTitle(data.projectTitle || '', s));
      })
      .finally(() => setLoading(false));
  }, [hasValidProjectId, navigate, projectId]);

  useEffect(() => {
    let active = true;
    let objectUrl = '';
    const loadLogoPreview = async () => {
      const apiLogoUrl = String(branding?.logoUrl || '').trim();
      if (!apiLogoUrl) {
        setLogoPreviewUrl('');
        return;
      }
      // Retry a few times because backend/dev server can briefly reconnect.
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          // api baseURL is '/api', so avoid accidental '/api/api/...' requests.
          const requestPath = apiLogoUrl.startsWith('/api/')
            ? apiLogoUrl.replace(/^\/api/, '')
            : apiLogoUrl;
          const resp = await api.get(requestPath, { responseType: 'blob' });
          objectUrl = URL.createObjectURL(resp.data);
          if (active) setLogoPreviewUrl(objectUrl);
          return;
        } catch {
          if (attempt < 2) {
            await new Promise((resolve) => setTimeout(resolve, 350));
          }
        }
      }
    };
    loadLogoPreview();
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [branding?.logoUrl]);

  useEffect(() => {
    let active = true;
    let objectUrl = '';
    const loadPrimaryFontPreview = async () => {
      const apiFontUrl = String(branding?.primaryFontUrl || '').trim();
      if (!apiFontUrl) {
        setPrimaryFontPreviewUrl('');
        return;
      }
      try {
        const requestPath = apiFontUrl.startsWith('/api/')
          ? apiFontUrl.replace(/^\/api/, '')
          : apiFontUrl;
        const resp = await api.get(requestPath, { responseType: 'blob' });
        objectUrl = URL.createObjectURL(resp.data);
        if (active) setPrimaryFontPreviewUrl(objectUrl);
      } catch {
        if (active) setPrimaryFontPreviewUrl('');
      }
    };
    loadPrimaryFontPreview();
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [branding?.primaryFontUrl]);

  const brandingForPreview = useMemo(
    () => ({
      ...branding,
      // Use authenticated blob URLs only; API URLs in <img>/<style> won't include auth headers.
      logoUrl: logoPreviewUrl || '',
      primaryFontUrl: primaryFontPreviewUrl || '',
    }),
    [branding, logoPreviewUrl, primaryFontPreviewUrl]
  );

  const saveBranding = async () => {
    try {
      await api.put(`/projects/${projectId}/branding`, branding);
      showToast('Branding saved.', 'success');
    } catch (err) {
      showToast(err.response?.data?.error || 'Save failed', 'error');
    }
  };

  const applyBrandingFromDesignGuidelines = async () => {
    try {
      const { data } = await api.post(`/projects/${projectId}/branding/apply-from-design-guidelines`);
      setBranding(data || {});
      showToast('Branding applied from Design Guidelines.', 'success');
    } catch (err) {
      showToast(err.response?.data?.error || 'Failed to apply from design guidelines', 'error');
    }
  };

  const uploadLogo = async (file) => {
    if (!file) return;
    setLogoUploading(true);
    try {
      const form = new FormData();
      form.append('logo', file);
      const { data } = await api.post(`/projects/${projectId}/branding/logo`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setBranding(data || {});
      showToast('Logo uploaded successfully.', 'success');
    } catch (err) {
      showToast(err.response?.data?.error || 'Logo upload failed', 'error');
    } finally {
      setLogoUploading(false);
    }
  };

  const uploadPrimaryFont = async (file) => {
    if (!file) return;
    setFontUploading(true);
    try {
      const form = new FormData();
      form.append('fontFile', file);
      const { data } = await api.post(`/projects/${projectId}/branding/font/primary`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setBranding(data || {});
      showToast('Primary font uploaded successfully.', 'success');
    } catch (err) {
      showToast(err.response?.data?.error || 'Primary font upload failed', 'error');
    } finally {
      setFontUploading(false);
    }
  };

  const generateMockups = async () => {
    const hasExisting = specs.length > 0;
    const regenerate = hasExisting
      ? window.confirm(
          'Mockup screens are already saved for this project. Do you want to regenerate and replace them?'
        )
      : false;
    if (hasExisting && !regenerate) {
      showToast('Using saved mockup screens for this project.', 'info');
      return;
    }
    setGenerating(true);
    try {
      const { data } = await api.post(
        `/projects/${projectId}/generate-mockup-specs`,
        { regenerate },
        { timeout: 300000 }
      );
      const list = data.specs || [];
      list.sort((a, b) => {
        const na = a.screen?.screenNo ?? 999;
        const nb = b.screen?.screenNo ?? 999;
        return na - nb;
      });
      setSpecs(list);
      setProjectTitle((prev) => resolveDisplayTitle(prev, list));
      if (list.length > 0) {
        if (data?.fromCache) {
          showToast(`Loaded saved mockup screens (${list.length} screens).`, 'success');
        } else if (regenerate) {
          showToast(`Mockup screens regenerated successfully (${list.length} screens).`, 'success');
        } else {
          showToast(`Mockup screens generated successfully (${list.length} screens).`, 'success');
        }
      } else {
        showToast('Mockup generation completed, but no screens were returned.', 'info');
      }
    } catch (err) {
      showToast(err.response?.data?.error || 'Generation failed', 'error');
    }
    setGenerating(false);
  };

  const saveMockupsPpt = async () => {
    if (specs.length === 0) {
      showToast('No mockup screens to download. Generate mockups first.', 'info');
      return;
    }
    setSaving(true);
    try {
      // Persist latest branding first, then pass explicit override to export
      // so downloaded PPT always matches current saved preview colors/layout.
      await api.put(`/projects/${projectId}/branding`, toBrandingExportPayload(branding));
      const { data } = await api.post(`/projects/${projectId}/export/mockups-pptx`, {
        brandingOverride: toBrandingExportPayload(branding),
      });
      if (data.exportId) {
        const downloadResp = await api.get(`/projects/${projectId}/exports/download/${data.exportId}`, {
          responseType: 'blob',
        });
        const filename = getFilenameFromDisposition(
          downloadResp.headers?.['content-disposition'],
          data.filename || `mockups_${projectId}.pptx`
        );
        triggerBrowserDownload(downloadResp.data, filename);
      }
      showToast(`Downloaded: ${data.filename || 'PPT file'}`, 'success');
    } catch (err) {
      showToast(err.response?.data?.error || 'PPT export failed', 'error');
    }
    setSaving(false);
  };

  const openSaveToFolderModal = async () => {
    if (specs.length === 0) {
      showToast('No mockup screens to save. Generate mockups first.', 'info');
      return;
    }
    setSaveToFolderModalOpen(true);
    setSaveToFolderLoading(true);
    setSaveFolderCreateNew(false);
    setSaveFolderNameInput(`Saved_${new Date().toISOString().slice(0, 10).replace(/-/g, '-')}_${new Date().toTimeString().slice(0, 8).replace(/:/g, '-')}`);
    try {
      const { data } = await api.get(`/projects/${projectId}/export/saved-slides`);
      setSavedSlideFolderList(Array.isArray(data?.folders) ? data.folders : []);
      if (data?.folders?.length) {
        // Default to the first existing folder (so dropdown and confirm stay consistent).
        setSaveFolderNameInput(String(data.folders[0]?.name || saveFolderNameInput));
      } else {
        setSaveFolderCreateNew(true);
      }
    } catch (err) {
      showToast(err.response?.data?.error || 'Failed to load Saved Slides folders', 'error');
      setSavedSlideFolderList([]);
      setSaveFolderCreateNew(true);
    } finally {
      setSaveToFolderLoading(false);
    }
  };

  const confirmSaveToFolder = async () => {
    setSavedSlidesSaving(true);
    try {
      const folderNameToSend = String(saveFolderNameInput || savedSlideFolderList?.[0]?.name || '').trim();

      await api.put(`/projects/${projectId}/branding`, toBrandingExportPayload(branding));

      const { data } = await api.post(`/projects/${projectId}/export/saved-slides/save-mockups-pptx`, {
        brandingOverride: toBrandingExportPayload(branding),
        folderName: saveFolderCreateNew ? folderNameToSend || undefined : folderNameToSend || undefined,
      });

      showToast(`Saved PPT: ${data?.folderName || 'Saved Slides'}`, 'success');
      setSaveToFolderModalOpen(false);
      navigate(`/projects/${projectId}/saved-slides`);
    } catch (err) {
      showToast(err.response?.data?.error || 'Failed to save PPT', 'error');
    } finally {
      setSavedSlidesSaving(false);
    }
  };

  const downloadPptFromPreview = async () => {
    if (!specs.length) return;
    setDownloadingFromPreview(true);
    try {
      await saveMockupsPpt();
    } finally {
      setDownloadingFromPreview(false);
    }
  };

  const openPptPreview = () => {
    if (!specs.length) return;
    setPreviewIndex(0);
    setPreviewOpen(true);
  };

  const closePptPreview = () => setPreviewOpen(false);

  const previewSpec = specs[previewIndex] || null;

  useEffect(() => {
    if (!previewOpen || !previewSpec?.screen) return;
    setPptEditMode(false);
    setPptEditError('');
    setPptEditForm({
      screenTitle: previewSpec.screen.screenTitle ?? '',
      ostText: previewSpec.screen.ostText ?? '',
    });
  }, [previewOpen, previewIndex, previewSpec?.screen?.id]);

  const renderScreen = pptEditMode
    ? {
        ...previewSpec?.screen,
        screenTitle: pptEditForm.screenTitle,
        ostText: pptEditForm.ostText,
      }
    : previewSpec?.screen;

  const savePptEdits = async () => {
    if (!previewSpec?.screen) return;
    const screenId = previewSpec.screen.id;
    setPptEditSaving(true);
    setPptEditError('');
    try {
      const payload = {
        screenTitle: String(pptEditForm.screenTitle ?? '').trim(),
        ostText: String(pptEditForm.ostText ?? '').trim(),
      };

      const { data: updatedScreen } = await api.put(`/storyboard/screens/${screenId}`, payload);

      setSpecs((prev) =>
        prev.map((item) => (item?.screen?.id === updatedScreen.id ? { ...item, screen: updatedScreen } : item))
      );

      setPptEditMode(false);
    } catch (err) {
      setPptEditError(err?.response?.data?.error || err?.response?.data?.errors?.[0] || err?.message || 'Save failed');
    } finally {
      setPptEditSaving(false);
    }
  };

  const markProjectComplete = async () => {
    if (completingProject) return;
    setCompletingProject(true);
    try {
      await api.put(`/projects/${projectId}`, {
        status: 'completed',
        currentStage: 'stage4',
      });
      navigate('/projects/new');
    } catch (err) {
      showToast(err?.response?.data?.error || 'Failed to mark project complete', 'error');
    } finally {
      setCompletingProject(false);
    }
  };

  const saveMockupScreensState = async () => {
    if (savingMockupState) return;
    if (!specs.length) {
      showToast('No mockup screens available to save yet.', 'info');
      return;
    }
    setSavingMockupState(true);
    try {
      await api.put(`/projects/${projectId}/branding`, branding);
      await api.put(`/projects/${projectId}`, {
        currentStage: 'stage4',
      });
      showToast('Mockup screens saved successfully.', 'success');
    } catch (err) {
      showToast(err?.response?.data?.error || 'Failed to save mockup screens', 'error');
    } finally {
      setSavingMockupState(false);
    }
  };

  const goPrevPreview = () => {
    setPreviewIndex((i) => (i <= 0 ? 0 : i - 1));
  };

  const goNextPreview = () => {
    setPreviewIndex((i) => (i >= specs.length - 1 ? specs.length - 1 : i + 1));
  };

  if (loading) return <div className="p-12">Loading...</div>;

  return (
    <div>
      {toast && (
        <div className="fixed top-5 right-5 z-[90] max-w-md w-[92vw] sm:w-auto">
          <div
            className={`rounded-xl border shadow-xl px-4 py-3 flex items-start gap-3 ${
              toast.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : toast.type === 'error'
                  ? 'bg-rose-50 border-rose-200 text-rose-900'
                  : 'bg-sky-50 border-sky-200 text-sky-900'
            }`}
          >
            <div className="pt-0.5">
              {toast.type === 'success' ? '✓' : toast.type === 'error' ? '⚠' : 'ℹ'}
            </div>
            <div className="text-sm leading-5">{toast.message}</div>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="ml-auto text-xs opacity-70 hover:opacity-100"
            >
              ✕
            </button>
          </div>
        </div>
      )}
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
              <div className="flex items-center gap-2">
                <select
                  value={branding.primaryFont || ''}
                  onChange={(e) => setBranding((b) => ({ ...b, primaryFont: e.target.value }))}
                  className="flex-1 px-3 py-2 border border-cream rounded-lg bg-white"
                  style={{ fontFamily: branding.primaryFont || undefined }}
                >
                  <option value="">Select a font</option>
                  {branding.primaryFont &&
                    !PRIMARY_FONT_OPTIONS.includes(branding.primaryFont) && (
                      <option value={branding.primaryFont} style={{ fontFamily: branding.primaryFont }}>
                        {branding.primaryFont}
                      </option>
                    )}
                  {PRIMARY_FONT_OPTIONS.map((fontName) => (
                    <option key={fontName} value={fontName} style={{ fontFamily: fontName }}>
                      {fontName}
                    </option>
                  ))}
                </select>
                <label className="px-3 py-2 border border-sage text-sage rounded-lg text-sm font-semibold hover:bg-sage/10 cursor-pointer">
                  {fontUploading ? 'Uploading...' : 'Upload Font'}
                  <input
                    type="file"
                    accept=".ttf,.otf,.woff,.woff2"
                    className="hidden"
                    disabled={fontUploading}
                    onChange={(e) => uploadPrimaryFont(e.target.files?.[0])}
                  />
                </label>
              </div>
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate mb-1">Logo Upload</label>
              <div className="flex items-center gap-2">
                <label className="px-3 py-2 border border-sage text-sage rounded-lg text-sm font-semibold hover:bg-sage/10 cursor-pointer">
                  {logoUploading ? 'Uploading...' : 'Upload Logo'}
                  <input
                    type="file"
                    accept=".png,.jpg,.jpeg,.webp,.gif,.svg"
                    className="hidden"
                    disabled={logoUploading}
                    onChange={(e) => uploadLogo(e.target.files?.[0])}
                  />
                </label>
                {(branding.logoUrl || branding.logoPath) ? (
                  <span className="text-xs text-mist truncate max-w-[220px]">
                    {String(branding.logoPath || '').split(/[\\/]/).pop() || 'Logo uploaded'}
                  </span>
                ) : (
                  <span className="text-xs text-mist">No logo uploaded</span>
                )}
              </div>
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
          <button
            type="button"
            onClick={applyBrandingFromDesignGuidelines}
            className="ml-3 px-5 py-2.5 border border-sage text-sage font-semibold rounded-lg hover:bg-sage/10"
          >
            Apply from Design Guidelines
          </button>
        </div>

        <div className="flex justify-between items-center mb-4">
          <h3 className="font-semibold text-ink">Mockup Screens</h3>
          <div className="flex gap-3">
            <button
              onClick={saveMockupsPpt}
              disabled={saving || specs.length === 0}
              className="px-4 py-2 bg-sage text-white rounded-lg text-sm font-semibold hover:bg-sage/90 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {saving ? 'Saving...' : '↓ Download as PPT'}
            </button>
            <button
              onClick={openSaveToFolderModal}
              disabled={savedSlidesSaving || specs.length === 0}
              className="px-4 py-2 border border-sage text-sage rounded-lg text-sm font-semibold hover:bg-sage/10 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {savedSlidesSaving ? 'Saving...' : '↓ Save PPT'}
            </button>
            <button
              onClick={openPptPreview}
              disabled={specs.length === 0}
              className="px-4 py-2 border border-cream rounded-lg text-slate text-sm hover:bg-paper disabled:opacity-50 disabled:cursor-not-allowed"
            >
              PPT Preview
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
        <div className="grid grid-cols-1 xl:grid-cols-[290px_1fr] gap-5 items-start">
          <div className="flex flex-col gap-5">
            <aside className="bg-white border border-cream rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-cream bg-paper">
                <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-mist">Screens</div>
              </div>
              <div className="h-[calc(100vh-250px)] overflow-y-auto">
                {specs.map((s) => (
                  <button
                    key={`screen-nav-${s.id}`}
                    type="button"
                    onClick={() => setOpenedSpec(s)}
                    className="w-full text-left px-4 py-3 border-b border-cream/80 hover:bg-sage/5 transition"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] text-mist">{s.screen?.screenNo || '—'}</span>
                      <span className="w-2 h-2 rounded-full bg-slate-400 shrink-0" />
                    </div>
                    <div className="mt-1 text-sm font-semibold text-ink leading-5 truncate">
                      {s.screenTitle || s.screen?.screenTitle || s.screenType || 'Screen'}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 truncate">
                      {s.screen?.screenType || 'Content'}
                      {s.screen?.module?.moduleNo != null ? ` · Module ${s.screen.module.moduleNo}` : ''}
                      {' · '}
                      {s.screen?.estimatedTimeSeconds || 120}s
                    </div>
                  </button>
                ))}
              </div>
            </aside>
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
                    <MockupScreenView screen={s.screen} branding={brandingForPreview} compact />
                  ) : (
                    <div className="w-full h-full rounded-lg flex items-center justify-center bg-ink/5">
                      <div className="text-mist text-xs">No content</div>
                    </div>
                  )}
                </div>
                <div className="p-3 border-t border-cream">
                  <div className="font-semibold text-ink text-sm truncate">{s.screenTitle || s.screenType || 'Screen'}</div>
                  <div className="font-mono text-[10px] text-mist mt-0.5">
                    {s.screen?.screenNo || s.status}
                    {s.screen?.module?.moduleNo != null ? ` · Module ${s.screen.module.moduleNo}` : ''}
                  </div>
                </div>
              </div>
            ))}
          </div>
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
                <div className="flex items-center gap-2 shrink-0">
                  <span className="px-2.5 py-1 rounded-full border border-cream bg-paper text-[10px] font-mono uppercase tracking-wide text-mist">
                    Screen {openedSpec.screen?.screenNo || '—'}
                  </span>
                  {openedSpec.screen?.module?.moduleNo != null && (
                    <span className="px-2.5 py-1 rounded-full border border-cream bg-paper text-[10px] font-mono uppercase tracking-wide text-mist">
                      Module {openedSpec.screen.module.moduleNo}
                    </span>
                  )}
                  <button
                    onClick={() => setOpenedSpec(null)}
                    className="w-8 h-8 rounded-full bg-cream hover:bg-mist flex items-center justify-center text-ink font-bold"
                  >
                    ×
                  </button>
                </div>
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
                    branding={brandingForPreview}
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

        {saveToFolderModalOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/70"
            onClick={() => setSaveToFolderModalOpen(false)}
          >
            <div
              className="bg-white rounded-2xl shadow-2xl w-[97vw] max-w-[720px] max-h-[90vh] overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-5 py-3 border-b border-cream">
                <div className="font-semibold text-ink">Save PPT</div>
                <button
                  onClick={() => setSaveToFolderModalOpen(false)}
                  className="w-8 h-8 rounded-full bg-cream hover:bg-mist flex items-center justify-center text-ink font-bold"
                  type="button"
                >
                  ×
                </button>
              </div>

              <div className="p-5 overflow-y-auto">
                <div className="mb-4 text-sm text-mist">
                  Choose the folder where the PPT should be saved.
                </div>

                {saveToFolderLoading ? (
                  <div className="text-sm text-slate-600">Loading folders...</div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={saveFolderCreateNew}
                        onChange={(e) => setSaveFolderCreateNew(e.target.checked)}
                        className="mt-1"
                      />
                      <div>
                        <div className="font-semibold text-ink">Create a new folder</div>
                        <div className="text-xs text-mist mt-1">A new “Saved_*” folder will be created.</div>
                      </div>
                    </div>

                    {!saveFolderCreateNew && savedSlideFolderList?.length ? (
                      <div>
                        <label className="block text-xs font-mono uppercase text-mist mb-1">Select folder</label>
                        <select
                          value={saveFolderNameInput || savedSlideFolderList?.[0]?.name || ''}
                          onChange={(e) => {
                            // Set createNew=false and store chosen folder as input for confirm.
                            setSaveFolderCreateNew(false);
                            setSaveFolderNameInput(e.target.value);
                          }}
                          className="w-full px-3 py-2 border border-cream rounded-lg bg-paper"
                        >
                          {savedSlideFolderList.map((f) => (
                            <option key={f.name} value={f.name}>
                              {f.name} ({(f.files || []).length} PPTs)
                            </option>
                          ))}
                        </select>
                        <div className="text-xs text-mist mt-1">You can change to “Create new folder” anytime.</div>
                      </div>
                    ) : (
                      <div>
                        <label className="block text-xs font-mono uppercase text-mist mb-1">Folder name</label>
                        <input
                          value={saveFolderNameInput}
                          onChange={(e) => setSaveFolderNameInput(e.target.value)}
                          className="w-full px-3 py-2 border border-cream rounded-lg bg-paper font-mono"
                          placeholder="Saved_YYYY-MM-DD_HH-MM-SS"
                        />
                        <div className="text-xs text-mist mt-1">Only letters/numbers/space/_/-/. are allowed.</div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="px-5 py-4 border-t border-cream bg-white flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setSaveToFolderModalOpen(false)}
                  disabled={savedSlidesSaving}
                  className="px-4 py-2 border border-cream rounded-lg text-slate hover:bg-paper disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirmSaveToFolder}
                  disabled={savedSlidesSaving || specs.length === 0 || saveToFolderLoading}
                  className="px-4 py-2 bg-sage text-white rounded-lg font-semibold hover:bg-sage/90 disabled:opacity-50"
                >
                  {savedSlidesSaving ? 'Saving...' : 'Save into Folder'}
                </button>
              </div>
            </div>
          </div>
        )}

        {previewOpen && previewSpec && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/70"
            onClick={closePptPreview}
          >
            <div
              className="bg-white rounded-2xl shadow-2xl w-[97vw] max-w-[1400px] max-h-[96vh] overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-5 py-3 border-b border-cream">
                <div className="font-semibold text-ink">
                  PPT Preview - Slide {previewIndex + 1}/{specs.length} (Screen {previewSpec.screen?.screenNo || '—'}
                  {previewSpec.screen?.module?.moduleNo != null ? ` · Module ${previewSpec.screen.module.moduleNo}` : ''})
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={downloadPptFromPreview}
                    disabled={downloadingFromPreview || saving || specs.length === 0}
                    className="px-3 py-1.5 bg-sage text-white rounded-md text-xs font-semibold hover:bg-sage/90 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {downloadingFromPreview || saving
                      ? `Downloading PPT (${specs.length} slides)...`
                      : `Download PPT (${specs.length} slides)`}
                  </button>
                  <button
                    onClick={closePptPreview}
                    className="w-8 h-8 rounded-full bg-cream hover:bg-mist flex items-center justify-center text-ink font-bold"
                  >
                    ×
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (pptEditSaving) return;
                      if (pptEditMode) setPptEditMode(false);
                      else setPptEditMode(true);
                      setPptEditError('');
                    }}
                    disabled={pptEditSaving}
                    className="px-3 py-1.5 text-xs border border-cream rounded-md hover:bg-paper disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {pptEditMode ? 'Cancel Edit' : 'Edit'}
                  </button>
                </div>
              </div>

              <div className="p-4 overflow-y-auto max-h-[calc(96vh-118px)] bg-paper">
                {pptEditMode && previewSpec?.screen && (
                  <div className="mb-4 bg-white border border-cream rounded-xl p-3">
                    <div className="font-mono text-[10px] uppercase tracking-wide text-mist mb-2">
                      Edit Slide Text
                    </div>
                    <div className="grid grid-cols-1 gap-3">
                      <div>
                        <label className="block text-xs font-mono uppercase text-mist mb-1">Screen Title</label>
                        <input
                          value={pptEditForm.screenTitle}
                          onChange={(e) => setPptEditForm((p) => ({ ...p, screenTitle: e.target.value }))}
                          className="w-full border border-cream rounded-md px-3 py-2 text-sm bg-paper"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-mono uppercase text-mist mb-1">On-Screen Text</label>
                        <textarea
                          value={pptEditForm.ostText}
                          onChange={(e) => setPptEditForm((p) => ({ ...p, ostText: e.target.value }))}
                          className="w-full border border-cream rounded-md px-3 py-2 text-sm bg-paper min-h-[140px]"
                        />
                      </div>
                    </div>

                    {pptEditError && <div className="mt-2 text-xs text-rust">{pptEditError}</div>}

                    <div className="mt-3 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={savePptEdits}
                        disabled={pptEditSaving}
                        className="px-3 py-1.5 text-xs bg-sage text-white rounded-md disabled:opacity-50 disabled:cursor-not-allowed hover:bg-sage/90"
                      >
                        {pptEditSaving ? 'Saving...' : 'Save Changes'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPptEditMode(false);
                          setPptEditError('');
                        }}
                        disabled={pptEditSaving}
                        className="px-3 py-1.5 text-xs border border-cream rounded-md hover:bg-paper disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
                {previewSpec.screen ? (
                  <MockupScreenView
                    screen={renderScreen}
                    spec={(() => {
                      try {
                        const j = previewSpec.specJson;
                        return j ? (typeof j === 'string' ? JSON.parse(j) : j) : null;
                      } catch {
                        return null;
                      }
                    })()}
                    projectTitle={projectTitle}
                    branding={brandingForPreview}
                    expanded
                    slideFormat
                  />
                ) : (
                  <div className="text-mist py-10 text-center">No screen content available</div>
                )}
              </div>

              <div className="px-5 py-3 border-t border-cream bg-white flex items-center justify-between">
                <button
                  onClick={goPrevPreview}
                  disabled={previewIndex === 0}
                  className="px-4 py-2 border border-cream rounded-lg text-sm hover:bg-paper disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  ← Previous
                </button>
                <div className="text-xs font-mono text-mist">
                  {previewSpec.screenTitle || previewSpec.screen?.screenTitle || 'Screen'}
                </div>
                <button
                  onClick={goNextPreview}
                  disabled={previewIndex >= specs.length - 1}
                  className="px-4 py-2 border border-cream rounded-lg text-sm hover:bg-paper disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Next →
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
      <div className="px-12 py-5 bg-white border-t border-cream flex gap-3">
        <button onClick={() => navigate(`/projects/${projectId}/stage3`)} className="px-5 py-2.5 border border-cream rounded-lg font-semibold hover:border-ink">
          Back
        </button>
        <button
          onClick={saveMockupScreensState}
          disabled={savingMockupState || specs.length === 0}
          className="px-5 py-2.5 bg-ink text-white font-semibold rounded-lg hover:bg-ink/90 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {savingMockupState ? 'Saving...' : 'Save Mockup Screens'}
        </button>
        <button
          onClick={markProjectComplete}
          disabled={completingProject}
          className="px-5 py-2.5 bg-sage text-white font-semibold rounded-lg hover:bg-sage/90 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {completingProject ? 'Saving...' : 'Mark Project Complete'}
        </button>
      </div>
    </div>
  );
}
