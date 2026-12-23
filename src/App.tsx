import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Game } from './game/Game';
import { CARRIERS, EARS_PER_BREAD, FESTIVAL_PRICE, LANDMARKS, ORDERS, PRODUCTION, SECRETS, TOOLS, WORLD } from './game/config';
import { compactNumber, duration, number, plural, t } from './game/i18n';
import type { GameSnapshot, Language, Settings } from './game/types';

const emptySnapshot: GameSnapshot | null = null;

function WheatMark() {
  return <svg className="wheat-mark" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" aria-hidden="true"><path d="M12 22V3M12 8 8 5M12 12l-4-3M12 16l-4-3M12 8l4-3M12 12l4-3M12 16l4-3M12 18l-5 3M12 15l5 3" /></svg>;
}

function Bar({ value, max, gold = false }: { value: number; max: number; gold?: boolean }) {
  const percent = Math.max(0, Math.min(100, max ? value / max * 100 : 0));
  return <div className={`bar ${gold ? 'gold' : ''}`}><span style={{ transform: `scaleX(${percent / 100})` }} /></div>;
}

function Modal({ title, children, onClose, wide = false }: { title: string; children: ReactNode; onClose: () => void; wide?: boolean }) {
  return <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
      <header className="modal-header"><div><span className="eyebrow">THE LAST EAR OF WHEAT</span><h2>{title}</h2></div><button className="icon-button" onClick={onClose} aria-label={t(document.documentElement.lang === 'en' ? 'en' : 'ru', 'common.close')}>×</button></header>
      {children}
    </section>
  </div>;
}

function Title({ game, snap, onNew }: { game: Game; snap: GameSnapshot; onNew: () => void }) {
  const lang = snap.settings.language;
  return <main className="title-screen">
    <div className="title-top"><div className="mini-brand"><span className="brand-mark"><WheatMark /></span><span>{t(lang, 'game.englishTitle')}</span></div><LanguageButtons game={game} language={lang} /></div>
    <section className="title-content">
      <div className="eyebrow title-eyebrow">{t(lang, 'game.tagline')}</div>
      <h1>{t(lang, 'game.title')}</h1>
      <p className="title-subtitle">{t(lang, 'game.subtitle')}</p>
      <div className="title-counter"><span>{t(lang, 'hud.field')}</span><strong>{number(lang, WORLD.totalEars)}</strong><small>{plural(lang, 'ears', WORLD.totalEars)}</small></div>
      <nav className="main-menu">
        <button className="primary large" onClick={() => void game.continueGame()} disabled={!snap.hasSave}>{t(lang, 'game.continue')}<span>→</span></button>
        <button className="secondary large" onClick={onNew}>{t(lang, 'game.new')}<span>→</span></button>
        <div className="menu-row"><button className="text-button" onClick={() => game.openPanel('settings')}>{t(lang, 'game.settings')}</button><button className="text-button" onClick={() => game.openPanel('help')}>{t(lang, 'game.help')}</button></div>
      </nav>
      <p className="save-note">{snap.saveStatus === 'error' ? t(lang, 'error.save') : snap.hasSave ? t(lang, 'game.local') : t(lang, 'game.noSave')}</p>
    </section>
    <div className="title-footer"><span>512 × 512 m</span><span>{t(lang, 'game.features')}</span><span>WebGL2</span></div>
  </main>;
}

function LanguageButtons({ game, language }: { game: Game; language: Language }) {
  return <div className="language-switch" aria-label="Language"><button className={language === 'ru' ? 'active' : ''} onClick={() => game.setLanguage('ru')}>RU</button><button className={language === 'en' ? 'active' : ''} onClick={() => game.setLanguage('en')}>EN</button></div>;
}

