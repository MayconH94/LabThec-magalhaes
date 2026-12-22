/**
 * Gera o código <script> de rastreamento para colar em um site externo.
 *
 * - "supabase": com VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY, envia direto a tracking_events.
 *   A RLS (supabase/schema.sql) deixa o papel anon só INSERIR eventos, então funciona 24h,
 *   mesmo com o CRM fechado.
 * - "api": sem Supabase, envia para POST /api/track do CRM (precisa de URL pública).
 */

export type TrackingSnippetMode = 'supabase' | 'api';

export interface TrackingSnippet {
  mode: TrackingSnippetMode;
  code: string;
}

export interface TrackingSnippetInput {
  slug: string;
  name: string;
}

/** Valor JS seguro dentro de <script>: escapa < e > para o conteúdo nunca fechar a tag. */
function scriptLiteral(value: string): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

export function buildTrackingSnippet({ slug, name }: TrackingSnippetInput): TrackingSnippet {
  const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL?.trim() || '').replace(/\/+$/, '');
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() || '';
  const mode: TrackingSnippetMode = supabaseUrl && anonKey ? 'supabase' : 'api';
  const trackUrl =
    import.meta.env.VITE_TRACK_URL?.trim() || `${window.location.origin}/api/track`;

  const config =
    mode === 'supabase'
      ? `  var CFG = { slug: ${scriptLiteral(slug)}, name: ${scriptLiteral(name)}, url: ${scriptLiteral(supabaseUrl)}, key: ${scriptLiteral(anonKey)} };`
      : `  var CFG = { slug: ${scriptLiteral(slug)}, track: ${scriptLiteral(trackUrl)} };`;

  const sender =
    mode === 'supabase'
      ? [
          '  function send(eventType, seconds) {',
          '    fetch(CFG.url + "/rest/v1/tracking_events", {',
          '      method: "POST", keepalive: true,',
          '      headers: { apikey: CFG.key, Authorization: "Bearer " + CFG.key, "Content-Type": "application/json", Prefer: "return=minimal" },',
          '      body: JSON.stringify({ project_slug: CFG.slug, project_name: CFG.name, event_type: eventType, duration_seconds: seconds, referrer: document.referrer || "", session_id: SID })',
          '    }).catch(function () {});',
          '  }',
        ]
      : [
          '  function send(eventType, seconds) {',
          '    var body = JSON.stringify({ projectSlug: CFG.slug, eventType: eventType, durationSeconds: seconds });',
          '    if (navigator.sendBeacon) navigator.sendBeacon(CFG.track, new Blob([body], { type: "text/plain" }));',
          '    else fetch(CFG.track, { method: "POST", keepalive: true, headers: { "Content-Type": "text/plain" }, body: body }).catch(function () {});',
          '  }',
        ];

  const lines = [
    '<script>',
    '(function () {',
    '  if (window.labthecTrack) return;',
    config,
    '  var SID = "";',
    '  try {',
    '    SID = sessionStorage.getItem("labthec_sid") || "";',
    '    if (!SID) { SID = Date.now().toString(36) + Math.random().toString(36).slice(2, 10); sessionStorage.setItem("labthec_sid", SID); }',
    '  } catch (e) { SID = Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }',
    '  var startedAt = Date.now();',
    '  var sent = false;',
    ...sender,
    '  // Uma visita = um page_view, enviado ao sair da página (com o tempo na página). Não duplica.',
    '  function finishVisit() {',
    '    if (sent) return;',
    '    sent = true;',
    '    send("page_view", Math.round((Date.now() - startedAt) / 1000));',
    '  }',
    '  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden") finishVisit(); });',
    '  window.addEventListener("pagehide", finishVisit);',
    '  // Conversões: window.labthecTrack("free_trial_started") ou window.labthecTrack("paid_conversion")',
    '  window.labthecTrack = function (eventType) {',
    '    if (eventType === "free_trial_started" || eventType === "paid_conversion") send(eventType, null);',
    '  };',
    '})();',
    '</script>',
  ];

  return { mode, code: lines.join('\n') };
}
