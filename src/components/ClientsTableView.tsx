import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Search } from 'lucide-react';
import type { ClientCard, StageId } from '../types/crm';
import {
  PIPELINE_STAGES,
  formatBRL,
  formatDateBR,
  getOwnerById,
  getPriorityLabel,
} from '../data/initialData';
import { Avatar } from './Avatar';

interface ClientsTableViewProps {
  clients: ClientCard[];
  onSelectClient: (client: ClientCard) => void;
  onChangeStage: (clientId: string, stageId: StageId) => void;
}

type SortField = 'company' | 'value' | 'stageId' | 'priority' | 'expectedClose';
type SortDir = 'asc' | 'desc';

const STAGE_ORDER: Record<StageId, number> = {
  prospeccao: 1,
  qualificacao: 2,
  proposta: 3,
  negociacao: 4,
  fechado: 5,
};

const PRIORITY_ORDER = { alta: 3, media: 2, baixa: 1 };

export const ClientsTableView: React.FC<ClientsTableViewProps> = ({
  clients,
  onSelectClient,
  onChangeStage,
}) => {
  const [query, setQuery] = useState('');
  const [sortField, setSortField] = useState<SortField>('value');
  const [sortDir, setSortDir] = useState<SortDir>('desc');

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'company' ? 'asc' : 'desc');
    }
  };

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? clients.filter((c) =>
          `${c.company} ${c.contactName} ${c.segment} ${c.email}`
            .toLowerCase()
            .includes(q)
        )
      : clients;

    return [...filtered].sort((a, b) => {
      let cmp = 0;
      switch (sortField) {
        case 'company':
          cmp = a.company.localeCompare(b.company, 'pt-BR');
          break;
        case 'value':
          cmp = a.value - b.value;
          break;
        case 'stageId':
          cmp = STAGE_ORDER[a.stageId] - STAGE_ORDER[b.stageId];
          break;
        case 'priority':
          cmp = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
          break;
        case 'expectedClose':
          cmp = a.expectedClose.localeCompare(b.expectedClose);
          break;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [clients, query, sortField, sortDir]);

  const totalFilteredValue = rows.reduce((sum, c) => sum + c.value, 0);

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="h-3.5 w-3.5 text-[#71717A]" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp className="h-3.5 w-3.5 text-[#A3E635]" />
    ) : (
      <ArrowDown className="h-3.5 w-3.5 text-[#A3E635]" />
    );
  };

  return (
    <div className="flex h-full flex-col overflow-hidden px-4 py-4 sm:px-6 sm:py-5">
      {/* Toolbar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#71717A]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filtrar por empresa, contato, setor ou e-mail..."
            className="h-9 w-full rounded-md border border-[#27272A] bg-[#141417] pl-8 pr-3 text-[13px] text-[#FAFAFA] placeholder:text-[#71717A] focus:border-[#A3E635] focus:outline-none focus:ring-2 focus:ring-[#A3E635]/20"
          />
        </div>

        <div className="flex items-center gap-4 text-xs text-[#A1A1AA]">
          <span>
            <strong className="font-tabular font-semibold text-[#FAFAFA]">
              {rows.length}
            </strong>{' '}
            contas
          </span>
          <span className="text-[#27272A]">|</span>
          <span>
            Total:{' '}
            <strong className="font-tabular font-semibold text-[#A3E635]">
              {formatBRL(totalFilteredValue)}
            </strong>
          </span>
        </div>
      </div>

      {/* Mobile Card List */}
      <div className="flex-1 space-y-2.5 overflow-y-auto md:hidden">
        {rows.map((client) => {
          const owner = getOwnerById(client.ownerId);
          return (
            <div
              key={client.id}
              onClick={() => onSelectClient(client)}
              className="cursor-pointer rounded-lg border border-[#222226] bg-[#141417] p-3.5 transition-colors active:bg-[#18181B]"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-[#FAFAFA]">
                    {client.company}
                  </div>
                  <div className="truncate text-xs text-[#71717A]">
                    {client.contactName}
                    {client.contactRole ? ` · ${client.contactRole}` : ''}
                  </div>
                </div>
                <span className="font-tabular shrink-0 text-sm font-semibold text-[#A3E635]">
                  {formatBRL(client.value)}
                </span>
              </div>

              <div
                className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#222226] pt-2.5"
                onClick={(e) => e.stopPropagation()}
              >
                <select
                  value={client.stageId}
                  onChange={(e) =>
                    onChangeStage(client.id, e.target.value as StageId)
                  }
                  aria-label={`Etapa de ${client.company}`}
                  className="h-8 rounded-md border border-[#27272A] bg-[#0E0E11] px-2 text-xs font-medium text-[#E4E4E7] focus:border-[#A3E635] focus:outline-none"
                >
                  {PIPELINE_STAGES.map((stage) => (
                    <option key={stage.id} value={stage.id}>
                      {stage.title}
                    </option>
                  ))}
                </select>

                <div className="flex items-center gap-2.5 text-xs">
                  <span
                    className={
                      client.priority === 'alta'
                        ? 'font-semibold text-[#A3E635]'
                        : 'text-[#A1A1AA]'
                    }
                  >
                    {getPriorityLabel(client.priority)}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Avatar
                      name={owner.name}
                      initials={owner.initials}
                      size="xs"
                    />
                    <span className="text-[#E4E4E7]">{owner.shortName}</span>
                  </div>
                  <span className="font-tabular text-[#71717A]">
                    {formatDateBR(client.expectedClose)}
                  </span>
                </div>
              </div>
            </div>
          );
        })}

        {rows.length === 0 && (
          <div className="rounded-lg border border-[#222226] bg-[#141417] px-4 py-12 text-center text-sm text-[#71717A]">
            Nenhum cliente encontrado para o filtro aplicado.
          </div>
        )}
      </div>

      {/* Desktop Table */}
      <div className="hidden flex-1 overflow-auto rounded-lg border border-[#222226] bg-[#141417] md:block">
        <table className="w-full border-collapse text-left text-[13px]">
          <thead className="sticky top-0 z-10 border-b border-[#222226] bg-[#0E0E11] text-[11px] font-semibold uppercase tracking-wider text-[#71717A]">
            <tr>
              <th className="px-4 py-3">
                <button
                  type="button"
                  onClick={() => toggleSort('company')}
                  className="inline-flex items-center gap-1 hover:text-[#FAFAFA]"
                >
                  Empresa / Contato
                  {renderSortIcon('company')}
                </button>
              </th>
              <th className="px-4 py-3">Setor</th>
              <th className="px-4 py-3">
                <button
                  type="button"
                  onClick={() => toggleSort('stageId')}
                  className="inline-flex items-center gap-1 hover:text-[#FAFAFA]"
                >
                  Etapa
                  {renderSortIcon('stageId')}
                </button>
              </th>
              <th className="px-4 py-3 text-right">
                <button
                  type="button"
                  onClick={() => toggleSort('value')}
                  className="inline-flex items-center gap-1 hover:text-[#FAFAFA]"
                >
                  Valor
                  {renderSortIcon('value')}
                </button>
              </th>
              <th className="px-4 py-3">
                <button
                  type="button"
                  onClick={() => toggleSort('priority')}
                  className="inline-flex items-center gap-1 hover:text-[#FAFAFA]"
                >
                  Prioridade
                  {renderSortIcon('priority')}
                </button>
              </th>
              <th className="px-4 py-3">Responsável</th>
              <th className="px-4 py-3">
                <button
                  type="button"
                  onClick={() => toggleSort('expectedClose')}
                  className="inline-flex items-center gap-1 hover:text-[#FAFAFA]"
                >
                  Previsão
                  {renderSortIcon('expectedClose')}
                </button>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#222226]">
            {rows.map((client) => {
              const owner = getOwnerById(client.ownerId);
              return (
                <tr
                  key={client.id}
                  onClick={() => onSelectClient(client)}
                  className="cursor-pointer transition-colors hover:bg-[#18181B]"
                >
                  <td className="px-4 py-3">
                    <div className="font-medium text-[#FAFAFA]">{client.company}</div>
                    <div className="text-xs text-[#71717A]">
                      {client.contactName}
                      {client.contactRole ? ` · ${client.contactRole}` : ''}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#A1A1AA]">{client.segment}</td>
                  <td
                    className="px-4 py-3"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <select
                      value={client.stageId}
                      onChange={(e) =>
                        onChangeStage(client.id, e.target.value as StageId)
                      }
                      aria-label={`Etapa de ${client.company}`}
                      className="h-8 rounded-md border border-[#27272A] bg-[#0E0E11] px-2.5 text-xs font-medium text-[#E4E4E7] focus:border-[#A3E635] focus:outline-none"
                    >
                      {PIPELINE_STAGES.map((stage) => (
                        <option key={stage.id} value={stage.id}>
                          {stage.title}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="font-tabular px-4 py-3 text-right font-semibold text-[#FAFAFA]">
                    {formatBRL(client.value)}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <span
                      className={
                        client.priority === 'alta'
                          ? 'font-semibold text-[#A3E635]'
                          : 'text-[#A1A1AA]'
                      }
                    >
                      {getPriorityLabel(client.priority)}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Avatar
                        name={owner.name}
                        initials={owner.initials}
                        size="xs"
                      />
                      <span className="text-xs text-[#E4E4E7]">{owner.shortName}</span>
                    </div>
                  </td>
                  <td className="font-tabular px-4 py-3 text-xs text-[#71717A]">
                    {formatDateBR(client.expectedClose)}
                  </td>
                </tr>
              );
            })}

            {rows.length === 0 && (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-12 text-center text-sm text-[#71717A]"
                >
                  Nenhum cliente encontrado para o filtro aplicado.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