function HUD({ game, snap }: { game: Game; snap: GameSnapshot }) {
  const lang = snap.settings.language;
  const nextOrder = snap.orderIndex + 1 < ORDERS.length ? ORDERS[snap.orderIndex + 1] : null;
  const fill = snap.carriedEars / snap.carrierCapacity * 100;
  const breadProgress = Math.min(EARS_PER_BREAD, Math.floor(snap.flourBuffer * EARS_PER_BREAD + 1e-6));
  const detector = snap.detectorTarget;
  return <div className="hud">
    <section className="hud-field glass"><span className="hud-label">{t(lang, 'hud.field')}</span><strong className="full-number">{number(lang, snap.fieldRemainingEars)}</strong><strong className="compact-number">{compactNumber(lang, snap.fieldRemainingEars)}</strong><div className="cleared-line"><span>{number(lang, snap.clearedPercent, 2)}%</span><span>{t(lang, 'hud.cleared')}</span></div><Bar value={snap.clearedPercent} max={100} gold /></section>
    <section className="hud-coins glass"><span className="coin-symbol">C</span><div><strong>{number(lang, snap.coins)}</strong><span>{plural(lang, 'coins', snap.coins)}</span></div></section>
    <div className="hud-actions"><button onClick={() => game.openPanel('map')}><kbd>M</kbd>{t(lang, 'hud.map')}</button>{snap.interaction?.key === 'interact.shop' && <button onClick={() => game.interact()}><kbd>E</kbd>{t(lang, 'hud.shop')}</button>}</div>
    <section className="hud-order glass"><span className="hud-label">{t(lang, 'hud.order')}</span>{nextOrder ? <><strong>{t(lang, nextOrder.nameKey)}</strong><div className="order-numbers"><span>{compactNumber(lang, snap.breadDelivered)}</span><span>/ {compactNumber(lang, nextOrder.threshold)}</span></div><Bar value={snap.breadDelivered} max={nextOrder.threshold} /><small>{plural(lang, 'bread', nextOrder.threshold)}</small></> : <strong>{t(lang, 'hud.ordersDone')}</strong>}</section>
    <section className={`hud-tool glass ${fill >= 100 ? 'is-full' : ''}`}><div className="tool-heading"><span className="tool-number">{snap.selectedTool + 1}</span><div><span className="hud-label">{t(lang, 'hud.tool')}</span><strong>{t(lang, TOOLS[snap.selectedTool].nameKey)}</strong></div></div>{snap.activeVehicle !== 7 && <><div className="carrier-line"><span>{t(lang, CARRIERS[snap.highestCarrier].nameKey)}</span><span>{compactNumber(lang, snap.carriedEars)} / {compactNumber(lang, snap.carrierCapacity)}</span></div><Bar value={snap.carriedEars} max={snap.carrierCapacity} gold />{fill >= 100 && <small className="full-warning">{t(lang, 'tutorial.full')}</small>}</>}</section>
    {(snap.hopperEars > 0 || snap.grainBuffer > 0 || snap.flourBuffer > 0) && <section className="production-pill glass"><span className="status-dot" /><div className="production-line"><strong>{number(lang, snap.productionCapacity)} {t(lang, 'unit.ears.many')}{t(lang, 'common.perSecond')}</strong><span>{t(lang, 'hud.queue')}: {compactNumber(lang, snap.hopperEars + snap.grainBuffer)}</span></div><div className="production-bread"><span>{t(lang, 'hud.nextBread')}: {breadProgress} / {EARS_PER_BREAD}</span><Bar value={breadProgress} max={EARS_PER_BREAD} gold /></div></section>}
    {snap.wheatHealth && <section className="wheat-health glass" style={{ opacity: snap.wheatHealth.opacity }}><div className="wheat-health-heading"><span>{t(lang, 'hud.bundle')}</span><strong>{number(lang, snap.wheatHealth.remainingEars)}</strong></div><Bar value={snap.wheatHealth.remainingEars} max={snap.wheatHealth.maxEars} gold /><small>{plural(lang, 'ears', snap.wheatHealth.remainingEars)}</small></section>}
    {snap.detectorUnlocked && <section className={`detector glass ${snap.detectorEnabled ? 'active' : ''}`}><button onClick={() => game.toggleDetector()}><kbd>F</kbd> {t(lang, 'hud.detector')}</button>{snap.detectorEnabled && (detector ? <div className="detector-signal"><span className="detector-arrow" style={{ transform: `rotate(${detector.angle}rad)` }}>↑</span><strong>{number(lang, detector.distance)} m</strong><i style={{ animationDuration: `${Math.max(0.25, detector.distance / 60)}s` }} /></div> : <small>{snap.foundSecrets.length === 12 ? t(lang, 'hud.detectorEmpty') : t(lang, 'hud.detectorFar')}</small>)}</section>}
    <div className="crosshair"><i /><i /></div>
    {snap.interaction && <div className="interaction-prompt">{t(lang, snap.interaction.key, snap.interaction.values)}</div>}
    {snap.hint && <div className="tutorial-hint"><span className="hint-line" />{t(lang, snap.hint)}</div>}
    {snap.notification && <div key={snap.notification.id} className={`notification ${snap.notification.kind}`}><span className="notification-mark" />{t(lang, snap.notification.key, snap.notification.values)}</div>}
    {snap.saveStatus === 'saved' && <div className="save-indicator">{t(lang, 'hud.save')}</div>}
  </div>;
}

