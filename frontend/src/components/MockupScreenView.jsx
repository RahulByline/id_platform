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

export default function MockupScreenView({ screen, spec = null, projectTitle = '', branding = {}, compact = false, expanded = false, slideFormat = false }) {
  // All colors from Brand Configuration - no hardcoded values
  const primary = branding.primaryColor || '#3C1053';
  const secondary = branding.secondaryColor || '#44A5B8';
  const accent = branding.accentColor || '#F5A623';
  const textColor = branding.textColor || '#1F2937';
  const headerColor = branding.headerColor || '#111827';
  const fontFamily = branding.primaryFont || 'system-ui, sans-serif';
  const logoAlign = getLogoAlignment(branding);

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
  const useSlideLayout = expanded && slideFormat;
  const st = (screen?.screenType || '').toLowerCase();
  const isTitleSlide = st.includes('intro') || st.includes('title');
  const layout = spec?.layout || (isTitleSlide ? 'title' : 'content');
  const moduleTitle = screen?.module?.title || projectTitle || 'Course Title';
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
    <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
      <div className={`rounded-xl flex-1 min-h-0 flex flex-col ${useSlideLayout ? 'bg-white p-4 overflow-y-auto' : 'p-5'}`} style={!useSlideLayout ? { border: sectionBorder, background: 'rgba(255,255,255,0.97)' } : {}}>
        {ostLines.length > 0 ? (
          <div className={`flex-1 flex flex-col justify-start gap-2 ${useSlideLayout ? 'gap-3' : ''}`}>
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
  const slideImageArea = (hasImage || layout === 'contentWithTitle' || layout === 'topic') && (
    <div
      className={`flex flex-col min-h-0 ${useSlideLayout ? 'w-[42%] min-w-0 shrink-0 flex items-center justify-center' : 'flex-1 min-w-0'}`}
    >
      <div
        className={`flex-1 min-h-0 w-full flex flex-col justify-center items-center ${
          useSlideLayout && imageFrame === 'circular' ? 'rounded-full aspect-square max-h-full' : 'rounded-xl border-2 border-dashed'
        }`}
        style={{
          border: useSlideLayout ? (imageFrame === 'circular' ? `4px solid ${primary}` : `4px solid ${secondary}`) : `2px dashed ${secondary}60`,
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
        <div
          className="flex items-center justify-center rounded-lg border border-white/30 min-w-[72px] min-h-[36px]"
          style={{ background: 'rgba(255,255,255,0.06)' }}
        >
          <span className="text-white/50 text-[10px] font-mono">Logo</span>
        </div>
      </div>
      <div className="flex-[2] min-w-0 text-right">
        <div className="text-white/60 text-[10px] font-mono">{screen?.screenNo} · {screen?.screenType}</div>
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
      <div
        className="absolute left-0 top-0 bottom-0 w-[55%] flex items-center pl-8"
        style={{
          background: accent,
          borderRadius: '0 60% 60% 0',
          clipPath: 'ellipse(80% 100% at 20% 50%)',
        }}
      >
        <h2 className="font-bold text-2xl max-w-[90%]" style={{ fontFamily, color: headerColor }}>
          {screen?.screenTitle || 'Module Title'}
        </h2>
      </div>
      <div className="absolute right-4 top-1/2 -translate-y-1/2 w-[38%] aspect-video rounded-lg border-2 border-dashed flex flex-col items-center justify-center" style={{ borderColor: `${secondary}60`, background: 'rgba(255,255,255,0.9)' }}>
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

  return (
    <div
      className={`w-full rounded-xl overflow-hidden flex flex-col shadow-lg ${
        useSlideLayout ? 'aspect-video max-h-[calc(95vh-140px)] bg-white' : expanded ? 'min-h-[500px]' : 'min-h-[400px]'
      }`}
      style={{
        background: useSlideLayout ? 'white' : `linear-gradient(180deg, ${primary} 0%, ${primary}dd 100%)`,
        fontFamily,
      }}
    >
      {pptHeader}

      {/* Slide body */}
      <div className={`flex-1 min-h-0 overflow-hidden flex flex-col ${titleSlideContent || processSlideContent ? 'p-0' : 'p-3'}`}>
        {titleSlideContent}
        {processSlideContent}
        {!titleSlideContent && !processSlideContent && useSlideLayout ? (
          <>
            <div className="flex-1 flex gap-4 min-h-0 p-4 bg-white" style={contentBgStyle}>
              <div className="flex-1 min-w-0 flex flex-col">
                {slideContentArea}
              </div>
              {slideImageArea}
            </div>
            {hasGraphs && layout !== 'contentWithTitle' && <div className="mt-3 shrink-0 px-4">{graphsSection}</div>}
          </>
        ) : !titleSlideContent && !processSlideContent ? (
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
