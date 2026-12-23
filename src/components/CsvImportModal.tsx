import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Copy, FileUp, X } from 'lucide-react';
import type { ClientCard } from '../types/crm';
import { formatBRL, getStageTitle } from '../data/initialData';
import { parseClientsCsv } from '../lib/csv';

type NewClient = Omit<ClientCard, 'id' | 'createdAt' | 'notes'>;
type ParseResult = ReturnType<typeof parseClientsCsv>;

interface CsvImportModalProps {
  open: boolean;
  existing: ClientCard[];
  defaultOwnerId: string;
  onClose: () => void;
  onConfirm: (clients: NewClient[]) => void;
}

const MAX_BYTES = 5 * 1024 * 1024;
const PREVIEW_ROWS = 6;

/** UTF-8; se o arquivo vier do Excel antigo (Windows-1252), decodifica como tal. */
async function readCsvFile(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder('windows-1252').decode(buffer);
  }
}

export const CsvImportModal: React.FC<CsvImportModalProps> = (props) => {
  if (!props.open) return null;
  return <CsvImportBody {...props} />;
};

const CsvImportBody: React.FC<CsvImportModalProps> = ({
  existing,
  defaultOwnerId,
  onClose,
  onConfirm,
}) => {
  const [fileName, setFileName] = useState<string | null>(null);
  const [result, setResult] = useState<ParseResult | null>(null);
  const [readError, setReadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setReadError(null);
    setResult(null);
    setFileName(file.name);
    if (file.size > MAX_BYTES) {
      setReadError('Arquivo grande demais (limite de 5 MB). Divida a planilha em partes.');
      return;
    }
    setBusy(true);
    try {
      const text = await readCsvFile(file);
      setResult(parseClientsCsv(text, existing, defaultOwnerId));
    } catch {
      setReadError('Não consegui ler o arquivo. Exporte a planilha como CSV e tente de novo.');
    } finally {
      setBusy(false);
    }
  };

  const toCreate = result?.toCreate ?? [];
  const duplicates = result?.duplicates ?? [];
  const errors = result?.errors ?? [];

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/60 backdrop-blur-[1px]" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Importar clientes por CSV"
        className="relative z-10 flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[#27272A] bg-[#111113] shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#222226] px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-[#FAFAFA]">Importar clientes</h2>
            <p className="mt-0.5 text-xs text-[#71717A]">
              Envie um arquivo CSV. Antes de salvar você confere o que vai entrar.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="rounded-md p-1.5 text-[#A1A1AA] hover:bg-[#18181B] hover:text-[#FAFAFA]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-5 py-4">
          <div>
            <input
              ref={inputRef}
              type="file"
              accept=".csv,text/csv"
              aria-label="Arquivo CSV"
              className="sr-only"
              onChange={(e) => {
                void handleFile(e.target.files?.[0]);
                e.target.value = ''; // permite escolher o mesmo arquivo de novo
              }}
            />
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-[#3F3F46] bg-[#0E0E11] px-4 py-6 text-sm text-[#E4E4E7] transition-colors hover:border-[#A3E635]/60 hover:text-[#BEF264]"
            >
              <FileUp className="h-4 w-4" />
              {fileName ? `Trocar arquivo (${fileName})` : 'Escolher arquivo CSV'}
            </button>
          </div>

          {busy && <p className="text-xs text-[#A1A1AA]">Lendo o arquivo…</p>}

          {readError && (
            <p role="alert" className="rounded-md border border-[#FB7185]/30 bg-[#FB7185]/10 px-3 py-2 text-xs text-[#FDA4AF]">
              {readError}
            </p>
          )}

          {result && (
            <>
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-lg border border-[#A3E635]/25 bg-[#A3E635]/5 px-3 py-2">
                  <p className="font-tabular text-xl font-semibold text-[#BEF264]">{toCreate.length}</p>
                  <p className="text-[11px] text-[#A1A1AA]">Novos</p>
                </div>
                <div className="rounded-lg border border-[#FBBF24]/25 bg-[#FBBF24]/5 px-3 py-2">
                  <p className="font-tabular text-xl font-semibold text-[#FCD34D]">{duplicates.length}</p>
                  <p className="text-[11px] text-[#A1A1AA]">Duplicados (ignorados)</p>
                </div>
                <div className="rounded-lg border border-[#FB7185]/25 bg-[#FB7185]/5 px-3 py-2">
                  <p className="font-tabular text-xl font-semibold text-[#FDA4AF]">{errors.length}</p>
                  <p className="text-[11px] text-[#A1A1AA]">Com erro (ignorados)</p>
                </div>
              </div>

              {toCreate.length > 0 && (
                <div>
                  <p className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[#E4E4E7]">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#A3E635]" />
                    Vão ser criados
                  </p>
                  <ul className="divide-y divide-[#1B1B1F] rounded-lg border border-[#222226] bg-[#0E0E11]">
                    {toCreate.slice(0, PREVIEW_ROWS).map((c, i) => (
                      <li key={`${c.company}-${i}`} className="flex items-center justify-between gap-3 px-3 py-2 text-xs">
                        <span className="min-w-0 truncate">
                          <span className="font-medium text-[#FAFAFA]">{c.company}</span>
                          <span className="text-[#71717A]">
                            {c.contactName ? ` · ${c.contactName}` : ''} · {getStageTitle(c.stageId)}
                          </span>
                        </span>
                        <span className="font-tabular shrink-0 text-[#A1A1AA]">{formatBRL(c.value)}</span>
                      </li>
                    ))}
                  </ul>
                  {toCreate.length > PREVIEW_ROWS && (
                    <p className="mt-1 text-[11px] text-[#71717A]">
                      e mais {toCreate.length - PREVIEW_ROWS} {toCreate.length - PREVIEW_ROWS === 1 ? 'cliente' : 'clientes'}
                    </p>
                  )}
                </div>
              )}

              {duplicates.length > 0 && (
                <div>
                  <p className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[#E4E4E7]">
                    <Copy className="h-3.5 w-3.5 text-[#FBBF24]" />
                    Duplicados
                  </p>
                  <ul className="max-h-36 divide-y divide-[#1B1B1F] overflow-y-auto rounded-lg border border-[#222226] bg-[#0E0E11]">
                    {duplicates.map((d) => (
                      <li key={`${d.line}-${d.company}`} className="px-3 py-1.5 text-xs text-[#A1A1AA]">
                        <span className="font-tabular text-[#71717A]">Linha {d.line}</span> ·{' '}
                        <span className="text-[#E4E4E7]">{d.company || '(sem nome)'}</span> · {d.reason}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {errors.length > 0 && (
                <div>
                  <p className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[#E4E4E7]">
                    <AlertCircle className="h-3.5 w-3.5 text-[#FB7185]" />
                    Erros
                  </p>
                  <ul className="max-h-36 divide-y divide-[#1B1B1F] overflow-y-auto rounded-lg border border-[#222226] bg-[#0E0E11]">
                    {errors.map((err) => (
                      <li key={`${err.line}-${err.message}`} className="px-3 py-1.5 text-xs text-[#A1A1AA]">
                        <span className="font-tabular text-[#71717A]">Linha {err.line}</span> · {err.message}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {toCreate.length === 0 && (
                <p className="text-xs text-[#A1A1AA]">
                  Nenhum cliente novo neste arquivo. Use “Baixar modelo” para ver o formato esperado.
                </p>
              )}
            </>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[#222226] bg-[#0E0E11] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[#27272A] bg-[#141417] px-3 py-1.5 text-xs font-medium text-[#A1A1AA] hover:text-[#FAFAFA]"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={toCreate.length === 0}
            onClick={() => {
              onConfirm(toCreate);
              onClose();
            }}
            className="rounded-md bg-[#A3E635] px-3.5 py-1.5 text-xs font-semibold text-[#09090B] transition-colors hover:bg-[#BEF264] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {toCreate.length > 0
              ? `Importar ${toCreate.length} ${toCreate.length === 1 ? 'cliente' : 'clientes'}`
              : 'Importar'}
          </button>
        </div>
      </div>
    </div>
  );
};