function Pause({ game, snap, onRestart }: { game: Game; snap: GameSnapshot; onRestart: () => void }) {
  const lang = snap.settings.language;
  return <div className="pause-screen"><section className="pause-card"><span className="eyebrow">{t(lang, 'game.title')}</span><h2>{t(lang, 'pause.title')}</h2><button className="primary" onClick={() => game.resume()}>{t(lang, 'pause.resume')}<kbd>Esc</kbd></button><button className="secondary" onClick={() => game.openPanel('settings')}>{t(lang, 'game.settings')}</button><button className="secondary" onClick={() => game.openPanel('help')}>{t(lang, 'game.help')}</button><button className="secondary" onClick={() => game.returnCamp()}>{t(lang, 'pause.return')}</button><p className="muted small">{t(lang, 'pause.returnHint')}</p><div className="pause-divider" /><button className="text-button" onClick={() => void game.returnTitle()}>{t(lang, 'pause.saveExit')}</button><button className="text-button danger-text" onClick={onRestart}>{t(lang, 'pause.restart')}</button></section></div>;
}

function Shop({ game, snap }: { game: Game; snap: GameSnapshot }) {
  const lang = snap.settings.language;
  const close = () => game.closePanel();
  return <Modal title={t(lang, 'shop.title')} onClose={close} wide><div className="shop-balance"><span>{t(lang, 'game.title')}</span><strong>{number(lang, snap.coins)} <small>{plural(lang, 'coins', snap.coins)}</small></strong></div>
    <div className="tabs">{(['tools', 'carriers', 'production', 'settlement'] as const).map(tab => <button key={tab} className={snap.shopTab === tab ? 'active' : ''} onClick={() => game.setShopTab(tab)}>{t(lang, `shop.${tab}`)}</button>)}</div>
    <div className="shop-grid">
      {snap.shopTab === 'tools' && TOOLS.map(tool => {
        const owned = snap.ownedTools.includes(tool.id);
        const orderLocked = snap.orderIndex < tool.requiredOrder;
        const productionLocked = snap.productionTier < tool.requiredProduction;
        const poor = snap.coins < tool.price;
        const status = owned ? 'bought' : orderLocked ? 'needOrder' : productionLocked ? 'needProduction' : poor ? 'needCoins' : 'available';
        return <article className={`shop-card ${owned ? 'owned' : ''}`} key={tool.id}><div className="card-top"><span className="card-index">{String(tool.id + 1).padStart(2, '0')}</span><span className={`status ${status}`}>{t(lang, `shop.${status}`)}</span></div><h3>{t(lang, tool.nameKey)}</h3><div className="card-stat"><span>{t(lang, 'shop.rate')}</span><strong>{number(lang, tool.rate)} /s</strong></div>{tool.id >= 5 && <div className="card-stat"><span>{t(lang, 'shop.speed')}</span><strong>{tool.speed} m/s</strong></div>}{tool.id === 7 && <p className="card-note">{t(lang, 'shop.direct')}</p>}<div className="card-requirements">{orderLocked && <span>{t(lang, ORDERS[tool.requiredOrder].nameKey)}</span>}{productionLocked && <span>{t(lang, PRODUCTION[tool.requiredProduction].nameKey)}</span>}</div><button className={status === 'available' || status === 'needCoins' ? 'primary' : 'secondary'} disabled={owned || orderLocked || productionLocked} onClick={() => game.buy('tool', tool.id)}>{owned ? t(lang, 'shop.bought') : <>{t(lang, 'shop.buy')} · {number(lang, tool.price)} C</>}</button></article>;
      })}
      {snap.shopTab === 'carriers' && CARRIERS.map(carrier => {
        const owned = carrier.id <= snap.highestCarrier;
        const orderLocked = snap.orderIndex < carrier.requiredOrder;
        const previous = carrier.id > snap.highestCarrier + 1;
        const poor = snap.coins < carrier.price;
        const status = owned ? 'bought' : orderLocked ? 'needOrder' : previous ? 'needPrevious' : poor ? 'needCoins' : 'available';
        return <article className={`shop-card ${owned ? 'owned' : ''}`} key={carrier.id}><div className="card-top"><span className="card-index">C{carrier.id}</span><span className={`status ${status}`}>{t(lang, `shop.${status}`)}</span></div><h3>{t(lang, carrier.nameKey)}</h3><div className="card-stat"><span>{t(lang, 'shop.capacity')}</span><strong>{number(lang, carrier.capacity)}</strong></div><div className="card-requirements">{orderLocked && <span>{t(lang, ORDERS[carrier.requiredOrder].nameKey)}</span>}</div><button className={status === 'available' || status === 'needCoins' ? 'primary' : 'secondary'} disabled={owned || orderLocked || previous} onClick={() => game.buy('carrier', carrier.id)}>{owned ? t(lang, 'shop.bought') : <>{t(lang, 'shop.buy')} · {number(lang, carrier.price)} C</>}</button></article>;
      })}
      {snap.shopTab === 'production' && <><div className="production-summary"><span>{t(lang, 'shop.current')}: <strong>{t(lang, PRODUCTION[snap.productionTier].nameKey)}</strong></span><span>{number(lang, snap.productionCapacity)} {t(lang, 'unit.ears.many')}/s</span></div>{PRODUCTION.map(tier => {
        const owned = tier.id <= snap.productionTier;
        const orderLocked = snap.orderIndex < tier.requiredOrder;
        const previous = tier.id > snap.productionTier + 1;
        const poor = snap.coins < tier.price;
        const status = owned ? 'bought' : orderLocked ? 'needOrder' : previous ? 'needPrevious' : poor ? 'needCoins' : 'available';
        return <article className={`shop-card ${owned ? 'owned' : ''}`} key={tier.id}><div className="card-top"><span className="card-index">T{tier.id}</span><span className={`status ${status}`}>{t(lang, `shop.${status}`)}</span></div><h3>{t(lang, tier.nameKey)}</h3><div className="card-stat"><span>{t(lang, 'shop.speed')}</span><strong>{number(lang, tier.capacity)} /s</strong></div><div className="card-requirements">{orderLocked && <span>{t(lang, ORDERS[tier.requiredOrder].nameKey)}</span>}</div><button className={status === 'available' || status === 'needCoins' ? 'primary' : 'secondary'} disabled={owned || orderLocked || previous} onClick={() => game.buy('production', tier.id)}>{owned ? t(lang, 'shop.bought') : <>{t(lang, 'shop.buy')} · {number(lang, tier.price)} C</>}</button></article>;
      })}</>}
      {snap.shopTab === 'settlement' && <article className={`festival-card ${snap.festivalSquareBuilt ? 'owned' : ''}`}><div><span className="eyebrow">O8 · {t(lang, 'order.feast')}</span><h3>{t(lang, 'shop.festival')}</h3><p>{t(lang, 'shop.festivalDesc')}</p>{snap.orderIndex < 7 && <strong className="locked-reason">{t(lang, 'shop.unlockedAfter')}</strong>}</div><div className="festival-buy"><strong>{number(lang, FESTIVAL_PRICE)} C</strong><button className="primary" disabled={snap.festivalSquareBuilt || snap.orderIndex < 7} onClick={() => game.buy('festival', 0)}>{snap.festivalSquareBuilt ? t(lang, 'shop.bought') : t(lang, 'shop.buy')}</button></div></article>}
    </div>
  </Modal>;
}

