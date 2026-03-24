import GraphsOrTablesRenderer from './GraphsOrTablesRenderer';

function stripHtml(str) {
  if (!str || typeof str !== 'string') return str ?? '';
  return str
    .replace(/<\/(h[1-6]|p|div|li|ul|ol|tr)/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .trim();
}

function parseImagePlacement(mediaPlaceholdersJson) {
  try {
    const parsed = mediaPlaceholdersJson ? JSON.parse(mediaPlaceholdersJson) : null;
    const img = parsed?.image;
    if (img && typeof img === 'object') {
      return {
        size: img.size || '800×450px',
        alignment: img.alignment || 'center',
      };
    }
  } catch {}
  return { size: '800×450px', alignment: 'center' };
}

function getLogoAlignment(branding) {
  const p = (branding.logoPlacement || 'top-left').toLowerCase();
  if (p.includes('center')) return 'center';
  if (p.includes('right')) return 'right';
  return 'left';
}

function resolveLogoSrc(branding = {}) {
  const url = String(branding.logoUrl || '').trim();
  if (url) return url;
  const p = String(branding.logoPath || '').trim();
  if (!p) return '';
  if (/^https?:\/\//i.test(p) || p.startsWith('/')) return p;
  return '';
}

export default function MockupScreenView({ screen, spec = null, projectTitle = '', branding = {}, compact = false, expanded = false, slideFormat = false }) {
  // All colors from Brand Configuration - no hardcoded values
  const primary = branding.primaryColor || '#3C1053';
  const secondary = branding.secondaryColor || '#44A5B8';
  const accent = branding.accentColor || '#F5A623';
  const textColor = branding.textColor || '#1F2937';
  const headerColor = branding.headerColor || '#111827';
  const uploadedFontUrl = String(branding.primaryFontUrl || '').trim();
  const uploadedFontFamily = uploadedFontUrl ? 'ProjectUploadedPrimaryFont' : '';
  const fontFamily = uploadedFontUrl
    ? `'${uploadedFontFamily}', ${branding.primaryFont || 'system-ui, sans-serif'}`
    : branding.primaryFont || 'system-ui, sans-serif';
  const logoAlign = getLogoAlignment(branding);
  const logoSrc = resolveLogoSrc(branding);

  const ost = stripHtml(screen?.ostText ?? '');
  const ostLines = ost.split('\n').filter(Boolean);
  let graphsData = null;
  try {
    graphsData = screen?.graphsOrTablesPrompt ? JSON.parse(screen.graphsOrTablesPrompt) : null;
  } catch {
    graphsData = null;
  }
  const hasGraphs = graphsData && graphsData.type;
  const hasImage = !!screen?.imageGenerationPrompt?.trim();
  const imagePlacement = parseImagePlacement(screen?.mediaPlaceholdersJson);

  const sectionBorder = `1px solid ${secondary}40`;
  const sectionBg = `${primary}04`;

  if (compact) {
    const compactLogoAlign =
      logoAlign === 'center' ? 'justify-center' : logoAlign === 'right' ? 'justify-end' : 'justify-start';
    return (
      <div
        className="w-full h-full rounded-lg overflow-hidden flex flex-col"
        style={{ background: 'white', fontFamily }}
      >
        {/* PPT-style header bar */}
        <div className="flex shrink-0 h-7">
          <div className="flex-1 flex items-center px-2 min-w-0" style={{ background: accent }}>
            <span className="font-bold text-[10px] truncate" style={{ color: headerColor }}>{screen?.screenTitle}</span>
          </div>
          <div className="w-10 shrink-0 flex items-center justify-center gap-0.5" style={{ background: primary, color: 'white' }}>
            <span className="text-[8px]" style={{ opacity: 0.9 }}>🔊</span>
            <span className="text-[8px]" style={{ opacity: 0.9 }}>CC</span>
            <span className="text-[8px]" style={{ opacity: 0.9 }}>🏠</span>
          </div>
        </div>
        <div className="flex-1 flex items-center justify-center p-2 bg-white">
          <div className="w-full space-y-1">
            {logoSrc && (
              <div className={`w-full flex ${compactLogoAlign} mb-1`}>
                <img src={logoSrc} alt="Logo" className="h-4 max-w-[72px] object-contain" />
              </div>
            )}
            {ostLines.slice(0, 3).map((line, i) => (
              <div key={i} className="h-1 rounded" style={{ width: `${100 - i * 15}%`, background: `${secondary}30` }} />
            ))}
          </div>
        </div>
        <div className="h-1 shrink-0 flex">
          <div className="flex-1" style={{ background: primary }} />
          <div className="flex-1" style={{ background: secondary }} />
        </div>
      </div>
    );
  }

  const logoPlacementClass = logoAlign === 'left' ? 'justify-start' : logoAlign === 'right' ? 'justify-end' : 'justify-center';
  const titleLogoXClass = logoAlign === 'left' ? 'left-4' : logoAlign === 'right' ? 'right-4' : 'left-1/2 -translate-x-1/2';
  const useSlideLayout = expanded && slideFormat;
  const st = (screen?.screenType || '').toLowerCase();
  const isTitleSlide = st.includes('intro') || st.includes('title');
  const isFunFactSlide = st.includes('fun fact') || st.includes('fun_fact') || st === 'funfact';
  const isRecapSlide = st.includes('recap') || st.includes('summary');
  const layout = spec?.layout || (isTitleSlide ? 'title' : 'content');
  const moduleTitle = screen?.module?.title || projectTitle || 'Course Title';
  const moduleNo = screen?.module?.moduleNo ?? null;
  const headerTitle = projectTitle || moduleTitle || 'Course Title';

  // Subtle dot pattern background - distinct from grid/checkboxes, uses brand colors
  const contentBgStyle = {
    backgroundImage: `radial-gradient(circle, ${primary}18 1px, transparent 1px)`,
    backgroundSize: '20px 20px',
    backgroundColor: 'white',
  };

  const bulletStyle = spec?.bulletStyle || 'default';
  const bulletChar = bulletStyle === 'checkmark' ? '✓' : bulletStyle === 'diamond' ? '◆' : '•';

  // PPT-style content slide: two columns, text left, image right
  const slideContentArea = (
    <div className="h-full min-w-0 min-h-0 flex flex-col overflow-hidden">
      <div
        className={`rounded-xl h-full min-h-0 flex flex-col ${
          useSlideLayout ? 'bg-white p-4 overflow-y-auto border border-cream/80' : 'p-5'
        }`}
        style={!useSlideLayout ? { border: sectionBorder, background: 'rgba(255,255,255,0.97)' } : {}}
      >
        {ostLines.length > 0 ? (
          <div className={`flex-1 min-h-0 flex flex-col justify-start gap-2 ${useSlideLayout ? 'gap-3' : ''}`}>
            {ostLines.map((line, i) => {
              const isBullet = /^[•\-*✓◆]\s/.test(line) || line.trimStart().startsWith('•') || line.trimStart().startsWith('-') || line.trimStart().startsWith('✓');
              const isHeading = i === 0 || (line.length < 60 && line.endsWith(':') && !isBullet);
              const cleanLine = line.replace(/^[•\-*✓◆]\s*/, '');
              const useBox = layout === 'topic' && isBullet;
              return (
                <div
                  key={i}
                  className={
                    useBox
                      ? 'px-4 py-3 rounded-lg border shadow-sm bg-white'
                      : isHeading
                        ? useSlideLayout ? 'text-xl font-bold' : 'text-lg font-semibold'
                        : isBullet
                          ? useSlideLayout ? 'text-sm pl-4 border-l-2' : 'text-sm pl-3 border-l-2'
                          : useSlideLayout ? 'text-sm' : 'text-xs'
                  }
                  style={{
                    color: isHeading ? headerColor : textColor,
                    ...(isBullet && !useBox ? { borderColor: i % 2 === 0 ? primary : secondary } : {}),
                    ...(useBox ? { borderColor: `${secondary}60` } : {}),
                  }}
                >
                  {useBox ? `${bulletChar} ${cleanLine}` : line}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-mist italic text-sm">No on-screen text</div>
        )}
      </div>
    </div>
  );

  const imageFrame = spec?.imageFrame || (layout === 'topic' || (layout === 'contentWithTitle' && hasGraphs) ? 'rectangular' : 'circular');
  // PPT-style image area: circular or rectangular frame (show for topic/contentWithTitle even without image)
  // Use right media column only when real media is present.
  // If there is no image (and no graph for content-with-title), text should use full width.
  const showMediaColumn = hasImage || (layout === 'contentWithTitle' && hasGraphs);

  const slideImageArea = showMediaColumn && (
    <div
      className={`flex flex-col min-h-0 ${
        useSlideLayout ? 'w-full h-full min-w-0 shrink-0' : 'flex-1 min-w-0'
      }`}
    >
      <div
        className={`flex-1 min-h-0 w-full flex flex-col justify-center items-center ${
          useSlideLayout && imageFrame === 'circular'
            ? 'rounded-full aspect-square max-h-full border'
            : 'rounded-xl border-2 border-dashed h-full'
        }`}
        style={{
          border: useSlideLayout
            ? imageFrame === 'circular'
              ? `4px solid ${primary}`
              : `2px dashed ${secondary}80`
            : `2px dashed ${secondary}60`,
          background: useSlideLayout ? 'rgba(255,255,255,0.95)' : `linear-gradient(135deg, ${primary}06 0%, ${secondary}08 100%)`,
        }}
      >
        {layout === 'contentWithTitle' && hasGraphs ? (
          <GraphsOrTablesRenderer dataJson={screen.graphsOrTablesPrompt} branding={branding} />
        ) : (
          <>
            <div className="text-4xl mb-2" style={{ opacity: 0.3 }}>🖼</div>
            <div className="text-sm font-medium" style={{ color: textColor, opacity: 0.7 }}>Image</div>
            <div className="text-[10px] mt-1 px-2 text-center" style={{ color: textColor, opacity: 0.5 }}>
              {imagePlacement.size} · {imagePlacement.alignment}
            </div>
          </>
        )}
      </div>
    </div>
  );

  // Non-slide sections (for card/spec view)
  const textSection = (
    <div className="rounded-xl overflow-hidden flex-1 min-w-0" style={{ border: sectionBorder, background: 'rgba(255,255,255,0.97)' }}>
      <div className={`px-5 py-2 border-b`} style={{ borderColor: `${secondary}30`, background: sectionBg }}>
        <h3 className="text-[10px] font-mono uppercase tracking-wider font-semibold" style={{ color: secondary }}>On-Screen Text</h3>
      </div>
      <div className="p-5 overflow-y-auto">
        {ostLines.length > 0 ? (
          <div className="space-y-2">
            {ostLines.map((line, i) => (
              <div key={i} className={i === 0 ? 'text-lg font-semibold' : 'text-sm'} style={{ color: i === 0 ? headerColor : textColor }}>{line}</div>
            ))}
          </div>
        ) : (
          <div className="text-mist italic text-sm">No on-screen text</div>
        )}
      </div>
    </div>
  );

  const imageSection = hasImage && (
    <div className="rounded-xl overflow-hidden flex-1 min-w-0 flex flex-col" style={{ border: sectionBorder, background: 'rgba(255,255,255,0.97)' }}>
      <div className={`px-5 py-2 border-b`} style={{ borderColor: `${secondary}30`, background: sectionBg }}>
        <h3 className="text-[10px] font-mono uppercase tracking-wider font-semibold" style={{ color: secondary }}>Image Placeholder</h3>
      </div>
      <div
        className={`flex-1 rounded-lg border-2 border-dashed flex flex-col justify-center m-3 min-h-[120px] p-4 ${
          imagePlacement.alignment === 'left' ? 'items-start text-left' :
          imagePlacement.alignment === 'right' ? 'items-end text-right' : 'items-center text-center'
        }`}
        style={{ borderColor: secondary, background: `linear-gradient(135deg, ${primary}06 0%, ${secondary}08 100%)` }}
      >
        <div className="text-mist text-xs">📷 {imagePlacement.size} · Align: {imagePlacement.alignment}</div>
        <div className="text-[10px] text-mist mt-1 line-clamp-2">{screen.imageAltText || screen.imageGenerationPrompt?.slice(0, 60)}</div>
      </div>
    </div>
  );

  const graphsSection = hasGraphs && (
    <div
      className={`rounded-xl overflow-hidden shrink-0 ${useSlideLayout ? 'bg-white/97' : ''}`}
      style={useSlideLayout ? {} : { border: sectionBorder, background: 'rgba(255,255,255,0.97)' }}
    >
      {!useSlideLayout && (
        <div className="px-5 py-2 border-b" style={{ borderColor: `${secondary}30`, background: sectionBg }}>
          <h3 className="text-[10px] font-mono uppercase tracking-wider font-semibold" style={{ color: secondary }}>Data Visualization</h3>
        </div>
      )}
      <div className={`p-5 ${useSlideLayout ? 'pt-4' : ''}`} style={!useSlideLayout ? { borderLeft: `4px solid ${secondary}` } : {}}>
        <GraphsOrTablesRenderer dataJson={screen.graphsOrTablesPrompt} branding={branding} />
      </div>
    </div>
  );

  // PPT-style header: yellow bar (module/course title) + blue bar (icons) - skip for title slides
  const pptHeader = useSlideLayout && !isTitleSlide ? (
    <div className="flex shrink-0 flex-col">
      <div className="flex h-14">
        <div
          className="flex-1 flex items-center px-5 min-w-0"
          style={{ background: accent }}
        >
          <h2 className="font-bold text-lg truncate" style={{ fontFamily, color: headerColor }}>
            {headerTitle}
          </h2>
        </div>
      <div
        className="flex items-center justify-end gap-4 px-5 shrink-0"
        style={{ background: primary, minWidth: 140, color: 'white' }}
      >
        <span className="text-lg" style={{ opacity: 0.9 }} title="Volume">🔊</span>
        <span className="text-sm font-semibold" style={{ opacity: 0.9 }}>CC</span>
        <span className="text-lg" style={{ opacity: 0.9 }} title="Home">🏠</span>
      </div>
      </div>
      {logoSrc && (
        <div
          className={`absolute top-2 z-10 flex ${logoPlacementClass}`}
          style={{ left: 10, right: 150 }}
        >
          <img
            src={logoSrc}
            alt="Logo"
            className="h-8 max-w-[160px] object-contain rounded bg-white/85 px-1"
          />
        </div>
      )}
      {layout === 'topic' && (
        <div
          className="self-start px-6 py-2 rounded-r-xl font-bold text-sm"
          style={{ background: accent, color: headerColor }}
        >
          {screen?.screenTitle || 'Topic'}
        </div>
      )}
      {layout === 'contentWithTitle' && (
        <div
          className="w-full px-5 py-2.5 font-bold text-white text-base"
          style={{ background: secondary }}
        >
          {screen?.screenTitle || 'Slide Title'}
        </div>
      )}
    </div>
  ) : !useSlideLayout ? (
    <div
      className={`flex items-center gap-3 shrink-0 ${expanded ? 'px-4 py-3' : 'px-4 py-2'}`}
      style={{ borderBottom: '1px solid rgba(255,255,255,0.15)', background: `linear-gradient(90deg, ${primary} 0%, ${secondary}25 100%)` }}
    >
      <div className={`flex flex-1 ${logoPlacementClass}`}>
        {logoSrc ? (
          <img
            src={logoSrc}
            alt="Logo"
            className="h-9 max-w-[160px] object-contain rounded-lg bg-white/85 px-2 py-1 border border-white/30"
          />
        ) : (
          <div
            className="flex items-center justify-center rounded-lg border border-white/30 min-w-[72px] min-h-[36px]"
            style={{ background: 'rgba(255,255,255,0.06)' }}
          >
            <span className="text-white/50 text-[10px] font-mono">Logo</span>
          </div>
        )}
      </div>
      <div className="flex-[2] min-w-0 text-right">
        <div className="text-white/60 text-[10px] font-mono">
          {screen?.screenNo} · {screen?.screenType}
        </div>
        <h2 className={`text-white font-bold ${expanded ? 'text-xl' : 'text-lg'}`} style={{ fontFamily }}>{screen?.screenTitle}</h2>
      </div>
    </div>
  ) : null;

  const processSteps = spec?.processSteps || ostLines.slice(0, 6).map((l) => l.replace(/^[•\-*✓◆]\s*/, '').slice(0, 40));
  const instructionalPrompt = spec?.instructionalPrompt || (processSteps?.[0] ? `Select ${processSteps[0]} to proceed.` : null);

  // PPT-style footer: BACK | NEXT buttons (+ instructional prompt for process)
  const pptFooter = useSlideLayout && !isTitleSlide ? (
    <div className="shrink-0 flex flex-col" style={{ borderTop: `3px solid ${primary}`, background: 'white' }}>
      {layout === 'process' && instructionalPrompt && (
        <div className="text-center py-2 text-sm font-medium" style={{ color: primary }}>
          {instructionalPrompt}
        </div>
      )}
      <div className="flex items-center justify-between px-6 py-3">
        <button
          type="button"
          className="px-6 py-2 rounded-full font-bold text-white text-sm"
          style={{ background: primary }}
        >
          BACK
        </button>
        <button
          type="button"
          className="px-6 py-2 rounded-full font-bold text-white text-sm"
          style={{ background: secondary }}
        >
          NEXT
        </button>
      </div>
    </div>
  ) : null;

  // Process layout: diagonal stepped flow with circles + label boxes
  const processSlideContent = useSlideLayout && layout === 'process' && (
    <div className="flex-1 flex min-h-0 p-6 bg-white overflow-auto" style={contentBgStyle}>
      <div className="flex flex-col gap-6 max-w-2xl">
        {(processSteps || ['Step 1', 'Step 2', 'Step 3', 'Step 4']).map((label, i) => (
          <div
            key={i}
            className="flex items-center gap-4"
            style={{ marginLeft: `${i * 40}px` }}
          >
            <div
              className="w-20 h-20 rounded-full flex flex-col items-center justify-center shrink-0 border-4"
              style={{ borderColor: primary, background: 'white' }}
            >
              <span className="text-[9px] text-center px-1" style={{ color: textColor, opacity: 0.6 }}>Image</span>
            </div>
            <div
              className="px-4 py-2 rounded-lg font-medium text-sm"
              style={{ background: `${secondary}20`, color: headerColor }}
            >
              {label}
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  // Title slide layout: curved yellow shape + featured image + START
  const titleSlideContent = useSlideLayout && isTitleSlide && (
    <div className="flex-1 flex min-h-0 relative overflow-hidden bg-white" style={contentBgStyle}>
      {logoSrc && (
        <div className={`absolute top-3 z-20 ${titleLogoXClass}`}>
          <img
            src={logoSrc}
            alt="Logo"
            className="h-8 max-w-[160px] object-contain rounded bg-white/90 px-1.5 py-1 border border-cream/70"
          />
        </div>
      )}
      <div
        className="absolute left-0 top-0 bottom-0 w-[56%] flex items-center pl-8"
        style={{
          background: accent,
          borderRadius: '0 60% 60% 0',
          clipPath: 'ellipse(80% 100% at 20% 50%)',
        }}
      >
        <div className="max-w-[90%]">
          <h2 className="font-bold text-2xl" style={{ fontFamily, color: headerColor }}>
            {screen?.screenTitle || 'Module Title'}
          </h2>
        </div>
      </div>
      <div
        className="absolute right-4 top-1/2 -translate-y-1/2 w-[36%] aspect-video rounded-lg border-2 border-dashed flex flex-col items-center justify-center"
        style={{ borderColor: `${secondary}60`, background: 'rgba(255,255,255,0.9)' }}
      >
        <div className="text-3xl" style={{ opacity: 0.3 }}>🖼</div>
        <div className="text-xs mt-1" style={{ color: textColor, opacity: 0.6 }}>Featured Image</div>
      </div>
      <div className="absolute bottom-6 right-6 flex flex-col items-end gap-2">
        <div className="text-sm font-medium px-3 py-1 rounded-lg" style={{ background: accent, color: headerColor }}>
          Select <strong>START</strong> to begin
        </div>
        <button
          type="button"
          className="px-6 py-2 rounded-lg font-bold text-sm"
          style={{ background: secondary, color: 'white' }}
        >
          START
        </button>
      </div>
    </div>
  );

  // Highlighted Fun Fact layout with a centered callout card.
  const funFactSlideContent = useSlideLayout && isFunFactSlide && (
    <div className="flex-1 flex min-h-0 relative overflow-hidden bg-white" style={contentBgStyle}>
      <div
        className="absolute left-6 top-4 px-4 py-1.5 rounded-lg text-sm font-bold shadow-sm"
        style={{ background: accent, color: headerColor }}
      >
        Fun Fact
      </div>
      <div className="absolute inset-0 flex items-center justify-center px-8 py-10">
        <div
          className="w-full max-w-4xl rounded-2xl border shadow-lg px-8 py-8 text-center"
          style={{
            background: 'rgba(255,255,255,0.97)',
            borderColor: `${secondary}80`,
            boxShadow: `0 10px 28px ${primary}22`,
          }}
        >
          <div className="text-6xl leading-none mb-4" style={{ color: `${primary}cc` }}>“</div>
          <div
            className="text-2xl font-semibold leading-relaxed"
            style={{ color: headerColor, fontFamily }}
          >
            {ostLines.length ? ostLines.join(' ') : screen?.screenTitle || 'Interesting fun fact'}
          </div>
          <div className="text-6xl leading-none mt-5" style={{ color: `${primary}cc` }}>”</div>
        </div>
      </div>
      <div className="absolute bottom-6 right-6">
        <div
          className="px-5 py-2 rounded-full text-sm font-bold"
          style={{ background: secondary, color: 'white' }}
        >
          DID YOU KNOW?
        </div>
      </div>
    </div>
  );

  // Highlighted recap layout with summary cards and strong visual hierarchy.
  const recapSlideContent = useSlideLayout && isRecapSlide && (
    <div className="flex-1 flex min-h-0 relative overflow-hidden bg-white" style={contentBgStyle}>
      <div className="absolute inset-x-0 top-0 px-6 pt-4 pb-2">
        <div
          className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-sm font-bold"
          style={{ background: `${accent}dd`, color: headerColor }}
        >
          Course Recap
        </div>
      </div>
      <div className="absolute inset-0 pt-16 pb-4 px-5">
        <div
          className="w-full h-full rounded-2xl border p-5 shadow-sm flex flex-col min-h-0"
          style={{ background: 'rgba(255,255,255,0.98)', borderColor: `${secondary}70` }}
        >
          <div className="flex items-center justify-between gap-4 mb-4">
            <div className="text-2xl font-bold" style={{ color: headerColor, fontFamily }}>
              Key Takeaways
            </div>
            <div
              className="px-4 py-2 rounded-lg text-sm font-semibold whitespace-nowrap"
              style={{ background: secondary, color: 'white' }}
            >
              Ready to Proceed
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-auto">
            <div className="columns-1 lg:columns-2 gap-8">
            {(ostLines.length ? ostLines : ['Module recap points will appear here.'])
              .slice(0, 60)
              .map((line, i) => (
                  <div
                    key={i}
                    className="flex items-start gap-2 text-sm mb-2 break-inside-avoid"
                    style={{ color: textColor }}
                  >
                  <span className="mt-1 inline-block w-1.5 h-1.5 rounded-full" style={{ background: secondary }} />
                  <span>{line.replace(/^[•\-*]\s*/, '')}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 pt-4 border-t text-sm shrink-0" style={{ borderColor: `${secondary}50`, color: textColor }}>
            Review these recap highlights and move confidently to the next module or final assessment.
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div
      className={`relative w-full rounded-xl overflow-hidden flex flex-col shadow-lg ${
        useSlideLayout ? 'aspect-video max-h-[calc(95vh-140px)] bg-white' : expanded ? 'min-h-[500px]' : 'min-h-[400px]'
      }`}
      style={{
        background: useSlideLayout ? 'white' : `linear-gradient(180deg, ${primary} 0%, ${primary}dd 100%)`,
        fontFamily,
      }}
    >
      {uploadedFontUrl && (
        <style>{`
          @font-face {
            font-family: '${uploadedFontFamily}';
            src: url('${uploadedFontUrl}');
            font-display: swap;
          }
        `}</style>
      )}
      {pptHeader}

      {/* Slide body */}
      <div className={`flex-1 min-h-0 overflow-hidden flex flex-col ${titleSlideContent || processSlideContent || funFactSlideContent || recapSlideContent ? 'p-0' : 'p-3'}`}>
        {titleSlideContent}
        {processSlideContent}
        {funFactSlideContent}
        {recapSlideContent}
        {!titleSlideContent && !processSlideContent && !funFactSlideContent && !recapSlideContent && useSlideLayout ? (
          <>
            <div className="flex-1 min-h-0 p-4 bg-white" style={contentBgStyle}>
              {showMediaColumn ? (
                <div className="grid grid-cols-[56%_44%] gap-4 h-full min-h-0 items-stretch">
                  <div className="min-h-0">{slideContentArea}</div>
                  <div className="min-h-0">{slideImageArea}</div>
                </div>
              ) : (
                <div className="h-full min-h-0">{slideContentArea}</div>
              )}
            </div>
            {hasGraphs && layout !== 'contentWithTitle' && <div className="mt-3 shrink-0 px-4">{graphsSection}</div>}
          </>
        ) : !titleSlideContent && !processSlideContent && !funFactSlideContent && !recapSlideContent ? (
          <>
            <div className="flex-1 overflow-y-auto space-y-4">
              {textSection}
              {imageSection}
            </div>
            {hasGraphs && <div className="mt-3 shrink-0">{graphsSection}</div>}
          </>
        ) : null}
      </div>

      {pptFooter}
    </div>
  );
}