function MapView({ game, snap }: { game: Game; snap: GameSnapshot }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const lang = snap.settings.language;
  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (!context) return;
    const image = context.createImageData(128, 128);
    const colors = [[111, 75, 43], [221, 172, 52], [159, 117, 48], [110, 145, 120]];
    for (let i = 0; i < snap.mapCells.length; i++) {
      const color = colors[snap.mapCells[i]];
      image.data[i * 4] = color[0]; image.data[i * 4 + 1] = color[1]; image.data[i * 4 + 2] = color[2]; image.data[i * 4 + 3] = 255;
    }
    context.putImageData(image, 0, 0);
    context.strokeStyle = 'rgba(255,255,255,.16)'; context.lineWidth = 0.4;
    for (let i = 0; i <= 128; i += 16) { context.beginPath(); context.moveTo(i, 0); context.lineTo(i, 128); context.stroke(); context.beginPath(); context.moveTo(0, i); context.lineTo(128, i); context.stroke(); }
    const mapPoint = (x: number, z: number) => ({ x: (x + 256) / 4, y: (z + 256) / 4 });
    for (const vehicle of snap.vehicles) if (vehicle.purchased) { const p = mapPoint(vehicle.x, vehicle.z); context.fillStyle = '#62d4cf'; context.fillRect(p.x - 1.2, p.y - 1.2, 2.4, 2.4); }
    for (const landmark of LANDMARKS) if (snap.activatedLandmarks.includes(landmark.id)) { const x = landmark.cellX; const y = landmark.cellZ; context.fillStyle = '#fff1ac'; context.beginPath(); context.arc(x, y, 1.8, 0, Math.PI * 2); context.fill(); }
    const p = mapPoint(snap.playerPosition.x, snap.playerPosition.z); context.fillStyle = '#ffffff'; context.strokeStyle = '#19312d'; context.lineWidth = 0.8; context.beginPath(); context.arc(p.x, p.y, 2, 0, Math.PI * 2); context.fill(); context.stroke();
  }, [snap]);
  return <Modal title={t(lang, 'map.title')} onClose={() => game.closePanel()} wide><div className="map-layout"><div className="map-canvas-wrap"><canvas ref={canvas} width={128} height={128} className="map-canvas" /><div className="map-legend">{(['cleared', 'untouched', 'partial', 'camp'] as const).map((key, i) => <span key={key}><i className={`legend-color c${i}`} />{t(lang, `map.${key}`)}</span>)}</div></div><aside className="map-sidebar"><h3>{t(lang, 'map.goals')}</h3><Goal done={snap.fieldRemainingEars === 0} text={t(lang, 'map.goalField')} value={number(lang, snap.fieldRemainingEars)} /><Goal done={snap.breadDelivered >= 12_000_000_000} text={t(lang, 'map.goalBread')} value={`${compactNumber(lang, snap.breadDelivered)} / 12 ${t(lang, 'unit.billion')}`} /><Goal done={snap.festivalSquareBuilt} text={t(lang, 'map.goalFestival')} value={snap.festivalSquareBuilt ? t(lang, 'common.done') : `${number(lang, FESTIVAL_PRICE)} C`} /><h3>{t(lang, 'stats.landmarks')} · {snap.activatedLandmarks.length}/4</h3><ul className="landmark-list">{LANDMARKS.map(landmark => <li key={landmark.id} className={snap.activatedLandmarks.includes(landmark.id) ? 'found' : ''}>{snap.activatedLandmarks.includes(landmark.id) ? t(lang, landmark.nameKey) : '???'}</li>)}</ul><p className="muted small">{t(lang, 'map.hint')}</p></aside></div></Modal>;
}

function Goal({ done, text, value }: { done: boolean; text: string; value: string }) {
  return <div className={`goal ${done ? 'done' : ''}`}><span className="goal-check">{done ? '✓' : '○'}</span><div><strong>{text}</strong><small>{value}</small></div></div>;
}

function Museum({ game, snap }: { game: Game; snap: GameSnapshot }) {
  const lang = snap.settings.language;
  return <Modal title={t(lang, 'museum.title')} onClose={() => game.closePanel()} wide><div className="museum-progress"><span>{t(lang, 'museum.found')}</span><strong>{snap.foundSecrets.length} / 12</strong><Bar value={snap.foundSecrets.length} max={12} gold /></div>{snap.foundSecrets.length === 0 && <p className="museum-empty">{t(lang, 'museum.empty')}</p>}<div className="museum-grid">{SECRETS.map((secret, index) => { const found = snap.foundSecrets.includes(secret.id); return <article key={secret.id} className={`museum-item ${found ? 'found' : ''}`}><span className="museum-number">{String(index + 1).padStart(2, '0')}</span><h3>{found ? t(lang, secret.nameKey) : '???'}</h3><p>{found ? t(lang, secret.descriptionKey) : t(lang, 'museum.undiscovered')}</p></article>; })}</div></Modal>;
}

function SettingsPanel({ game, snap }: { game: Game; snap: GameSnapshot }) {
  const lang = snap.settings.language;
  const settings = snap.settings;
  const update = (patch: Partial<Settings>) => game.updateSettings(patch);
  const toggleFullscreen = () => { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen(); };
  return <Modal title={t(lang, 'settings.title')} onClose={() => game.closePanel()}><div className="settings-list">
    <div className="setting-row"><span>{t(lang, 'settings.language')}</span><div className="segmented"><button className={lang === 'ru' ? 'active' : ''} onClick={() => game.setLanguage('ru')}>Русский</button><button className={lang === 'en' ? 'active' : ''} onClick={() => game.setLanguage('en')}>English</button></div></div>
    <RangeSetting label={t(lang, 'settings.master')} value={settings.masterVolume} min={0} max={1} step={0.05} display={`${Math.round(settings.masterVolume * 100)}%`} onChange={masterVolume => update({ masterVolume })} />
    <RangeSetting label={t(lang, 'settings.music')} value={settings.musicVolume} min={0} max={1} step={0.05} display={`${Math.round(settings.musicVolume * 100)}%`} onChange={musicVolume => update({ musicVolume })} />
    <RangeSetting label={t(lang, 'settings.effects')} value={settings.effectsVolume} min={0} max={1} step={0.05} display={`${Math.round(settings.effectsVolume * 100)}%`} onChange={effectsVolume => update({ effectsVolume })} />
    <ToggleSetting label={t(lang, 'settings.muted')} value={settings.muted} onChange={muted => update({ muted })} lang={lang} />
    <RangeSetting label={t(lang, 'settings.sensitivity')} value={settings.sensitivity} min={0.0005} max={0.006} step={0.0001} display={number(lang, settings.sensitivity * 10000, 1)} onChange={sensitivity => update({ sensitivity })} />
    <ToggleSetting label={t(lang, 'settings.invertY')} value={settings.invertY} onChange={invertY => update({ invertY })} lang={lang} />
    <RangeSetting label={t(lang, 'settings.fov')} value={settings.fov} min={70} max={100} step={1} display={`${settings.fov}°`} onChange={fov => update({ fov })} />
    <div className="setting-row"><span>{t(lang, 'settings.quality')}</span><div className="segmented">{(['Auto', 'High', 'Medium', 'Low'] as const).map(q => <button key={q} className={settings.quality === q ? 'active' : ''} onClick={() => update({ quality: q })}>{t(lang, `quality.${q}`)}</button>)}</div></div>
    <ToggleSetting label={t(lang, 'settings.cameraBob')} value={settings.cameraBob} onChange={cameraBob => update({ cameraBob })} lang={lang} />
    <ToggleSetting label={t(lang, 'settings.reducedMotion')} value={settings.reducedMotion} onChange={reducedMotion => update({ reducedMotion })} lang={lang} />
    <div className="setting-row"><span>{t(lang, 'settings.uiScale')}</span><div className="segmented">{([100, 125, 150] as const).map(scale => <button key={scale} className={settings.uiScale === scale ? 'active' : ''} onClick={() => update({ uiScale: scale })}>{scale}%</button>)}</div></div>
    <button className="secondary" onClick={toggleFullscreen}>{t(lang, 'settings.fullscreen')}</button>
  </div></Modal>;
}

function RangeSetting({ label, value, min, max, step, display, onChange }: { label: string; value: number; min: number; max: number; step: number; display: string; onChange: (value: number) => void }) {
  return <label className="setting-row range-row"><span>{label}<strong>{display}</strong></span><input type="range" value={value} min={min} max={max} step={step} onChange={e => onChange(Number(e.target.value))} /></label>;
}
function ToggleSetting({ label, value, onChange, lang }: { label: string; value: boolean; onChange: (value: boolean) => void; lang: Language }) {
  return <label className="setting-row"><span>{label}</span><button type="button" className={`toggle ${value ? 'on' : ''}`} onClick={() => onChange(!value)} role="switch" aria-checked={value}><i /><span>{t(lang, value ? 'common.on' : 'common.off')}</span></button></label>;
}

function Help({ game, snap }: { game: Game; snap: GameSnapshot }) {
  const lang = snap.settings.language;
  const controls = ['help.move', 'help.look', 'help.harvest', 'help.interact', 'help.tools', 'help.sprint', 'help.jump', 'help.detector', 'help.map', 'help.pause'];
  return <Modal title={t(lang, 'help.title')} onClose={() => game.closePanel()}><div className="help-grid">{controls.map((key, i) => <div className="help-control" key={key}><span>{String(i + 1).padStart(2, '0')}</span><strong>{t(lang, key)}</strong></div>)}</div><div className="help-text"><h3>{t(lang, 'help.loopTitle')}</h3><p>{t(lang, 'help.loop')}</p><p>{t(lang, 'help.progress')}</p><div className="formula"><span>100 {plural(lang, 'ears', 100)}</span><b>→</b><span>1 {plural(lang, 'bread', 1)}</span><b>→</b><span>20 {plural(lang, 'coins', 20)}</span></div><p className="muted">{t(lang, 'help.safe')}</p></div></Modal>;
}

function Victory({ game, snap, onNew }: { game: Game; snap: GameSnapshot; onNew: () => void }) {
  const lang = snap.settings.language;
  if (!snap.cinematicDone) return <div className="cinematic-ui"><span>{t(lang, 'victory.eyebrow')}</span><button className="secondary" onClick={() => game.skipVictory()}>{t(lang, 'victory.skip')}</button></div>;
  const stats: [string, string][] = [
    [t(lang, 'stats.time'), duration(snap.playTimeSeconds)], [t(lang, 'stats.ears'), number(lang, snap.harvestedEars)],
    [t(lang, 'stats.bread'), number(lang, snap.breadDelivered)], [t(lang, 'stats.coins'), number(lang, snap.lifetimeCoins)],
    [t(lang, 'stats.secrets'), `${snap.foundSecrets.length} / 12`], [t(lang, 'stats.landmarks'), `${snap.activatedLandmarks.length} / 4`],
    [t(lang, 'stats.tools'), `${snap.ownedTools.length} / 8`], [t(lang, 'stats.unloads'), number(lang, snap.unloadCount)], [t(lang, 'stats.purchases'), number(lang, snap.purchaseCount)],
  ];
  return <div className="victory-screen"><section className="victory-card"><span className="eyebrow">{t(lang, 'victory.eyebrow')}</span><h1>{t(lang, 'victory.title')}</h1><p>{t(lang, 'victory.text')}</p><h2>{t(lang, 'stats.title')}</h2><div className="stats-grid">{stats.map(([label, value]) => <div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div><div className="victory-actions"><button className="primary" onClick={() => game.continueAfterVictory()}>{t(lang, 'victory.continue')}</button><button className="secondary" onClick={() => void game.returnTitle()}>{t(lang, 'victory.titleMenu')}</button><button className="text-button" onClick={onNew}>{t(lang, 'victory.new')}</button></div></section></div>;
}

function DebugPanel({ snap }: { snap: GameSnapshot }) {
  const lang = snap.settings.language;
  const api = () => window.__gameDebug!;
  return <aside className="debug-panel"><strong>{t(lang, 'debug.title')}</strong><div><button onClick={() => api().prepareScene('early')}>{t(lang, 'debug.early')}</button><button onClick={() => api().prepareScene('busy')}>{t(lang, 'debug.busy')}</button><button onClick={() => api().prepareScene('factory')}>{t(lang, 'debug.factory')}</button><button onClick={() => api().prepareScene('discovery')}>{t(lang, 'debug.discovery')}</button><button onClick={() => api().prepareScene('final')}>{t(lang, 'debug.final')}</button><button onClick={() => api().teleport('shop')}>{t(lang, 'debug.shop')}</button><button onClick={() => api().teleport('museum')}>{t(lang, 'debug.museum')}</button><button onClick={() => api().giveCoins(1_000_000_000)}>{t(lang, 'debug.coins')}</button></div><small>{snap.fps} FPS · {snap.drawCalls} calls · {number(lang, snap.triangles)} tris</small><small>{snap.wheatInstances} wheat · {snap.particles} particles · {snap.dirtyChunks} dirty</small><small>{snap.renderer}</small></aside>;
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);
  const [snap, setSnap] = useState<GameSnapshot | null>(emptySnapshot);
  const [error, setError] = useState(false);
  const [confirmNew, setConfirmNew] = useState(false);
  useEffect(() => {
    if (!canvasRef.current) return;
    try {
      const game = new Game(canvasRef.current, setSnap);
      gameRef.current = game;
      void game.init();
      return () => { game.dispose(); gameRef.current = null; };
    } catch { setError(true); }
  }, []);
  useEffect(() => { if (snap) document.documentElement.style.fontSize = `${snap.settings.uiScale / 100 * 16}px`; }, [snap?.settings.uiScale]);
  const lang = snap?.settings.language ?? 'ru';
  const startNew = () => { setConfirmNew(false); if (gameRef.current) void gameRef.current.startNew(); };
  const requestNew = () => { if (snap?.hasSave || snap?.mode !== 'TITLE') setConfirmNew(true); else startNew(); };
  const game = gameRef.current;
  const style = { '--ui-scale': (snap?.settings.uiScale ?? 100) / 100 } as CSSProperties;
  const panel = snap?.panel ?? 'none';
  return <div className="app" style={style}>
    <canvas ref={canvasRef} className="game-canvas" aria-label={t(lang, 'game.title')} />
    {error && <div className="fatal-error"><h1>{t(lang, 'game.title')}</h1><p>{t(lang, 'error.webgl')}</p></div>}
    {!error && (!snap || !snap.ready || snap.mode === 'BOOT' || snap.mode === 'LOADING') && <div className="loading-screen"><span className="loader-mark" /><h1>{t(lang, 'game.title')}</h1><p>{t(lang, snap?.mode === 'LOADING' ? 'loading.save' : 'loading')}</p></div>}
    {game && snap?.ready && <>
      {snap.mode === 'TITLE' && <Title game={game} snap={snap} onNew={requestNew} />}
      {(snap.mode === 'PLAYING' || (snap.mode === 'PAUSED' && panel !== 'none')) && <HUD game={game} snap={snap} />}
      {snap.mode === 'PAUSED' && panel === 'none' && <Pause game={game} snap={snap} onRestart={requestNew} />}
      {snap.mode === 'VICTORY' && <Victory game={game} snap={snap} onNew={requestNew} />}
      {panel === 'shop' && <Shop game={game} snap={snap} />}
      {panel === 'map' && <MapView game={game} snap={snap} />}
      {panel === 'museum' && <Museum game={game} snap={snap} />}
      {panel === 'settings' && <SettingsPanel game={game} snap={snap} />}
      {panel === 'help' && <Help game={game} snap={snap} />}
      {snap.debug && snap.mode !== 'TITLE' && <DebugPanel snap={snap} />}
      {confirmNew && <Modal title={t(lang, snap.mode === 'PAUSED' ? 'confirm.restartTitle' : 'confirm.newTitle')} onClose={() => setConfirmNew(false)}><p className="confirm-text">{t(lang, 'confirm.newText')}</p><div className="confirm-actions"><button className="secondary" onClick={() => setConfirmNew(false)}>{t(lang, 'common.cancel')}</button><button className="danger" onClick={startNew}>{t(lang, 'confirm.newAction')}</button></div></Modal>}
    </>}
  </div>;
}
